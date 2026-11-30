import { useEffect, useRef, useState } from "react";
import { AudioLines } from "lucide-react";
import { api } from "../lib/ipc.ts";
import { humanDuration } from "../lib/format.ts";
import { cx } from "../lib/cx.ts";
import type { Media } from "../lib/types.ts";

/**
 * Lazily loaded thumbnail with duration and resume progress. Audio recordings get a quiet cover.
 * Portrait video frames display uncropped over a soft blurred backdrop so heads aren't clipped.
 * While a download or transcription reports a percentage, that shows in place of the resume point.
 */
export function Cover({ media, compact = false, working = null }: { media: Media; compact?: boolean; working?: number | null }) {
  const element = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState<string | null>(null);
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    if (media.kind === "audio") return;
    let alive = true;
    setSource(null);
    setPortrait(false);
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        api
          .thumbnail(media.id)
          .then((url) => alive && url && setSource(url))
          .catch(() => {
            /* A missing thumbnail keeps the plain cover; nothing to report. */
          });
      },
      { rootMargin: "300px" },
    );
    if (element.current) observer.observe(element.current);
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [media.id, media.kind]);
  const progress = media.duration > 0 && media.position > 5 ? Math.min(1, media.position / media.duration) : 0;
  return (
    <div ref={element} className={cx("cover", media.kind === "audio" && "is-audio", compact && "is-compact", portrait && "is-portrait")}>
      {source ? (
        <>
          {portrait && <img className="cover-backdrop" src={source} alt="" aria-hidden />}
          <img
            className="cover-img"
            src={source}
            alt=""
            loading="lazy"
            onLoad={(e) => {
              const { naturalWidth, naturalHeight } = e.currentTarget;
              setPortrait(naturalHeight > naturalWidth);
            }}
            onError={() => {
              setSource(null);
              setPortrait(false);
            }}
          />
        </>
      ) : (
        <span className="cover-glyph" aria-hidden>
          <AudioLines size={compact ? 18 : 30} strokeWidth={1.5} />
        </span>
      )}
      {!compact && media.duration > 0 && <span className="cover-duration num">{humanDuration(media.duration)}</span>}
      {working != null ? (
        <span className="cover-working" role="progressbar" aria-label="Progress" aria-valuenow={working} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${working}%` }} />
        </span>
      ) : (
        progress > 0 && <span className="cover-progress" style={{ width: `${progress * 100}%` }} aria-hidden />
      )}
    </div>
  );
}
