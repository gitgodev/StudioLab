# StudioLab — Build Reference

**Status:** Living reference; implementation started 2026-12-27  
**Last updated:** 2026-12-27  
**Working name:** StudioLab (from the workspace folder; rename if needed)

> **Positioning update (2026-12-27):** StudioLab combines **BandLab's approachable, browser-first studio workflow** with **Pro Tools-grade editing, routing, playlists, automation, and mixing depth**. See [`STUDIO_REFERENCE_ANALYSIS.md`](./STUDIO_REFERENCE_ANALYSIS.md) for the saved Studio session analysis and the Pro Tools capability matrix.

## 1. Purpose

StudioLab is a free, browser-based music studio: record, arrange, mix, and share music without installing a desktop DAW. The goal is to give people a credible free alternative to BandLab, especially as BandLab moves toward a paid-only model — with more of the precision and depth that Pro Tools users expect.

BandLab is the **behavioral and UX reference**, not a codebase or asset source. We are building an original product with its own name, branding, interface, audio engine, content, and community.

### Product promise

> Open the browser, start a song, invite collaborators, and export it without a paywall — with the editing depth to finish it properly.

### Principles

1. **Free core stays free** — creating, editing, saving, collaborating, and exporting are not locked behind a paywall.
2. **Fast to first sound** — a new user can record or import audio within one minute of opening the app.
3. **Depth on demand** — simple enough for a first song, deep enough for playlists, buses, automation, clip gain, markers, and keyboard-driven editing.
4. **Non-destructive by default** — edits, effects, and mixes can be changed or undone.
5. **Project ownership** — users can download their project and stems at any time.
6. **Works on ordinary hardware** — prioritize Chromium-based desktop browsers first, then Safari/Firefox and touch devices.
7. **Collaboration is a first-class feature** — not a bolt-on, but delivered in stages.
8. **No copied assets or API abuse** — clean-room implementation using public behavior as inspiration.

### Non-goals for the first release

- Real-time, low-latency audio jamming over the internet (separate R&D track).
- A full third-party VST/AU plugin ecosystem.
- Video editing.
- Mobile parity on day one.
- Copying BandLab's visual identity, proprietary loops, or undocumented private APIs.

---

## 2. Reference snapshot: BandLab landing page

A user-supplied page snapshot of `https://www.bandlab.com` was reviewed on 2026-12-27.

### Observed metadata

| Field | Value |
|---|---|
| Site | BandLab |
| App version | `10.3.24` |
| Build hash | `3fd0e6a036b5a1bcca49361dd8ca22a7e3819138` |
| Page title | BandLab |
| Character set / base | UTF-8, `<base href="/">` |
| Theme color | `#282c32` |
| Styling | Separate BandLab Sans font CSS + main app CSS |
| Main script | ES module (`type="module"`) |
| Legacy support | `<script nomodule>` redirects older browsers to a help article |

### Shell structure observed

The page is an application shell: a server-rendered HTML skeleton plus client-side routing and custom components. Its notable regions are:

- Promo banner and download-app banner.
- Global site top bar and tab bar.
- Main routed view (`ui-view`).
- Back-to-top control.
- Persistent **global player**.
- Flyout and modal roots.
- Overlay routed view.
- Floating chat/conversation area.
- Privacy banner.
- Theme boot script that persists `appTheme` in `localStorage` and applies `data-theme="dark" | "light"` to `<body>` based on a saved choice or `prefers-color-scheme`.

The `window.fromAPI` object is a server-injected bootstrap payload containing the signed-in user's profile and feature state. **Do not copy this object into the repo.** The reviewed payload contains personal account data.

### Useful lessons for StudioLab

1. **Persistent playback belongs at the app root.** The global player sits outside the routed view so music can keep playing while the user browses.
2. **Separate shell layers.** Banners, navigation, dialogs, overlays, and chat each have their own mount point.
3. **Theme is applied before the app paints.** Use a tiny inline boot script to avoid a flash of the wrong theme.
4. **Split marketing routes from studio routes.** The landing page can be lightweight while the editor loads the heavy audio code on demand.
5. **Do not imitate the legacy stack.** AngularJS-era markers (`ng-*`, `ui-view`) are historical context, not a recommendation.

### Saved-page handling

The raw HTML pasted into chat is **not** stored in this repository because it includes account PII. If a full saved page is added later:

- Store it under `reference/raw/` and exclude that folder from git, or
- Sanitize it first by removing the `window.fromAPI` payload, account identifiers, email addresses, and personal links, then place it under `reference/snapshots/`.

---

## 3. Target users and core journeys

### Primary users

- Singer-songwriters and producers who need a quick multitrack recorder.
- Bedroom musicians collaborating remotely by exchanging tracks and comments.
- Podcasters and content creators doing simple voice + music edits.
- Music fans who want to listen, remix, and share without buying software.

### Core journeys

