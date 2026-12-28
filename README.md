# StudioLab

**A free, local-first browser studio with BandLab-style flow and Pro Tools-inspired depth.**

StudioLab is an original browser DAW prototype: start a song in seconds, then go deeper with playlists, bus routing, volume automation, clip gain and fades, markers, insert effects, and a keyboard-driven edit workflow. No install, no account, no paywall on your music.

> Status: **0.1.0 working prototype**. Audio is stored locally in your browser. Not affiliated with BandLab or Avid.

![StudioLab studio with the Neon Afterglow demo session](docs/screenshots/studio-dark.jpg)

## Run it

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. On first launch StudioLab generates an original demo session, **Neon Afterglow (Demo)**, entirely in the browser.

```bash
npm run build      # type-check + production build
npm run preview    # preview the production build
npm test           # 26 unit tests
```

## What works now

### Session flow
- Local landing page + session list; create a blank session or open the synthesized demo.
- Editable session title, tempo, time signature, key, and master limiter.
- Debounced autosave to IndexedDB; reload restores the session and its audio.

### Transport + tools
- Play/pause, return to start, cycle (loop) playback, metronome, master fader, master peak/RMS meter.
- Time and bars|beats readout (click to toggle).
- **Tools:** Select, Grabber, Trim, Range, Split (`1`–`5`).
- **Edit modes:** Slip (free) and Grid (snap: 1 bar, 1/2, 1/4, 1/8, 1/16; `G`).
- Zoom in/out, fit to view, follow-playhead toggle.

### Editing
- Drag clips across time and between tracks; trim either edge; split at a click or at the playhead.
- Duplicate clips; remove clips or cut a time range across a lane.
- Clip gain (−24…+12 dB), fade in, fade out.
- Multi-step undo/redo with one undo step per drag gesture.

### Pro Tools-inspired depth
- **Playlists per track:** create, rename, duplicate, switch, and delete alternate playlists. The active playlist is what plays and exports.
- **Markers:** add at playhead (`Shift + M`), jump, rename, delete.
- **Volume automation:** click an automation lane to add points, drag to shape, Alt-click or double-click to remove; followed by playback and WAV export.
- **Mixer:** channel strips for tracks, Bus A / Bus B submixes, and a sticky master strip with vertical faders, pan, mute, solo, record-arm, routing, and live peak/RMS meters.
- **Effects:** per-track 3-band EQ (140 Hz / 1 kHz / 7 kHz) and compressor; loudness/peak master limiter.
- **Routing:** each track can feed Master, Bus A, or Bus B.
- **Inspector:** context-sensitive clip, track, and session controls.

### Audio I/O
- Import audio with the **Import** button or drag/drop files onto the studio. Dropping on a lane places clips at that point in time.
- Record from a microphone: arm a track (`R`), press Record (`R` / red button); the take is decoded and added at the record start position.
- **Export WAV:** offline stereo 44.1 kHz / 16-bit render through the same routing, clip gain/fades, automation, EQ/compressor, buses, pan, and limiter used for playback.

### Presentation
- Dark and light themes (persisted; applied before first paint).
- Responsive studio layout for narrower desktop windows.

![StudioLab landing page](docs/screenshots/landing-dark.jpg)

## Keyboard shortcuts

| Action | Shortcut |
|---|---|
| Play / pause | `Space` |
| Return to start | `Home` or `Enter` |
| Start / stop recording | `R` |
| Cycle (loop) on/off | `C` |
| Metronome on/off | `M` |
| Add marker at playhead | `Shift + M` |
| Slip / Grid mode | `G` |
| Volume automation lane | `A` |
| Tools | `1` Select · `2` Grabber · `3` Trim · `4` Range · `5` Split |
| Split selected clip at playhead | `S` |
| Duplicate selected clip | `⌘/Ctrl + D` |
| Delete clip or range | `Delete` / `Backspace` |
| Undo / Redo | `⌘/Ctrl + Z` / `⇧ + ⌘/Ctrl + Z` |
| Zoom in / out | `⌘/Ctrl + +` / `⌘/Ctrl + -` |
| Fit session to view | `F` |
| Follow playhead | `L` |
| Save now | `⌘/Ctrl + S` |
| Shortcuts panel | `?` |
| Clear selection | `Esc` |

Shortcuts pause while typing in a field. The in-app **Shortcuts** tab has the full reference.

## Architecture

```text
UI (React + Vite)
  ├─ Dashboard / Studio shell / Timeline / Inspector / Mixer
  └─ store/useStudioStore.ts (Zustand + Immer document, history, UI state)
         │
         ├─ audio/engine.ts     Realtime Web Audio graph + scheduler + meters
         ├─ audio/render.ts     OfflineAudioContext → WAV mixdown
         ├─ audio/wav.ts        PCM16 WAV encoder + waveform peaks
         ├─ audio/demo.ts       Procedural demo session (no third-party audio)
         └─ storage/db.ts       IndexedDB: projects + audio blobs
```

