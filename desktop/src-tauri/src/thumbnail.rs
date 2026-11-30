use crate::db;
use anyhow::Result;
use rusqlite::OptionalExtension;
use sha2::{Digest, Sha256};
use std::{
    io::Read,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{Mutex, OnceLock},
    time::{Duration, Instant},
};

const YOUTUBE_THUMBNAIL_BASE: &str = "https://i.ytimg.com/vi";
const MAX_THUMBNAIL_BYTES: u64 = 5 * 1024 * 1024;
const YOUTUBE_VARIANTS: [&str; 3] = ["maxresdefault.jpg", "sddefault.jpg", "hqdefault.jpg"];

fn usable(path: &Path) -> bool {
    path.metadata().is_ok_and(|m| m.is_file() && m.len() > 100)
}

fn valid_youtube_id(id: &str) -> bool {
    id.len() == 11
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// Extract an 11-character YouTube video ID from a watch, short, live, embed, or youtu.be URL.
pub fn youtube_video_id(raw: &str) -> Option<String> {
    let parsed = crate::pipeline::download::youtube_url(raw).ok()?;
    let path = parsed.path().trim_end_matches('/');
    if parsed.host_str() == Some("youtu.be") {
        let candidate = path.trim_start_matches('/').split('/').next()?;
        return valid_youtube_id(candidate).then(|| candidate.to_owned());
    }
    if path == "/watch" {
        return parsed
            .query_pairs()
            .find(|(k, _)| k == "v")
            .map(|(_, v)| v.into_owned())
            .filter(|id| valid_youtube_id(id));
    }
    let candidate = ["/shorts/", "/live/", "/embed/"]
        .iter()
        .find_map(|prefix| path.strip_prefix(prefix))?
        .split('/')
        .next()?;
    valid_youtube_id(candidate).then(|| candidate.to_owned())
}

fn jpeg_dimensions(data: &[u8]) -> Option<(u16, u16)> {
    if data.len() < 4 || data[0] != 0xFF || data[1] != 0xD8 {
        return None;
    }
    let mut i = 2;
    while i + 1 < data.len() {
        while i < data.len() && data[i] != 0xFF {
            i += 1;
        }
        while i < data.len() && data[i] == 0xFF {
            i += 1;
        }
        if i >= data.len() {
            break;
        }
        let marker = data[i];
        i += 1;
        if marker == 0xD9 || marker == 0xDA {
            break;
        }
        if marker == 0x01 || (0xD0..=0xD8).contains(&marker) {
            continue;
        }
        if i + 2 > data.len() {
            break;
        }
        let len = u16::from_be_bytes([data[i], data[i + 1]]) as usize;
        if len < 2 || i + len > data.len() {
            break;
        }
        if matches!(marker, 0xC0..=0xC2) && len >= 7 {
            let height = u16::from_be_bytes([data[i + 3], data[i + 4]]);
            let width = u16::from_be_bytes([data[i + 5], data[i + 6]]);
            return Some((width, height));
        }
        i += len;
    }
    None
}

/// Accept real JPEG thumbnails and reject YouTube's tiny 120x90 grey missing-image placeholder.
fn valid_youtube_jpeg(bytes: &[u8]) -> bool {
    if bytes.len() <= 100 || !bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return false;
    }
    match jpeg_dimensions(bytes) {
        Some((w, h)) => w > 120 || h > 90,
        None => false,
    }
}

fn http_client() -> Option<&'static reqwest::blocking::Client> {
    static CLIENT: OnceLock<Option<reqwest::blocking::Client>> = OnceLock::new();
    CLIENT
        .get_or_init(|| {
            reqwest::blocking::Client::builder()
                .user_agent(concat!("Concord/", env!("CARGO_PKG_VERSION")))
                .https_only(true)
                .connect_timeout(Duration::from_secs(4))
                .timeout(Duration::from_secs(8))
                .build()
                .ok()
        })
        .as_ref()
}