1. **Create and record** — sign in (or start locally), create a project, set tempo, add an audio track, record vocals or guitar, hear it back.
2. **Build a track** — add drums/MIDI instrument tracks, drag in loops or recordings, split and move clips, create a chorus and verse.
3. **Mix** — add EQ, compression, reverb, and delay; balance faders, pan, mute, solo; watch master levels; avoid clipping.
4. **Save and export** — autosave locally, optionally sync to cloud, export a WAV mixdown and individual stems.
5. **Collaborate** — invite a collaborator, let them add tracks or edit, leave timestamped comments, review versions.
6. **Share** — publish a private or public link, embed a player, and optionally list it in a community feed.

---

## 4. Feature scope and milestones

### Scope table

| Area | MVP (v0.1) | Next (v0.2+) |
|---|---|---|
| Projects | Create, rename, delete, autosave locally | Import/export project archive, cloud sync, version history, templates |
| Audio tracks | Multiple tracks, import, record, arm, mute, solo | Input monitoring, take comping, pitch/time stretch, track freeze |
| Arrangement | Select, grabber, trim, range, split, duplicate, delete, cycle region, snap-to-grid, Slip mode | Shuffle/Spot modes, clip groups, crossfades, batch fades, tempo map |
| Playlists | Multiple playlists per track: new, switch, rename, duplicate, delete | Loop recording, take lanes, comping |
| Markers | Add at playhead, jump, rename, delete | Memory locations with comments and selection recall |
| Automation | Track volume automation lane; points add/drag/delete; playback + export | Pan/send/mute automation, Touch/Latch/Write/Trim modes, preview |
| MIDI | Not required for first sound; schema reserved | Piano roll, built-in synth, drum sampler, MIDI input, tempo map |
| Effects | Per-track 3-band EQ + compressor, master limiter | Reverb, delay, presets, gain reduction meters, sends/returns |
| Mix/routing | Channel strips, pan, meters, output to Master / Bus A / Bus B, master fader | Sends, returns, VCA groups, folder tracks |
| Mix/export | Offline WAV mixdown using the same graph | Stem export, MP3/OGG, normalization, loudness report |
| Persistence | IndexedDB project + audio blobs, debounced autosave | OPFS for blobs, project archive, account sync, conflict handling |
| Collaboration | — | Shared projects, presence, comments, async track exchange |
| Community | — | Profiles, public shares, follows, discovery feed |
| Platform | Desktop Chromium | Safari, Firefox, tablets/mobile, installable PWA |

### MVP definition of done

A user can complete this loop reliably without losing work:

**Create project → import or record two audio tracks → arrange clips → adjust volume/pan → play back with a moving playhead → undo/redo edits → reload the page and recover the project → export a stereo WAV that matches what they heard.**

### Explicit v0.1 cuts

- No real-time multi-user audio.
- No third-party plugins.
- No MIDI editor yet (but the data model must leave room for MIDI).
- No community feed yet.
- No lossy export formats yet.

---

## 5. Technical architecture

### High-level shape

```text
┌────────────────────────────────────────────────────────────┐
│  Web app (UI)                                              │
│  Landing · Dashboard · Studio editor · Library · Share     │
└───────────────┬────────────────────────────┬───────────────┘
                │ document commands          │ meters / clock
                ▼                            ▲
┌────────────────────────────────────────────────────────────┐
│  Editor core                                               │
│  Project document · selection · undo/redo · autosave       │
└───────────────┬────────────────────────────┬───────────────┘
                │ build/update graph         │ persisted state
                ▼                            ▼
┌───────────────────────────┐    ┌───────────────────────────┐
│  Audio engine (Web Audio) │    │  Storage                  │
│  Transport · scheduler    │    │  IndexedDB (metadata)     │
│  Track graph · effects    │    │  OPFS (audio blobs)       │
│  Recording · export       │    │  Optional cloud sync      │
└───────────────┬───────────┘    └───────────────────────────┘
                ▼
        AudioWorklet / AudioContext / offline render
```

### Recommended stack

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript (strict) | Safer refactors across UI, engine, and data model |
| UI | React + Vite | Large ecosystem, fast iteration, easy code-splitting for the heavy editor |
| Editor state | Zustand (or Redux Toolkit) + command layer | Small reactive store; undo/redo handled as explicit commands/patches |
| Audio | Web Audio API + AudioWorklet | Native low-latency graph; custom DSP and timing where needed |
| Timeline rendering | Canvas 2D first; WebGL/WebGPU only if profiling demands it | Waveforms and playhead need 60 fps without thousands of DOM nodes |
| Local metadata | IndexedDB (via Dexie or idb) | Structured project data and autosave |
| Local audio blobs | Origin Private File System (OPFS), with IndexedDB fallback | Large binary files should not live in localStorage or JSON |
| Collaboration (later) | Yjs + WebSocket relay; object storage for audio | CRDT metadata sync, presence, offline edits |
| Backend (later) | Node/TypeScript service + PostgreSQL + S3-compatible storage | One language across stack; straightforward auth/share APIs |
| Testing | Vitest + Playwright + offline audio assertions | Audio correctness needs both unit and browser-level checks |

> Stack is a recommendation, not a mandate. Lock it in before scaffolding so the engine and UI boundaries stay clean.

### 5.1 Audio engine design

