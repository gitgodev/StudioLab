# StudioLab

**A free, local-first browser studio with BandLab-style flow and Pro Tools-inspired depth.**

StudioLab is an original browser DAW: start a song in seconds, then go deeper with MIDI instruments and a piano roll, playlists and take comping, Slip / Grid / Shuffle / Spot edit modes, bus routing, aux sends and returns, VCA groups, volume automation, clip gain and fades, markers, insert effects, and a keyboard-driven workflow. No install, no account, no paywall on your music.

> Status: **0.2.0 working prototype**. Audio and sessions are stored locally in your browser. Not affiliated with BandLab or Avid.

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
npm test           # 48 unit tests
```

## What works now

### Session flow
- Local landing page + session list; create a blank session or open the synthesized demo.
- Editable session title, tempo, time signature, key, and master limiter.
- Debounced autosave to IndexedDB; reload restores the session and its audio.
- Automatic migration of 0.1.x sessions (schema v1 → v2) when opened.

### Transport + tools
- Play/pause, return to start, cycle (loop) playback, metronome, master fader, master peak/RMS meter.
- Time and bars|beats readout (click to toggle).
- **Tools:** Select, Grabber, Trim, Range, Split (`1`–`5`).
- **Edit modes:** Slip, Grid, **Shuffle**, and **Spot**.
  - **Slip** — free positioning.
  - **Grid** — snap to 1 bar, 1/2, 1/4, 1/8, or 1/16 (`G` toggles Slip/Grid).
  - **Shuffle** — clips stay packed end-to-end; moving clips reorders them, trimming ripples following clips, deleting closes the gap, and cross-track drops insert by pointer position.
  - **Spot** — click any clip to open a placement dialog: enter an exact `bar|beat|tick` (e.g. `009|1|000`) or seconds value and place it precisely.
- Zoom in/out, fit to view, follow-playhead toggle.

### MIDI instruments + piano roll
- **Instrument tracks** from the **+ Track** menu: *Studio Keys* (poly keys), *Sub Bass*, *Pulse Lead*, and *Drum Kit* (C2 kick, D2 snare, D#2 clap, F#2 hat, A#2 open hat).
- Built-in Web Audio synth instruments with per-track **level, amp attack, amp release, filter cutoff**, plus the standard track inserts, fader, pan, sends, VCA and routing.
- Adding an instrument track creates a 4-bar MIDI clip at the playhead and opens the **Piano Roll**.
- **Piano Roll** (bottom dock tab or double-click any MIDI clip):
  - Draw notes by clicking the grid; drag notes to move time/pitch; drag the right edge to resize; Alt-click, right-click, or **Erase** to remove; `Delete` removes the selected note.
  - Per-note velocity; grid snapping follows the session Grid value; notes and clips respect clip gain.
  - MIDI clips can be moved, trimmed, split at the playhead, range-cut, duplicated, and comped like audio clips.
- MIDI clips preview their note pattern on the timeline.

![StudioLab piano roll with the Midnight Keys instrument](docs/screenshots/piano-roll-dark.jpg)

### Take comping
- Open **Take Comp** from the bottom dock tab, the Inspector **Comp** button, or the header Layers icon.
- Every playlist on the selected audio track appears as a lane; the active playlist is the **COMP** target.
- **Comp range** tool: drag across any take lane to copy that range into the active comp (non-destructive — takes are never modified). Existing comp material in the selected range is replaced; material outside is preserved.
- **Erase comp** tool: drag across the comp lane to cut a range out of the comp.
- **New Comp** creates an empty comp playlist and makes it the target; **New Take** creates a new take playlist, arms the track, and sets it active so you can record or edit into it.
- Works with audio and MIDI clips (MIDI notes are sliced into the comp piece).

![StudioLab Take Comping panel with comp and take lanes](docs/screenshots/comping-dark.jpg)

### Sends, returns, and insert effects
- **Per-track insert effects:** 3-band EQ (low 140 Hz / mid 1 kHz / high 7 kHz) and compressor (threshold/ratio), bypassable individually.
- **Two aux returns** fed by track sends:
  - **Reverb** — convolution reverb using a generated 2.7 s stereo impulse.
  - **Delay** — feedback delay with damped repeats; delay time and feedback are adjustable live in Inspector → Returns.
- Each track has a **Pre/Post send** to every return in Inspector → Sends. Post follows fader and pan; Pre taps after inserts and the compressor. Send level `−∞…+6 dB` (`−60 dB` = off).
- Mixer includes FX return strips with faders, meters, signal-path labels, and active-send counts.
- Master limiter, channel strips, Bus A / Bus B submix routing as before; all of it feeds the offline WAV bounce.

### VCA groups
- **VCA groups** offset the level of member tracks without carrying audio themselves.
- Create a group in Inspector → VCA groups (**New VCA** assigns the selected track), rename or delete it, and assign tracks from the **VCA group** selector in each Track panel.
- VCA strips live at the left of the Mixer; moving a VCA fader offsets all member tracks' levels while their own faders, inserts, pan, sends, and routing still apply.
- VCA gain is included in playback, meters, and WAV export.

### Editing
- Drag clips across time and between tracks; trim either edge; split at a click or at the playhead.
- Duplicate clips; remove clips or cut a time range across a lane.
- Clip gain (−24…+12 dB), fade in/out (audio), per-note velocity (MIDI).
- Multi-step undo/redo with one undo step per drag gesture.

### Playlists, markers, automation, and mixer
- **Playlists per track:** create, rename, duplicate, switch, and delete alternate playlists; the active playlist plays and exports.
- **Markers:** add at playhead (`Shift + M`), jump, rename, delete.
- **Volume automation:** click an automation lane to add points, drag to shape, Alt-click, double-click, or right-click to remove; followed by playback and WAV export.
- **Mixer:** VCA strips, track channel strips (fader, pan, mute, solo, arm, routing, EQ/CMP toggles, meters), Bus A / Bus B, FX returns, and a sticky Master strip.
- **Inspector:** clip / MIDI clip, track + instrument + sends + playlists, session, returns, and VCA groups.

### Audio I/O
- Import audio with **Import** or drag/drop files onto the studio (audio only creates a new audio track; dropping on a lane uses that time position).
- Record from a microphone: arm an audio track (`R`), press Record (`R` / red button); the take is decoded and added at the record start position. (Instrument tracks are MIDI-only and cannot be armed for audio recording.)
- **Export WAV:** offline stereo 44.1 kHz / 16-bit render using the same routing, clip envelopes, automation, MIDI instruments, sends/returns, EQ/compressor, VCA offsets, buses, pan, and limiter as playback. When sends are active, the bounce includes a 2.6 s tail for reverb/delay decay.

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
| Slip / Grid mode | `G` (Shuffle & Spot via toolbar) |
| Volume automation lane | `A` |
| Tools | `1` Select · `2` Grabber · `3` Trim · `4` Range · `5` Split |
| Split selected clip at playhead | `S` |
| Duplicate selected clip | `⌘/Ctrl + D` |
| Delete | `Delete` / `Backspace` — deletes selected note in Piano Roll, otherwise clip or range |
| Close dialog / clear selection | `Esc` |
| Undo / Redo | `⌘/Ctrl + Z` / `⇧ + ⌘/Ctrl + Z` |
| Zoom in / out | `⌘/Ctrl + +` / `⌘/Ctrl + -` |
| Fit session to view | `F` |
| Follow playhead | `L` |
| Save now | `⌘/Ctrl + S` |
| Shortcuts panel | `?` |

Open a MIDI clip in the Piano Roll by double-clicking it. Shortcuts pause while typing in a field. The in-app **Shortcuts** tab has the full reference.

## Architecture

```text
UI (React + Vite)
  ├─ Dashboard / Studio shell / Timeline / Inspector / Mixer
  ├─ PianoRollPanel / CompPanel / SpotDialog / DockHeader
  └─ store/useStudioStore.ts (Zustand + Immer document, history, UI state)
         │
         ├─ audio/engine.ts     Realtime Web Audio graph + scheduler + meters
         ├─ audio/synth.ts      Built-in keys/bass/lead/drum synth voices
         ├─ audio/returns.ts    Convolution reverb + feedback delay chains
         ├─ audio/render.ts     OfflineAudioContext → WAV mixdown
         ├─ audio/envelope.ts   Clip gain/fade envelope scheduling
         ├─ audio/wav.ts        PCM16 WAV encoder + waveform peaks
         ├─ audio/waveform.ts   Shared canvas waveform renderer
         ├─ audio/demo.ts       Procedural demo session (no third-party audio)
         ├─ lib/                Project model, clip/arrange/MIDI ops, tests
         └─ storage/db.ts       IndexedDB: projects + audio blobs
