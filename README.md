# Concord

A local-first desktop research workspace for spoken-word media you create or are authorized to use. Turn meetings, interviews, lectures, and voice notes into searchable transcripts, recognized speakers, and linked research notes. Transcription, diarization, and semantic search all run locally on your machine; connecting an AI chat provider is optional.

**Built with:** Rust, Tauri 2, React, TypeScript, and SQLite.

> Looking for the earlier Electron/Express 2.x build? It is preserved on tag `v2.4.4` and branch `feature/nemo-native`. Concord 3.x can import legacy Electron libraries (`pipeline.db`) during first-run setup or from **Settings → General**.

## Features

- **Library & Following** — Organize audio and video by Personal/Work categories, saved views, collections, and watched folders. Drag-and-drop files or folders anywhere in the window, or use **Add** in the top bar.
- **Synchronized Player** — Click any transcript line to seek and play, resize video/transcript panes, loop ranges (`I`/`O` or drag handles), skip long silences, pop out video, and export trimmed clips (`M4A`, `MP3`, `MP4`) or formatted text (`TXT`, `MD`, `SRT`).
- **Local Speech & Diarization** — Nemotron 3.5 multilingual transcription and Nemotron diarization via `NeMo-Speech.cpp` on Vulkan GPU or CPU, paired with TitaNet voiceprints to link speakers across long recordings and across your library.
- **Speakers** — Manage speaker profiles with multiple voiceprints per person, review unidentified voices, rename/merge/mark noise, and jump straight to where someone spoke.
- **Unified Search** — Search transcripts, documents, and notes in one place with **Keywords** (`All words` / `Exact phrase`) and **By meaning** (local Qwen3 embeddings on GPU or CPU), with source, collection, speaker, tag, and date filters.
- **Ask Concord (`Ctrl+J`) & AI** — Open a context-aware chat panel beside any screen or switch to full view on the **AI** page. Choose **My archive**, **This recording**, **Concord help**, or **Just chat** per message, with numbered citations and one-click **Save as note**. If no semantic index is built yet, Ask Concord falls back to keyword retrieval automatically and offers a one-click **Build search index** button.
- **Independent AI Providers** — Configure embeddings and chat separately: built-in local Qwen3 embeddings, Ollama / LM Studio, OpenRouter, custom OpenAI-compatible endpoints, ChatGPT sign-in, or installed **Codex CLI** / **Claude Code CLI** subscriptions.
- **Research Notes & Concept Map** — Anchor notes to multiple transcript ranges or document passages, organize with tags and typed links, and explore connections across four map layouts.
- **Markdown Docs** — Sync local Markdown and plain-text folders with live updates, categories, and passage anchoring.
- **Tabbed Activity Workspace** — One screen for **Queue** (downloads, transcription, live semantic indexing, repairs, Following checks), **Status & Health** (coverage, integrity audit, one-click repairs), **Logs** (Activity / Debug terminal + runtime diagnostics), and **Backups** (database backup and staged restore).
- **Tools** — Built-in Linux voice recorder with optional live local transcript preview, and standalone `M4A`/`MP3` audio extraction.

## Getting Started (Linux)

The Linux AppImage bundles playback decoders and native speech/embedding runtimes. **FFmpeg must be installed via your distribution's package manager.**

1. Launch Concord (`~/.local/opt/concord/Concord.AppImage` after local install, or your built package).
2. Choose **Start a new library** (or **Import existing library…** to migrate an Electron `pipeline.db`).
3. Open **Settings → Speech** and click **Prepare speech**. Concord installs a private Python environment, voice-matching dependencies, and checksum-verified Nemotron + TitaNet models inside its own data folder without touching system Python.
4. Add local files or watch a folder via **Add** — new recordings transcribe automatically in the background (pause/resume anytime in **Activity**).
5. To enable meaning-based search, click **Search → By meaning → Build search index** (or **Settings → AI & Search → Build search index**).

See [MANUAL.md](MANUAL.md) for the full user guide and [desktop/speech/README.md](desktop/speech/README.md) for pinned speech model manifests and lockfiles.

## Media Sources & Permissions

Concord works completely offline with local audio/video files and watched folders. Use recordings you own, have permission to process, or are otherwise legally entitled to use, and obtain any consent needed to record or process other people's speech.

The optional YouTube link downloader (`yt-dlp`) is **disabled by default** and is not bundled with Concord. Enabling it in **Settings → Downloads & Schedule** (or when pasting a link in **Add**) downloads the official release with checksum verification. Following a channel checks only for newly posted videos while Concord is open. Enabling downloads does not grant copyright permission or override platform terms (including [YouTube's Terms of Service](https://www.youtube.com/t/terms)).

## Data Storage & Privacy

- Linux data directory: `~/.local/share/concord/` (respecting `XDG_DATA_HOME`).
- Override the data directory with `CONCORD_DATA=/path/to/dir` for isolated test libraries.
- API keys are stored in a private `0600` file (`ai-providers.json`) outside `library.db`.
- Speech transcription, diarization, voiceprints, keyword search, and built-in semantic search run locally on your computer. Remote text is sent only when you explicitly configure a remote chat or embedding provider.

## Develop & Package on Linux

Prerequisites: Rust, Node.js 24+, pnpm 10, FFmpeg, CMake/Ninja, Vulkan development tools (`glslc`, Vulkan headers/loader), `patchelf`, `pkg-config`, and GStreamer `good`/`bad`/`libav` plugins.

```sh
pnpm install

# Run frontend and Tauri desktop app in development
pnpm desktop

# Run Rust unit tests and TypeScript UI tests
pnpm test

# Build Linux AppImage and .deb packages
pnpm package

# Install the built AppImage into ~/.local/opt/concord with a desktop launcher entry
pnpm install:linux
```

## License

MIT — see [LICENSE](LICENSE). Model weights and third-party runtimes remain governed by their upstream licenses.