Keep the engine framework-agnostic and free of React imports.

**Transport**

- Commands: play, pause, stop, seek, set loop region, toggle metronome.
- Canonical clock lives in the audio thread (AudioWorklet) or a sample-counted scheduling mechanism; do not drive musical timing from `setInterval`.
- UI reads transport position through a lightweight subscription and renders the playhead with `requestAnimationFrame`.
- Positions in the document are expressed in musical time (ticks at a fixed pulses-per-quarter-note, e.g. 960 PPQ); source offsets inside audio assets are in samples or seconds.
- For MVP, one fixed tempo and 4/4 meter; represent tempo/meter in the model now so a tempo map can be added later.

**Playback graph**

```text
clip players ─┐
clip players ─┼─► track inserts ─► track gain ─► track pan ─┐
clip players ─┘       (EQ, comp, etc.)                      │
                                                            ├─► master bus ─► limiter ─► output
send taps ─────────────────────► return buses ──────────────┘
```

- Each audio clip references an asset plus `timelineStart`, `sourceOffset`, `duration`, gain, and fades. Never destructively trim the underlying asset.
- Decode imported audio once; cache decoded buffers and precomputed waveform peaks. Be explicit about memory limits for long sessions.
- Start with a single-threaded graph and a small number of native Web Audio nodes. Move custom processing (limiter, precise recorder, MIDI synth) behind AudioWorklets.
- Include latency compensation when recording: align captured audio against the transport position and report `baseLatency` / `outputLatency` in diagnostics.

**Recording**

- Acquire input with `getUserMedia` after an explicit user gesture and permission prompt.
- Capture Float32 PCM blocks in an AudioWorklet for WAV-quality takes; keep a MediaRecorder path only as a fallback.
- Support count-in, input monitoring toggle (warn about feedback), and record-arm per track.
- Store takes as blobs in OPFS with metadata in the project document.

**Editing commands**

Treat every user-visible edit as a command on the project document:

```text
addTrack · removeTrack · reorderTrack · renameTrack
armTrack · setTrackGain · setTrackPan · toggleMute · toggleSolo
importAsset · addAudioClip · moveClip · trimClipStart · trimClipEnd
splitClip · duplicateClip · deleteClip · setClipFade · setClipGain
setLoopRegion · setTempo · setMeter · addEffect · setEffectParam
```

- Undo/redo is command-based or patch-based, with gesture coalescing so one fader drag is one undo step.
- Engine receives `apply(command)` or rebuilds affected graph nodes from the new document snapshot. Keep audio-thread messages structured-clone friendly.
- Selection, hover, zoom, and open panels are ephemeral UI state and do not go into undo history.

**Export**

- Use `OfflineAudioContext` with the same graph-building code as realtime playback. Render faster than realtime where possible.
- Export WAV first (16-bit or 24-bit PCM stereo). Stems render one track at a time with identical start/end bounds.
- Add master bus processing in the offline render so the file matches what the user heard. Normalize only as an explicit option.
- Lossy formats (MP3/AAC/OGG) can come later via a WASM encoder, loaded on demand.

**Effect roadmap**

| Stage | Effects |
|---|---|
| MVP | Track gain, pan, mute, solo; master limiter; peak/RMS meters |
| v0.2 | 3-band or parametric EQ, compressor, convolution or algorithmic reverb, delay, sends/returns |
| Later | Saturation, chorus, pitch correction, bus routing, presets, A/B compare |

Each effect instance stores `{ id, type, bypassed, params }`; params are normalized, serializable values. Avoid storing raw AudioNode references in project state.

### 5.2 Editor state and rendering

- Split state into **project document** (persisted, undoable), **engine state** (transport, meters, active voices), and **UI state** (zoom, selection, panels).
- The timeline/canvas renders tracks, clips, waveforms, grid, selection, and playhead. Keep audio analysis (waveform peaks) in a worker for large files.
- Virtualize track headers and clip lists only if profiling shows DOM cost; canvas usually pays off first for the timeline.
- Use CSS variables for theme tokens; keep theme boot logic small and identical to the reference lesson: read saved preference, fall back to `prefers-color-scheme`, set `data-theme` before first paint.
- Lazy-load the studio editor route and audio worklets; keep the landing page and dashboard light.

### 5.3 Storage model

- **Project JSON:** tracks, clips, FX, settings, references to assets. Versioned with `schemaVersion` and migrations.
- **Audio blobs:** OPFS where available; IndexedDB fallback. Track assets by checksum so duplicate imports can be deduplicated.
- **Autosave:** debounce document saves; flush on `visibilitychange`/`beforeunload`; keep last-known-good snapshots for recovery.
- **Project file export:** a zip archive containing `project.json` plus audio assets and a manifest. This guarantees user ownership and portability.
- **Limits:** localStorage is only for tiny preferences (theme, panel sizes), never project data.

### 5.4 Collaboration path (after local MVP)