```

Key design choices:
- The **document** (`Project`, schema v2) is immutable and undoable; transport/UI state is separate.
- Every document mutation flows through one store, with `beginGesture`/`updateLive`/`endGesture` coalescing pointer drags into single undo steps.
- Realtime engine and offline renderer share chain behavior: clip events → track (automation → VCA offset → EQ → compressor → fader → pan) → direct bus out, pre/post send taps → FX returns → master limiter → destination.
- MIDI notes are scheduled through the same track input as audio clips, so automation, VCA offsets, inserts, sends, buses, pan, meters, and export all apply uniformly.
- Structural changes (clip/MIDI/instrument/send/pre-post/routing/cycle changes) rebuild and reschedule the graph from the current transport position; mix-only changes (faders, pans, send levels, return levels, delay time/feedback, VCA gains, mute/solo) apply live without rescheduling.
- Schema migration runs on project load; new fields are defaulted without touching existing audio material or blobs.

### Directory map

```text
src/
├── App.tsx                   Hash routes, project open/close, transport loop
├── main.tsx                  Entry point
├── types.ts                  Project/track/MIDI/return/VCA/UI types
├── styles.css                Theme tokens, shared controls, landing page
├── studio.css                Studio, timeline, sidebar, mixer, v0.2 panels
├── audio/
│   ├── engine.ts             Realtime graph, scheduling, meters, returns/VCA/sends
│   ├── synth.ts              Note-level instrument voices (keys/bass/lead/drums)
│   ├── returns.ts            Reverb impulse + aux effect chains
│   ├── render.ts             Offline WAV bounce (includes MIDI/sends/returns/VCA)
│   ├── envelope.ts           Clip fade/gain envelope (tested)
│   ├── wav.ts                WAV encoder + peak analysis
│   ├── waveform.ts           Shared waveform canvas drawing
│   └── demo.ts               "Neon Afterglow" procedural arrangement + MIDI track
├── components/
│   ├── Dashboard.tsx
│   ├── Studio.tsx            Studio shell, shortcuts, drag/drop, import, dock
│   ├── StudioHeader.tsx      Session controls + Add Track menu + dock toggles
│   ├── TransportBar.tsx      Tools, 4 edit modes, transport, master, zoom
│   ├── DockHeader.tsx        Mixer / Piano Roll / Take Comp shared header
│   ├── MixerPanel.tsx        VCA, track, bus, FX return, master strips
│   ├── PianoRollPanel.tsx    Note editor + instrument controls
│   ├── CompPanel.tsx         Comp target + take lanes + range comping
│   ├── SpotDialog.tsx        Spot-mode exact placement dialog
│   ├── RightSidebar.tsx      Inspector (clip/track/sends/playlists/session/returns/VCAs), markers, shortcuts
│   ├── common.tsx            Editable fields, live sliders, meters, toast
│   └── timeline/
│       ├── TimelineArea.tsx  Scroll geometry, lanes, playhead follow
│       ├── Ruler.tsx         Bars/beats, scrub, cycle region, markers
│       ├── TrackHeader.tsx
│       ├── ClipView.tsx      Waveform/MIDI preview, fades, move/trim, shuffle/spot
│       ├── AutomationLane.tsx
│       └── layout.ts         Shared timeline geometry constants
├── lib/                      project, clipOps, arrange, midi, shortcuts, tests
├── store/useStudioStore.ts   Session actions, history, import, recording, export
└── storage/db.ts             IndexedDB helpers
```

## Demo session

**Neon Afterglow (Demo)** is synthesized at runtime: a 92 BPM, 16-bar, A-minor sketch with six tracks:

- **Drums** (audio, Master, Rhythm VCA), **Sub Bass** (compressor, Rhythm VCA), **Keys** (EQ, Bus A, Synth VCA, Reverb send), **Lead** (Delay + Reverb sends, volume automation), **Midnight Keys** (Studio Keys instrument track, two 4-bar MIDI clips, Synth VCA, Reverb send), and an armed **Vocal** track for recording.
- Markers split it into Intro / Verse / Hook / Outro, and a cycle region covers the Verse.
- Two VCA groups (*Rhythm VCA*, *Synth VCA*), two FX returns (*Reverb*, *Delay*), and two Buses demonstrate the full signal path.
- Drums include an empty “Alt / no drums” playlist to try playlist switching or comping.
- No audio files are shipped; everything is generated from deterministic DSP and WAV-encoded in the browser.

## Known limitations in 0.2.0

- **MIDI notes are stored in seconds relative to their clip**, matching the seconds-based audio clip model. Tempo/meter changes adjust the grid and snap spacing but do not relocate existing clips or notes; there is no tempo map or time-stretch yet.
- **No MIDI recording from a controller or computer keyboard** yet; notes are entered in the Piano Roll. Instrument tracks cannot record audio.
- **Take comping** copies ranges from playlist take lanes into the active comp; automatic loop-record pass splitting into multiple takes is not automatic yet. Use **New Take** (or duplicate a playlist) before recording/editing each take.
- **Shuffle mode** implements basic contiguous ripple semantics (swap/reorder by pointer center, close gaps on trim/delete). It is not a full Pro Tools Shuffle implementation (no start/end/whole-file shuffle distinctions, no shuffle in Spot/Grid hybrids).
- **Spot mode** places clips via the click dialog only; trimming or dropping in Spot mode does not prompt for start/end values.
- **Sends** are limited to the two built-in returns (convolution reverb and feedback delay). There are no user-added returns/plugins, send automation, or sends on returns. Reverb impulse length/wet character is fixed; delay time/feedback are editable.
- **VCA groups** are a single flat level (no nested VCAs, VCA trim automation, or VCA groups on returns/buses).
- **Playback precision:** structural edits while playing rebuild and reschedule from the current position rather than crossfading seamlessly. Recording uses MediaRecorder + decode, not sample-accurate AudioWorklet capture with latency compensation.
- Not yet implemented: MIDI controller input, piano-roll note quantize/transpose commands, loop-record takes, crossfades/batch fades, Shuffle/Spot trims, sends/returns beyond the built-ins, folder tracks, scrubber/pencil/glue tools, stems/MP3 export, project archive export, cloud sync, collaboration, sharing/community, mobile-first layout.
- Audio blobs use IndexedDB; very large sessions will hit memory/quota limits sooner than an OPFS-backed store would.
- Desktop Chromium is the primary tested target; Safari/Firefox need device testing (especially MediaRecorder formats, Web Audio decoding, and AudioWorklet/Convolver behavior).

## Reference hygiene

BandLab and Pro Tools were used only to understand public behavior and workflows. StudioLab does not copy BandLab markup, styles, scripts, images, sounds, loops, fonts, or account data.

- Raw BandLab captures (`reference/*.mhtml`, the saved Studio HTML + assets) contain personal account data in `window.fromAPI`. They are ignored by `.gitignore` and must not be committed.
- Product notes are in [`docs/BUILD_REFERENCE.md`](docs/BUILD_REFERENCE.md) and [`docs/STUDIO_REFERENCE_ANALYSIS.md`](docs/STUDIO_REFERENCE_ANALYSIS.md).
- Demo audio is original and procedurally generated.

## Roadmap

1. MIDI controller input, step/loop MIDI recording, tempo map, quantize/transpose tools.
2. Automatic loop-record take creation and improved comping ergonomics (crossfades, take naming, quick-select ranges).
3. More returns and effects (reverb/delay variants, modulation, saturation), send/return automation, gain-reduction meters and clip indicators.
4. VCA trim/nested groups, folder tracks, advanced Shuffle/Spot behaviors, batch fades.
5. OPFS asset storage + project archive import/export.
6. Accounts, cloud sync, sharing pages, and live collaboration.
