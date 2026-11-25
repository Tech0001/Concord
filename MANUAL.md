# Concord User Manual

Concord is a local-first desktop research workspace for audio and video recordings, transcripts, speaker profiles, Markdown documents, research notes, and optional AI assistance.

---

## 1. Setup & Libraries

On first launch, Concord guides you through choosing a library:

- **Start a new library** creates a fresh SQLite archive in `~/.local/share/concord/library.db`.
- **Import existing library…** imports recordings, transcripts, speaker profiles, notes, documents, and folder/channel settings from an earlier Electron Concord `pipeline.db` (read-only; the original file is untouched).

To enable local transcription and speaker identification, open **Settings → Speech** and click **Prepare speech**. Concord installs its own private Python environment, voice matcher, and checksum-verified models inside its data folder without modifying system Python. Allow roughly 5 GB of free disk space; interrupted downloads resume automatically.

---

## 2. Adding & Following Media

Click **Add** in the top bar (or drag and drop audio/video files or a folder anywhere on the window):

- **Files**: Adds selected recordings immediately and queues them for transcription.
- **Folder**: Scans the folder (including subfolders). Enable **Keep watching this folder** to list it under **Following** in the sidebar and automatically detect new files while Concord is open.
- **Links** *(optional, off by default)*: Pasting a video link downloads and transcribes that recording. Pasting a channel or playlist link follows it for **newly posted videos from that point forward** (older back catalogs are not downloaded automatically; paste an individual video link for older items).

Choose **Personal** or **Work** and whether to **Identify speakers** before confirming. New items process automatically unless **Activity** is paused.

---

## 3. Library & Player

Use the **Library** to filter by category (`Personal` / `Work` / `Both`), status, collection, or search text, and switch between grid and list views. Use multi-select checkboxes to bulk re-transcribe or move recordings between Personal and Work.

Inside a recording:

- **Seek & play**: Click any transcript line or timestamp to jump directly to that moment.
- **Resize panes**: Drag the vertical divider between video and transcript (double-click to reset).
- **Select a range**: Shift-click lines, press `I` / `O` for in/out points, or drag timeline handles. From the range bar you can **Loop**, **Copy text**, **Save as note**, or **Export** trimmed `M4A`, `MP3`, `MP4`, `TXT`, `MD`, or `SRT`.
- **Playback tools**: Adjust playback speed, toggle **Skip gaps**, or open **Pop-out video**.
- **Voice labels**: Click a speaker label on any turn to assign or create a speaker profile.

---

## 4. Speakers

Open **Speakers** to manage named voice profiles:

- Each person can hold multiple voiceprints across different microphones and recordings.
- Expand a speaker to see every recording where they spoke and jump straight to their turns.
- Use the **Unidentified voices** review queue to name recurring speakers, merge duplicates, or mark background noise.

---

## 5. Search (Keywords & By Meaning)

The **Search** page combines exact and meaning-based retrieval in one workspace:

- **Keywords**: Instant full-text search across transcripts, documents, and notes. Switch between **All words** and **Exact phrase**, with grouped results per recording and highlighted matches.
- **By meaning**: Semantic vector search powered by your configured embedding provider (default: local `Qwen3-Embedding-0.6B` on GPU or CPU, no API key required).
- **Filters**: Toggle **Filters** to narrow by source type, collection, speaker, tag, or date range.
- **Building the search index**: Click **Build search index** (or **Update search index**) directly in **Search → By meaning**, **Settings → AI & Search**, or **Activity → Status & Health**. Indexing can be stopped and resumed without losing completed sources; live progress appears in **Activity → Queue → Now**.

---

## 6. Ask Concord & AI Chat

Press **`Ctrl+J`** or click **Ask** in the top bar from any screen to open the side chat panel (click **Full view** or select **AI** in the sidebar for a full-screen workspace). Conversations and drafts are shared between both views.

Choose the context for each message right above the text box:

- **My archive**: Searches up to 10 relevant passages from your library and grounds the answer with numbered `[1]`, `[2]` citations (hover to preview, click to jump to the source, or click **Save as note**). If no semantic index exists yet, Concord automatically falls back to keyword retrieval and provides a one-click **Build search index** button on the reply.
- **This recording**: Restricts retrieval and conversation history to the recording currently open in the player.
- **Concord help**: Shares the built-in product guide and a sanitized diagnostic snapshot (no file paths, keys, or transcript text) to help troubleshoot setup or settings.
- **Just chat**: General conversation without archive passages or app diagnostics.

Press **`Enter`** to send and **`Shift+Enter`** for a new line on desktop.

---

## 7. Notes, Map & Docs

- **Notes**: Capture research notes with one or more anchored transcript ranges or document quotes, tags, and typed connections to other notes.
- **Map**: Visualize notes, recordings, documents, and typed connections across multiple interactive layouts.
- **Docs**: Connect local Markdown / plain-text folders, sync edits, browse by folder, and highlight passages to save as anchored notes.

---

## 8. Activity

**Activity** consolidates all background work and archive maintenance into four tabs:

- **Queue**: Live **Now** progress (downloads, transcription, semantic indexing, repairs), **Needs attention** (Retry, Ask for help, Remove), **Up next**, **Following** (**Check all now**), **Automatic AI**, and **History**. Use **Pause / Resume** in the header to hold new work while letting the current job finish.
- **Status & Health**: Archive totals, coverage cards (with direct **Build / Update search index** actions), channels table, **Run health audit**, one-click repairs, and the embedding compatibility guard.
- **Logs**: Live **Activity / Debug** application terminal with search, pause, copy, and collapsible **Runtime diagnostics**.
- **Backups**: Create verified `.sqlite` database backups (including notes, chats, indexes, and settings) and validate/stage restores applied safely on next restart.

---

## 9. Settings

Settings are organized into four focused tabs:

- **General**: Theme, Dark/Light/System mode, transcript font & size, library location, Backups shortcut, legacy database import (when empty), and version info.
- **AI & Search**: Configure **Search & Embeddings** (and manage the **Semantic search index** directly underneath), **Chat & Summaries** (Codex CLI, Claude Code CLI, ChatGPT sign-in, Ollama / LM Studio, OpenRouter, or custom OpenAI-compatible server), and **After transcription** automation (optional auto-embed and auto-summary for new recordings).
- **Speech**: Unified CPU/GPU device selection, transcription language, transcripts export folder (channel subfolders with `.md` + `.json`), hardware/model readiness checks, and **Prepare / Repair speech**.
- **Downloads & Schedule**: Enable/disable optional YouTube downloads (`yt-dlp` installer & updater), download folder, quality/codec/audio-only preferences, optional sign-in cookies, check interval, daily download limit, pace, and automatic retries.

---

## 10. Tools & Shortcuts

Reach **Tools** from **Add** (Record voice) or any recording's menu (**Extract audio**).

| Shortcut | Action |
| --- | --- |
| `Ctrl+K` | Open Search / Command Palette |
| `Ctrl+J` | Toggle Ask Concord panel |
| `Space` | Play / Pause (in Player) |
| `I` / `O` | Set range start / end (in Player) |
| `Enter` / `Shift+Enter` | Send message / New line (in Ask Concord) |

---

## 11. Data Locations & Environment Variables

- **Default Linux data folder**: `~/.local/share/concord/`
- **AppImage install location**: `~/.local/opt/concord/Concord.AppImage`
- **`CONCORD_DATA`**: Set to a custom folder path to run Concord against an isolated test library (legacy `CONCORD_NEXT_DATA` is also respected as a fallback).