1. **Async exchange** — export/import project archive; share stems and comments.
2. **Cloud projects** — authenticated sync with autosave, version history, and restore.
3. **Live collaborative editing** — Yjs document for metadata/clips/FX; audio blobs uploaded separately to object storage; presence cursors and selections.
4. **Comments and review** — timestamped comments anchored to the project timeline.
5. **Optional real-time jam** — WebRTC audio experiment, separate from the core editor promise.

Do not start with CRDT complexity before the single-user editor is stable. Design the document so commands can be applied locally or remotely, and so asset references are stable IDs.

---

## 6. Draft data model

Illustrative TypeScript-style shapes; final field names can change.

```ts
type Id = string;

interface Project {
  id: Id;
  schemaVersion: number;
  title: string;
  bpm: number;                 // fixed tempo for MVP
  timeSignature: [number, number];
  ppq: 960;
  loopRegion: { startTick: number; endTick: number } | null;
  tracks: Track[];
  assets: AudioAsset[];
  effectPresets?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

interface Track {
  id: Id;
  type: 'audio' | 'midi' | 'drum'; // only 'audio' rendered in MVP
  name: string;
  color: string;
  gainDb: number;
  pan: number;                 // -1..1
  muted: boolean;
  soloed: boolean;
  armed: boolean;
  clips: Clip[];
  inserts: EffectInstance[];
  monitorInput?: boolean;
}

interface Clip {
  id: Id;
  trackId: Id;
  assetId?: Id;
  timelineStartTick: number;
  lengthTicks: number;
  sourceOffsetSec: number;
  sourceDurationSec?: number;
  gainDb: number;
  fadeInTicks: number;
  fadeOutTicks: number;
  notes?: MidiNote[];          // reserved for MIDI tracks
}

interface MidiNote {
  id: Id;
  pitch: number;               // MIDI note number
  velocity: number;            // 1..127
  startTick: number;
  durationTicks: number;
}

interface AudioAsset {
  id: Id;
  name: string;
  mimeType: string;
  durationSec: number;
  sampleRate: number;
  channels: number;
  storageKey: string;          // OPFS path or cloud object key
  peaksKey: string;
  checksum: string;
  license?: string;            // important for loops/samples
}

interface EffectInstance {
  id: Id;
  type: string;                // 'limiter' | 'eq3' | 'compressor' | ...
  bypassed: boolean;
  params: Record<string, number | boolean | string>;
}
```

Notes:

- Positions are in ticks for tempo-independent arrangement; audio asset offsets are in seconds/samples.
- Track `gainDb` and master settings must have explicit ranges and validation.
- A tempo map, automation lanes, buses/returns, and takes can be added as schema versions without rewriting the core clip model.

---

## 7. UI blueprint

### Screen map

| Screen | Purpose |
|---|---|
| Landing / marketing | Explain the free promise, show a live demo, link to studio |
| Dashboard | Recent projects, create/import, templates, storage status |
| Studio editor | The DAW workspace (highest engineering priority) |
| Library | Imported audio, recordings, loops, instruments later |
| Share / player | Public or private listen page with comments later |
| Account / settings | Profile, theme, audio devices, storage, export data |
| Community (later) | Public projects, follows, discovery |