fn fetch_youtube_from(
    client: &reqwest::blocking::Client,
    base: &str,
    video_id: &str,
    dest: &Path,
) -> bool {
    for variant in YOUTUBE_VARIANTS {
        let url = format!("{base}/{video_id}/{variant}");
        let response = match client.get(&url).send() {
            Ok(r) => r,
            // Stop immediately on offline/DNS/timeout transport errors rather than stalling on every variant.
            Err(_) => return false,
        };
        if !response.status().is_success() {
            continue;
        }
        let mut bytes = Vec::new();
        if response
            .take(MAX_THUMBNAIL_BYTES + 1)
            .read_to_end(&mut bytes)
            .is_err()
        {
            return false;
        }
        if bytes.len() as u64 <= MAX_THUMBNAIL_BYTES && valid_youtube_jpeg(&bytes) {
            return std::fs::write(dest, &bytes).is_ok();
        }
    }
    false
}

fn fetch_youtube(video_id: &str, dest: &Path) -> bool {
    let Some(client) = http_client() else {
        return false;
    };
    fetch_youtube_from(client, YOUTUBE_THUMBNAIL_BASE, video_id, dest)
}

/// Opportunistically cache a YouTube recording's artwork (e.g. right after download) so it is
/// already available offline without extracting a raw video frame later.
pub fn cache_youtube(root: &Path, id: &str, url: &str) {
    if cached(root, id, None).is_some() {
        return;
    }
    let Some(video_id) = youtube_video_id(url) else {
        return;
    };
    let folder = root.join("thumbnails");
    if std::fs::create_dir_all(&folder).is_err() {
        return;
    }
    let output = folder.join(format!("{:x}.jpg", Sha256::digest(id.as_bytes())));
    let temp = folder.join(format!("{}.tmp.jpg", uuid::Uuid::new_v4()));
    if fetch_youtube(&video_id, &temp) && usable(&temp) {
        if std::fs::rename(&temp, &output).is_err() {
            let _ = std::fs::remove_file(&temp);
        }
    } else {
        let _ = std::fs::remove_file(&temp);
    }
}

/// Look for existing artwork without copying, generating, or changing either archive.
pub fn cached(root:&Path,id:&str,legacy_database:Option<&Path>)->Option<PathBuf> {
    let output=root.join("thumbnails").join(format!("{:x}.jpg",Sha256::digest(id.as_bytes())));
    if usable(&output){return Some(output);}
    if let Ok([channel,video])=serde_json::from_str::<[String;2]>(id){
        let digest=format!("{:x}",Sha256::digest(format!("{channel}\0{video}")));
        let migrated=root.join("thumbnails").join(format!("{}.jpg",&digest[..32]));
        if usable(&migrated){return Some(migrated);}
        if let Some(source)=legacy_database {
            let path=source.parent()?.join("thumbnails").join(format!("{}.jpg",&digest[..32]));
            if usable(&path){return Some(path);}
        }
    }
    None
}

/// Read existing artwork (including migrated legacy artwork), pull YouTube's thumbnail when a
/// YouTube link is present, or fall back to extracting an aspect-safe frame via FFmpeg.
pub fn resolve(root: &Path, id: &str, generator: &Mutex<()>) -> Result<Option<PathBuf>> {
    resolve_with(root, id, generator, |video_id, dest| {
        fetch_youtube(video_id, dest)
    })
}