Key design choices:
- The **document** (`Project`) is immutable and undoable; transport/UI state is separate.
- Every document mutation flows through one store, with `beginGesture`/`updateLive`/`endGesture` coalescing pointer drags into single undo steps.
- The realtime engine and offline renderer share the same signal chain design: clip gain/fades → automation → EQ → compressor → fader → pan → bus → master limiter. Edits while playing reschedule from the current transport position.
- Audio blobs live in IndexedDB in 0.1.0 (OPFS is the planned upgrade); project documents are small JSON.

### Directory map

```text
src/
├── App.tsx                   Hash routes, project open/close, transport loop
├── main.tsx                  Entry point
├── types.ts                  Project/track/clip/asset/UI types
├── styles.css                Theme tokens, shared controls, landing page
├── studio.css                Studio, timeline, sidebar, mixer
├── audio/
│   ├── engine.ts             Realtime graph, scheduling, meters
│   ├── render.ts             Offline WAV bounce
│   ├── wav.ts                WAV encoder + peak analysis
│   └── demo.ts               "Neon Afterglow" procedural arrangement
├── components/
│   ├── Dashboard.tsx
│   ├── Studio.tsx            Studio shell, shortcuts, drag/drop, import
│   ├── StudioHeader.tsx
│   ├── TransportBar.tsx      Tools, modes, transport, master, zoom
│   ├── RightSidebar.tsx      Inspector / markers / shortcuts
│   ├── MixerPanel.tsx
│   ├── common.tsx            Editable fields, live sliders, meters, toast
│   └── timeline/
│       ├── TimelineArea.tsx  Scroll geometry, lanes, playhead follow
│       ├── Ruler.tsx         Bars/beats, scrub, cycle region, markers
│       ├── TrackHeader.tsx
│       ├── ClipView.tsx      Waveform canvas, fades, move/trim drags
│       └── AutomationLane.tsx
├── lib/                      Pure helpers, clip ops, shortcuts, tests
├── store/useStudioStore.ts   Session actions, history, import, recording, export
└── storage/db.ts             IndexedDB helpers
```

## Demo session

**Neon Afterglow (Demo)** is synthesized at runtime: a 92 BPM, 16-bar, A-minor sketch with Drums, Sub Bass, Keys (routed to Bus A with EQ), Lead (with volume automation), and an armed Vocal track. Markers split it into Intro / Verse / Hook / Outro and a cycle region covers the Verse. Drums also include an empty “Alt / no drums” playlist to show playlists. No audio files are shipped; everything is generated from deterministic DSP and WAV-encoded in the browser.

## Known limitations in 0.1.0

- Tempo/meter changes adjust the grid and snap spacing; existing clips stay at their absolute timeline positions (no time-stretch or tick-based relocation yet).
- Structural edits while playing rebuild and reschedule the graph from the current position rather than crossfading seamlessly.
- Recording uses MediaRecorder and then decodes the take (no sample-accurate AudioWorklet capture, input monitoring, or latency compensation yet).
- Not yet implemented: MIDI/instruments/piano roll, take comping, Shuffle/Spot modes, sends/returns, VCA/folder tracks, scrubber/pencil/glue tools, crossfades/batch fades, project archive export, stems/MP3 export, cloud sync, collaboration, sharing/community, mobile-first layout.
- Audio blobs use IndexedDB; very large sessions will hit memory/quota limits sooner than an OPFS-backed store would.
- Desktop Chromium is the primary tested target; Safari/Firefox need device testing.

## Reference hygiene

BandLab and Pro Tools were used only to understand public behavior and workflows. StudioLab does not copy BandLab markup, styles, scripts, images, sounds, loops, fonts, or account data.

- Raw BandLab captures (`reference/*.mhtml`, the saved Studio HTML + assets) contain personal account data in `window.fromAPI`. They are ignored by `.gitignore` and must not be committed.
- Product notes are in [`docs/BUILD_REFERENCE.md`](docs/BUILD_REFERENCE.md) and [`docs/STUDIO_REFERENCE_ANALYSIS.md`](docs/STUDIO_REFERENCE_ANALYSIS.md).
- Demo audio is original and procedurally generated.

## Roadmap

1. OPFS asset storage + project archive import/export.
2. MIDI instrument tracks, piano roll, built-in synth/drum sampler, MIDI input, tempo map.
3. Sends/returns, reverb/delay, gain-reduction meters, clip indicators, crossfades, take comping.
4. Sample-accurate capture, seamless live edits, Safari/Firefox hardening.
5. Accounts, cloud sync, sharing pages, and live collaboration.