### Studio workspace layout

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Top bar: project name · save status · undo/redo · invite · export    │
├───────────────┬──────────────────────────────────────────────────────┤
│ Track headers │ Timeline / arrangement                              │
│ ───────────── │  ruler · bars · loop region · playhead              │
│ [+ Audio]     │  ┌──────────── track lane ───────────────────────┐   │
│ Mute Solo     │  │  ▓▓▓▓▓ clip ▓▓▓▓▓      ▓▓▓ clip ▓▓▓          │   │
│ Vol  Pan      │  └───────────────────────────────────────────────┘   │
│ FX            │                                                      │
├───────────────┴──────────────────────────────────────────────────────┤
│ Transport: ⏮ ◀ ▶ ⏹  loop · metronome · position · tempo · meter       │
├──────────────────────────────────────────────────────────────────────┤
│ Bottom drawer (resizable): Mixer | Piano roll (later) | FX | Assets  │
└──────────────────────────────────────────────────────────────────────┘
```

### Shell slots for StudioLab

Mapping the lessons from the reference page to our own shell:

| Reference region | StudioLab equivalent |
|---|---|
| Top bar / tab bar | App header with workspace navigation and project actions |
| Routed main view | Dashboard, Studio, Library, Settings routes |
| Global player | Persistent playback controller (shared across editor and library) |
| Flyout / overlay / modals | Command palette, asset picker, export dialog, invite dialog, shortcuts |
| Floating chat | Collaboration chat/comments panel (later) |
| Promo / privacy banners | Release notes, storage warnings, cookie/privacy notice |

### Essential interactions (MVP)

- Space = play/pause; Home = return to start; R = record (with count-in); L = toggle loop.
- Drag clips horizontally/vertically between tracks; snapping toggle for bar/beat/off.
- Trim clip edges; split at playhead or pointer; delete; duplicate.
- `Cmd/Ctrl+Z` and `Shift+Cmd/Ctrl+Z` for undo/redo.
- Mouse wheel scroll; `Cmd/Ctrl` + wheel zoom; fit project to view.
- Right-click context menus for clips and tracks.
- Accessible focus states and keyboard-operable dialogs; do not rely on color alone for mute/solo/record states.

---

## 8. Quality bar and testing

### Performance targets (desktop, mid-range laptop)

| Metric | Target |
|---|---|
| Time to interactive on dashboard | < 2 s on a warm load |
| Editor ready after route load | < 4 s on a warm load, excluding asset decode |
| UI responsiveness during playback | 60 fps playhead/meters where hardware allows; no dropped audio from UI work |
| MVP project load | At least 16 simultaneous mono/stereo audio tracks on a typical 2023+ laptop |
| Startup/seek latency | Perceptually immediate on local projects; report measured latency in diagnostics |
| Autosave | No lost edits after a short debounce; recovery snapshot always available |

Targets are hypotheses to validate on real devices, not guarantees.

### Test strategy

- **Unit:** tick/second conversions, clip trim/split math, undo/redo command symmetry, serialization/migrations, project archive round-trip, WAV encoding headers.
- **Audio integration:** render small deterministic projects with `OfflineAudioContext`; assert duration, peak level, silence regions, and approximate sample alignment for known signals.
- **Browser E2E:** create project, import fixture WAV, duplicate/split/move clips, reload and verify recovery, export and validate the WAV.
- **Recording:** use Chromium fake media stream flags for deterministic tests; manually test real microphones and permissions.
- **Compatibility smoke tests:** current Chrome/Edge, Safari, and Firefox; document known limitations.
- **Failure tests:** denied microphone permission, missing OPFS, quota exceeded, corrupt project archive, interrupted save.

### Diagnostics

Offer an in-app “Audio diagnostics” panel showing sample rate, output latency, active input device, engine state, dropped frames, and export settings. It reduces support pain and makes bug reports actionable.

---

## 9. Privacy, legal, and sustainability guardrails

### Clean-room rules

- Use BandLab only to understand public behavior and common DAW workflows.
- Do not copy HTML, CSS, JavaScript, images, icons, fonts, sounds, loops, or copy text into StudioLab.
- Do not use the BandLab name or logo in a way that implies affiliation or endorsement.
- Do not call undocumented private BandLab APIs or automate their service.
- Choose a distinct name and visual identity before any public launch; check trademarks and domain availability.
- Every bundled loop, sample, font, and icon needs a documented license compatible with redistribution.

### Privacy

- The page snapshot's `window.fromAPI` payload contains email, birthday, linked social accounts, profile IDs, and preferences. Keep it out of the repo, docs, analytics, and demo fixtures.
- Request microphone access only when the user arms/records, explain why, and show a clear indicator while recording.
- Provide account/data export and deletion before adding cloud sync.
- Do not upload local projects by default; cloud sync must be an explicit choice.

### Free-product sustainability

“Free” still has real costs: storage, bandwidth, auth, and moderation. Decide early:

- Free core features (editing, local projects, export, basic cloud projects) are never paywalled.
- Optional supporter tier for extra cloud storage, larger projects, or cosmetic perks.
- Transparent limits (e.g., active cloud projects or storage quota) that do not hold a user's own music hostage.
- Local-first architecture keeps marginal cost low and lets the app work offline.

---

## 10. Roadmap

### Phase 0 — Foundations (1–2 weeks)

- Lock stack and repo structure.
- Scaffold web app shell, theme system, routing, and empty dashboard.
- Build transport proof of concept: load one audio file, play/pause/seek, audible test, playhead.
- Define project schema v0 and WAV encoder tests.

**Exit criteria:** an imported WAV plays in the browser with a working transport and offline render test passing.

### Phase 1 — Single-user MVP (4–8 weeks)

- Multi-track audio import/record, arrangement edits, undo/redo.
- Track controls, master limiter and meter.
- OPFS + IndexedDB persistence, autosave, recovery, project archive import/export.
- Stereo WAV mixdown and stem export.
- Reliable keyboard shortcuts, accessible dialogs, diagnostics panel.

**Exit criteria:** MVP definition of done in Section 4 passes on Chrome/Edge desktop.

### Phase 2 — Production-ready studio (4–8 weeks)

- MIDI tracks with built-in synth and drum sampler; piano roll.
- Effects suite: EQ, compressor, reverb, delay; sends/returns.
- Loop/asset library, templates, snapshots, markers, automation.
- Performance profiling, Safari/Firefox hardening, PWA install.

### Phase 3 — Cloud and collaboration

- Accounts, cloud project sync, version history.
- Project sharing pages and comment threads.
- Live collaborative editing via CRDT metadata + object storage audio.
- Roles and permissions (owner, editor, viewer/commenter).

### Phase 4 — Community and growth

- Profiles, follows, public discovery feed.
- Import/migration guides for people leaving paid platforms (only where lawful and user-authorized).
- Supporter tier and storage plans.

---

## 11. Decisions and open questions

### Locked for the first build (2026-12-27)

1. **Stack:** React + TypeScript + Vite, Zustand + Immer for the document store, Web Audio API / Web Audio worklets-ready engine, lucide-react icons. No backend.
2. **Target browsers/devices:** desktop Chromium first; responsive fallbacks for narrower windows. Safari/Firefox hardening remains open.
3. **Sign-in:** none — local-first, no account required.
4. **Storage:** IndexedDB for project documents and audio blobs in this build. OPFS for binary assets is the next storage upgrade.
5. **Collaboration priority:** not in the first build; local single-user studio first.
6. **MIDI/instruments:** deferred to the next milestone; the schema already distinguishes track types and clip notes fields for it.
7. **Reference material:** sanitized observations live in `docs/STUDIO_REFERENCE_ANALYSIS.md`; raw captures with account data stay ignored and local.
8. **Demo content:** procedurally synthesized in the browser — no third-party audio, loops, or BandLab assets.

### Still open

- **Name and branding:** confirm “StudioLab” does not infringe an existing product; check domain/trademark before a public launch.
- **License:** decide open-source license and contribution model.
- **Monetization / cloud costs:** supporter perks vs. donation-funded; hosting plan for optional sync.
- **Safari/Firefox scope:** which browser is the first non-Chromium target?

---

## 12. Current state and next steps

### Built in 0.1.0

- Local **landing + session dashboard** and full **studio workspace**: header, transport/tool toolbar, timeline, track headers, inspector/markers/shortcuts sidebar, collapsible mixer, dark/light themes.
- **Original demo session** (“Neon Afterglow”) synthesized at 92 BPM, with playlists, markers, cycle region, EQ/compressor, automation, and Bus A routing.
- **Audio engine:** transport clock, clip scheduling with fades and gain, volume automation, EQ + compressor, Bus A/B, master limiter, peak/RMS meters, metronome, WAV bounce.
- **Editing:** Select / Grabber / Trim / Range / Split tools, Slip / Grid modes, drag across time/tracks, trim, split, duplicate, range delete, clip gain/fades, undo/redo with gesture coalescing.
- **I/O:** audio import, microphone recording, autosave to IndexedDB, reload recovery, stereo 16-bit WAV export.

### Built in 0.2.0

- **MIDI instruments + piano roll:** instrument tracks with four built-in Web Audio instruments (*Studio Keys*, *Sub Bass*, *Pulse Lead*, *Drum Kit*), per-track level/attack/release/cutoff, a draw/move/resize/erase piano roll with velocity and instrument controls, MIDI clip previews on the timeline, and MIDI clips that can be split/trimmed/range-cut/duplicated/comped like audio clips. Adding an instrument track creates a 4-bar MIDI clip at the playhead and opens the Piano Roll.
- **Take comping:** new bottom-dock **Take Comp** panel. Active playlist is the COMP target; other playlists are TAKE lanes. Drag across a take lane to copy that range into the comp (non-destructive, replaces only the selected range in the comp), Erase tool for comp lane ranges, New Comp / New Take actions, waveform previews in lanes, audio + MIDI support.
- **Shuffle and Spot modes:** toolbar now has Slip / Grid / Shuffle / Spot.
  - Shuffle: clips stay packed end-to-end; moves reorder by pointer position, trims ripple following clips, deletes close the gap, cross-track drops insert and repack; duplicate appends at the end.
  - Spot: clicking a clip opens a placement dialog accepting `bar|beat|tick` (one-based) or seconds, with live preview, Enter to place, Esc to cancel.
- **Sends + returns:** two fixed aux returns — convolution reverb (generated 2.7 s stereo impulse) and feedback delay with live delay time/feedback and damped repeats. Each track has Pre/Post send slots for both returns; mixer now includes FX return strips with faders/meters/counts; Inspector includes Sends and Returns sections. Offline bounce adds a 2.6 s tail when sends are active.
- **VCA groups:** create/rename/delete VCA groups in the Inspector, assign tracks via the Track panel, ride group faders in new mixer VCA strips. VCA gain offsets member levels (after automation, before inserts/fader) without carrying audio; included in playback, meters, and export.
- **Model/schema v2:** `clip.kind` (`audio` | `midi`) with optional `notes`; `track.type` (`audio` | `instrument`), `instrument`, `sends`, `vcaGroupId`; `project.returns` and `project.vcas`. Sessions saved by 0.1.x are migrated automatically on open.
- **Demo updated:** six tracks / fifteen clips — adds a *Midnight Keys* instrument track with two 4-bar MIDI clips, two VCA groups (*Rhythm VCA*, *Synth VCA*), two FX returns with live sends, and two extra MIDI/pink color cues.
- **Tests:** 48 unit tests across seven files: WAV encoding, waveform peaks, clip envelopes, audio and MIDI clip operations, shuffle/comp helpers, Spot parsing, MIDI helpers, schema migration, musical time helpers, summary, and automation interpolation. Browser-verified: MIDI add/drag/resize/delete + playback levels, drum-kit synth output, comping into a new comp, Spot placement, Shuffle reorder + trim ripple, send/return/VCA live gain updates, WAV bounce including MIDI/returns/VCA, incremental autosave/reload.

### Built in 0.3.0

- **Musical Typing + Web MIDI input:** `⌘/Ctrl + K` or the transport keyboard button maps `A W S E D F T G Y H U J K O L P ; '` to two chromatic octaves (`Z`/`X` shift octave). The MIDI In button requests Web MIDI access and listens to all connected inputs with hot-plug refresh. Live notes play through the real track chain using new held-note synth voices with release envelopes. Instrument tracks can be armed (`R`) for MIDI recording; armed/selected logic prefers armed instruments, then the selected instrument, then audio tracks.
- **MIDI recording:** Record on an instrument track writes notes into an existing MIDI clip under the playhead or creates `MIDI Take N` on the active playlist at the bar containing the playhead; held notes finalize on stop; clip length extends to cover recorded material in bar increments. With Cycle on, each loop pass becomes its own `Take N` MIDI playlist when recording stops; active comp stays untouched and the Take Comp panel opens.
- **Tempo map:** Inspector → Session → Tempo map adds tempo changes at the playhead (snapped), with editable BPM, jump, and delete; ruler shows `♩ BPM` flags. New `lib/tempo.ts` integrates piecewise tempo segments for seconds ↔ quarter-note beat conversion, bar/beat grid lines, snapping, metronome beat/accent events, quantize, and loop-take clips. Ruler, track lanes, Take Comp lanes, and Piano Roll all render tempo-aware grid lines instead of uniform CSS gradients. Existing clips/notes stay anchored to timeline seconds (no time-stretch/tick relocation yet).
- **Quantize + transpose:** `Q` / toolbar / Inspector Quantize snaps the selected note (or all notes in the clip if none selected) to the current Grid value using tempo-aware absolute snapping, clamping starts/durations into the clip. Transpose selected note(s) by `−12/−1/+1/+12` buttons or `↑`/`↓` (±1) and `Shift + ↑/↓` (±12), clamped to MIDI 0–127; undoable.
- **Automatic loop-record take splitting:** Cycle + Record on an audio track now decodes the continuous loop recording, plans passes with `lib/loopRecord.ts` (first partial/pre-roll pass, then full loops, partial final pass), slices each pass into a WAV take asset and creates `Take N` playlists, preserving the active comp and opening Take Comp. MIDI loop passes use `AudioEngine.getCyclePass()` for exact pass indexing + wrap-aware note durations and flush into take playlists on stop.
- **Schema v3:** adds `project.tempoEvents`; 0.1/0.2 sessions migrate automatically on open.
- **GitHub Pages:** Vite production base is relative (`./`), hash routing needs no server rewrite, and `scripts/deploy-pages.sh` builds `dist/` and publishes it to the `gh-pages` branch (adds `.nojekyll`). Pages source should be set to **Deploy from a branch → gh-pages / (root)**. A ready-to-use Actions workflow is saved at `docs/github-pages-workflow.yml` for repos/tokens allowed to push `.github/workflows`. Target URL: <https://gitgodev.github.io/StudioLab/>.
- **Tests:** 64 unit tests across nine files, adding tempo integration/grid/snap/metronome events, loop-pass planning + buffer slicing, Musical Typing layout, and updated schema migration. Browser-verified: live Musical Typing synth output, MIDI recording into a new clip (notes + timing), MIDI loop recording creating three per-pass take playlists, quantize snapping under a tempo change, transpose +1/+12/−1, tempo-aware ruler/lanes/inspector, fake-MediaRecorder audio loop splitting into three WAV takes, production subpath build under `/StudioLab/`.