fn resolve_with<F>(
    root: &Path,
    id: &str,
    generator: &Mutex<()>,
    fetch_remote: F,
) -> Result<Option<PathBuf>>
where
    F: FnOnce(&str, &Path) -> bool,
{
    let media = db::media(root, id)?;
    let path = Path::new(media["path"].as_str().unwrap_or(""));
    let ext = path
        .extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_lowercase();
    if db::AUDIO_EXTENSIONS.contains(&ext.as_str()) {
        return Ok(None);
    }
    let folder = root.join("thumbnails");
    let output = folder.join(format!("{:x}.jpg", Sha256::digest(id.as_bytes())));
    if usable(&output) {
        return Ok(Some(output));
    }
    // Imported recording IDs retain the original channel/video pair.
    if let Ok([channel, video]) = serde_json::from_str::<[String; 2]>(id) {
        let digest = format!("{:x}", Sha256::digest(format!("{channel}\0{video}")));
        let migrated = folder.join(format!("{}.jpg", &digest[..32]));
        if usable(&migrated) {
            return Ok(Some(migrated));
        }
        let source: Option<String> = db::open(root)?
            .query_row(
                "SELECT value FROM settings WHERE key='imported_from'",
                [],
                |r| r.get(0),
            )
            .optional()?;
        if let Some(source) = source {
            let cached = Path::new(&source)
                .parent()
                .unwrap_or(Path::new("."))
                .join("thumbnails")
                .join(format!("{}.jpg", &digest[..32]));
            if usable(&cached) {
                std::fs::create_dir_all(&folder)?;
                std::fs::copy(cached, &output)?;
                return Ok(Some(output));
            }
        }
    }
    let youtube_id = youtube_video_id(media["url"].as_str().unwrap_or(""));
    if youtube_id.is_none() && !path.is_file() {
        return Ok(None);
    }
    let _guard = generator.lock().unwrap_or_else(|e| e.into_inner());
    if usable(&output) {
        return Ok(Some(output));
    }
    std::fs::create_dir_all(&folder)?;
    let temp = folder.join(format!("{}.tmp.jpg", uuid::Uuid::new_v4()));
    if let Some(video_id) = youtube_id.as_deref() {
        if fetch_remote(video_id, &temp) && usable(&temp) {
            std::fs::rename(&temp, &output)?;
            return Ok(Some(output));
        }
        let _ = std::fs::remove_file(&temp);
    }
    if !path.is_file() {
        return Ok(None);
    }
    let seek = (media["duration"].as_f64().unwrap_or(10.) * 0.1).clamp(0., 60.);
    let child = Command::new("ffmpeg")
        .args([
            "-nostdin",
            "-v",
            "error",
            "-threads",
            "2",
            "-ss",
            &seek.to_string(),
            "-i",
        ])
        .arg(path)
        .args([
            "-map",
            "0:v:0",
            "-frames:v",
            "1",
            "-vf",
            "scale=640:640:force_original_aspect_ratio=decrease:force_divisible_by=2",
            "-q:v",
            "4",
            "-threads",
            "2",
            "-y",
        ])
        .arg(&temp)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
    let Ok(mut child) = child else {
        return Ok(None);
    };
    let started = Instant::now();
    let success = loop {
        if let Some(status) = child.try_wait()? {
            break status.success();
        }
        if started.elapsed() > Duration::from_secs(15) {
            let _ = child.kill();
            let _ = child.wait();
            break false;
        }
        std::thread::sleep(Duration::from_millis(50));
    };
    if success && usable(&temp) {
        std::fs::rename(&temp, &output)?;
        Ok(Some(output))
    } else {
        let _ = std::fs::remove_file(temp);
        Ok(None)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fake_jpeg(width: u16, height: u16) -> Vec<u8> {
        let mut bytes = vec![
            0xFF, 0xD8, // SOI
            0xFF, 0xE0, 0x00, 0x10, // APP0 length 16
            b'J', b'F', b'I', b'F', 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
            0xFF, 0xC0, 0x00, 0x0B, // SOF0 length 11
            0x08, // precision
        ];
        bytes.extend_from_slice(&height.to_be_bytes());
        bytes.extend_from_slice(&width.to_be_bytes());
        bytes.extend_from_slice(&[0x01, 0x01, 0x11, 0x00]); // 1 component
        bytes.resize(256, 0x42);
        bytes.extend_from_slice(&[0xFF, 0xD9]); // EOI
        bytes
    }

    #[test]
    fn youtube_video_ids_are_extracted_from_standard_links_only() {
        for (url, expected) in [
            ("https://www.youtube.com/watch?v=2A1oqQBBF4U", Some("2A1oqQBBF4U")),
            ("https://m.youtube.com/watch?list=PL1&v=2E0KZGJMa_8", Some("2E0KZGJMa_8")),
            ("https://youtu.be/FLT3dqPLbqg?t=42", Some("FLT3dqPLbqg")),
            ("https://www.youtube.com/shorts/rHZN6Vyy8LM", Some("rHZN6Vyy8LM")),
            ("https://www.youtube.com/live/x7e_A-vbFgg", Some("x7e_A-vbFgg")),
            ("https://www.youtube.com/embed/Q1gWodowyJw", Some("Q1gWodowyJw")),
            ("https://www.youtube.com/watch?v=short", None),
            ("https://www.youtube.com/@EllenMcFarlane", None),
            ("https://example.com/watch?v=2A1oqQBBF4U", None),
            ("file:///videos/local.mp4", None),
            ("", None),
        ] {
            assert_eq!(youtube_video_id(url).as_deref(), expected, "{url}");
        }
    }

    #[test]
    fn jpeg_validator_rejects_youtube_placeholder_and_accepts_real_artwork() {
        let placeholder = fake_jpeg(120, 90);
        assert_eq!(jpeg_dimensions(&placeholder), Some((120, 90)));
        assert!(!valid_youtube_jpeg(&placeholder));

        let hd = fake_jpeg(1280, 720);
        assert_eq!(jpeg_dimensions(&hd), Some((1280, 720)));
        assert!(valid_youtube_jpeg(&hd));

        assert!(!valid_youtube_jpeg(&[0u8; 256]));
    }

    #[test]
    fn remote_fetch_falls_back_from_missing_maxres_and_rejects_placeholders() {
        let server = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let addr = server.server_addr().to_ip().unwrap();
        let placeholder = fake_jpeg(120, 90);
        let hq = fake_jpeg(480, 360);
        let hq_expected = hq.clone();

        let handle = std::thread::spawn(move || {
            for _ in 0..3 {
                let req = server.recv().unwrap();
                match req.url() {
                    "/vi/2A1oqQBBF4U/maxresdefault.jpg" => {
                        req.respond(tiny_http::Response::empty(404)).unwrap();
                    }
                    "/vi/2A1oqQBBF4U/sddefault.jpg" => {
                        req.respond(tiny_http::Response::from_data(placeholder.clone()))
                            .unwrap();
                    }
                    "/vi/2A1oqQBBF4U/hqdefault.jpg" => {
                        req.respond(tiny_http::Response::from_data(hq.clone()))
                            .unwrap();
                    }
                    other => panic!("unexpected path: {other}"),
                }
            }
        });

        let dir = tempfile::tempdir().unwrap();
        let dest = dir.path().join("thumb.jpg");
        let client = reqwest::blocking::Client::builder()
            .timeout(Duration::from_secs(5))
            .build()
            .unwrap();
        let ok = fetch_youtube_from(&client, &format!("http://{addr}/vi"), "2A1oqQBBF4U", &dest);
        handle.join().unwrap();

        assert!(ok);
        assert_eq!(std::fs::read(&dest).unwrap(), hq_expected);
    }

    #[test]
    fn youtube_artwork_is_cached_before_requiring_local_media() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let db = db::open(root).unwrap();
        let id = r#"["ch-1","2A1oqQBBF4U"]"#;
        db.execute(
            "INSERT INTO media(id,title,url,path) VALUES (?1,'Remote video','https://www.youtube.com/watch?v=2A1oqQBBF4U',NULL)",
            [id],
        )
        .unwrap();
        let artwork = fake_jpeg(1280, 720);
        let expected = artwork.clone();
        let image = resolve_with(root, id, &Mutex::new(()), |video_id, dest| {
            assert_eq!(video_id, "2A1oqQBBF4U");
            std::fs::write(dest, &artwork).is_ok()
        })
        .unwrap()
        .unwrap();
        assert!(image.starts_with(root.join("thumbnails")));
        assert_eq!(std::fs::read(image).unwrap(), expected);
    }

    #[test]
    fn imported_artwork_uses_legacy_hash_and_stays_in_its_own_cache() {
        let folder = tempfile::tempdir().unwrap();
        let old = folder.path().join("previous");
        let next = folder.path().join("next");
        std::fs::create_dir_all(old.join("thumbnails")).unwrap();
        let id = r#"["channel","video"]"#;
        let digest = format!("{:x}", Sha256::digest(b"channel\0video"));
        let cached = old
            .join("thumbnails")
            .join(format!("{}.jpg", &digest[..32]));
        let artwork = vec![19u8; 256];
        std::fs::write(&cached, &artwork).unwrap();
        let db = db::open(&next).unwrap();
        db.execute(
            "INSERT INTO settings VALUES ('imported_from',?1)",
            [old.join("pipeline.db").to_string_lossy().as_ref()],
        )
        .unwrap();
        db.execute(
            "INSERT INTO media(id,title,path) VALUES (?1,'Video','/offline/video.mp4')",
            [id],
        )
        .unwrap();
        let image = resolve(&next, id, &Mutex::new(())).unwrap().unwrap();
        assert!(image.starts_with(&next));
        assert_eq!(std::fs::read(image).unwrap(), artwork);
        assert_eq!(std::fs::read(cached).unwrap(), artwork);
    }
}