### Known limitations in 0.3.0

- Tempo map is **seconds-anchored**: it changes musical grid/metronome/quantize and new loop takes, but existing clips/notes do not relocate or time-stretch. No tick-based elastic timeline, tempo curve point editing, or meter map yet.
- Web MIDI is Chromium-first and note-on/off only (no sustain, pitch bend, aftertouch, clock, program change). Musical Typing uses physical US key codes, two octaves, and browser key-rollover limits. MIDI loop takes are materialized only when recording stops; no live take lanes during passes, step recording, quantize-on-input, or overdub/replace mode.
- Audio loop splitting assumes MediaRecorder buffer timing (no sample-accurate capture); compressed browser chunks are decoded and re-sliced to WAV assets; silence-only passes can still create a take.
- Comping remains manual range copying (no comp proposals, crossfades, or take solo/mute). Shuffle/Spot remain basic versions; sends limited to the two built-in returns; VCA groups are a single flat offset.
- No mobile/touch-first studio layout yet: landing/dashboard reflow on phones and studio has narrow-window breakpoints, but fixed 252 px track headers, tiny touch targets, no pinch/pan gestures, and no touch-action strategy make real phone editing impractical. Tablets/desktops in landscape are recommended.
- Still absent: audio scrubbing, batch/crossfades, folder tracks, stems/MP3 bounce, project archive import/export, OPFS blobs, cloud sync, collaboration, accounts, sharing/community.
- Audio blobs remain in IndexedDB; large sessions hit memory/quota limits sooner than with OPFS. Desktop Chromium is the primary tested target; Safari/Firefox/mobile need device testing.

### Next steps

1. Mobile/tablet studio mode: touch tool palette, pinch/pan timeline, larger handles, collapsible track headers, bottom-sheet Piano Roll/Comp, Safari/iOS audio + Web MIDI validation.
2. Tick-based musical timing + tempo/meter map relocation, elastic audio/time-stretch, tempo curve editing.
3. Recording depth: sample-accurate AudioWorklet capture + latency compensation, live loop-take lanes during recording, MIDI overdub/replace, sustain/pitch bend, step input, quantize-on-input.
4. Comping ergonomics (crossfades, quick selects, take solo/mute) and remaining Pro Tools depth (more returns/effects, send automation, gain-reduction metering, VCA trim/nested groups, folder tracks, advanced Shuffle/Spot).
5. Project archive import/export + OPFS blob storage, stems/MP3 bounce.
6. Account sync, sharing pages, and live collaboration.

---

## Appendix A — Actual repository layout (0.3.0)

```text
StudioLab/
├── scripts/deploy-pages.sh    # build + publish dist/ to gh-pages branch
├── docs/github-pages-workflow.yml # optional Actions workflow (needs workflow-scope token)
├── public/favicon.svg
├── docs/
│   ├── BUILD_REFERENCE.md
│   ├── STUDIO_REFERENCE_ANALYSIS.md
│   └── screenshots/           # studio, piano roll, comping, landing
├── reference/
│   ├── README.md              # rules for snapshots; no PII
│   └── *.mhtml                # ignored raw captures (account data)
├── src/
│   ├── App.tsx                # hash routing, session open/close, transport loop
│   ├── main.tsx               # entry point
│   ├── types.ts               # document (schema v2) + UI types
│   ├── styles.css             # base/theme tokens, shared controls, landing
│   ├── studio.css             # studio workspace, timeline, sidebar, mixer, v0.2 panels
│   ├── audio/
│   │   ├── engine.ts          # realtime graph, MIDI + audio scheduling, sends/returns, VCA, meters
│   │   ├── synth.ts           # built-in keys/bass/lead/drum synth voices + held live voices
│   │   ├── returns.ts         # convolution reverb + feedback delay chains
│   │   ├── envelope.ts        # clip gain/fade envelope scheduling + tests
│   │   ├── waveform.ts        # shared waveform canvas renderer
│   │   ├── render.ts          # offline stereo WAV mixdown (MIDI + sends + returns + VCA)
│   │   ├── wav.ts             # PCM16 WAV encoder + peak analysis
│   │   └── demo.ts            # procedural demo session + MIDI track + routing
│   ├── components/
│   │   ├── Dashboard.tsx
│   │   ├── Studio.tsx         # studio shell, shortcuts, drag/drop, bottom dock
│   │   ├── StudioHeader.tsx   # Add Track menu, dock toggles
│   │   ├── TransportBar.tsx   # tools, Slip/Grid/Shuffle/Spot, transport, master
│   │   ├── DockHeader.tsx     # Mixer / Piano Roll / Take Comp tabs
│   │   ├── MixerPanel.tsx     # VCA, tracks, buses, FX returns, master
│   │   ├── PianoRollPanel.tsx # note editor + instrument controls
│   │   ├── CompPanel.tsx      # comp target + take lanes + range comping
│   │   ├── SpotDialog.tsx     # exact bar|beat|tick or seconds placement
│   │   ├── RightSidebar.tsx   # clip/track/instrument/sends/playlists/session/returns/VCAs
│   │   ├── common.tsx         # editable fields, live sliders, meters, toast
│   │   └── timeline/
│   │       ├── TimelineArea.tsx
│   │       ├── Ruler.tsx
│   │       ├── TrackHeader.tsx
│   │       ├── ClipView.tsx   # waveform/MIDI preview, fades, shuffle/spot drags
│   │       ├── AutomationLane.tsx
│   │       └── layout.ts
│   ├── lib/
│   │   ├── project.ts         # model defaults, schema migration, time helpers
│   │   ├── clipOps.ts         # audio + MIDI split/range/duplicate operations
│   │   ├── arrange.ts         # shuffle repack/move, comp range copying
│   │   ├── midi.ts            # pitch helpers, Spot time parsing/formatting
│   │   ├── midiInput.ts       # Web MIDI manager + Musical Typing key layout
│   │   ├── tempo.ts           # tempo segments, grid lines, snap, metronome events
│   │   ├── loopRecord.ts      # loop-pass planning + audio buffer slicing
│   │   ├── shortcuts.ts
│   │   └── *.test.ts
│   ├── store/useStudioStore.ts
│   └── storage/db.ts          # IndexedDB projects + blobs
├── tests/fixtures/            # generated test audio
└── package.json
```

## Appendix B — Reference snapshot checklist

When saving a page for research:

- [ ] Remove or redact `window.fromAPI`, auth tokens, emails, names, user IDs, and personal links.
- [ ] Keep only public shell structure and generic notes needed for UX decisions.
- [ ] Record source URL, capture date, and app version in a short header or companion note.
- [ ] Never copy proprietary CSS/JS/images/audio into product code.
- [ ] Treat saved pages as untrusted input; do not execute scripts from them.
