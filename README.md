# StudioLab

**A free, local-first browser studio with BandLab-style flow and Pro Tools-inspired depth.**

StudioLab is an original browser DAW: start a song in seconds, then go deeper with MIDI instruments and a piano roll, playlists and take comping, Slip / Grid / Shuffle / Spot edit modes, bus routing, aux sends and returns, VCA groups, volume automation, clip gain and fades, markers, insert effects, and a keyboard-driven workflow. No install, no account, no paywall on your music.

> Status: **0.3.0 working prototype**. Audio and sessions are stored locally in your browser. Not affiliated with BandLab or Avid.
>
> **Live demo (GitHub Pages):** <https://gitgodev.github.io/StudioLab/>

![StudioLab studio with the Neon Afterglow demo session](docs/screenshots/studio-dark.jpg)

## Run it

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. On first launch StudioLab generates an original demo session, **Neon Afterglow (Demo)**, entirely in the browser.

```bash
npm run build      # type-check + production build (relative base, Pages-ready)
npm run preview    # preview the production build
npm test           # 64 unit tests
```

### Deploying the demo (GitHub Pages)

- The static build is published to the **`gh-pages` branch**. In GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch → `gh-pages` / (root)** (one-time setup).
- Re-deploy after changes with `./scripts/deploy-pages.sh` (runs `npm run build`, copies `dist/` to `gh-pages`, adds `.nojekyll`, commits, and pushes).
- Optional CI alternative: this environment's GitHub token could not push workflow files or change Pages settings, so `.github/workflows/deploy.yml` is not committed. A ready-to-use workflow is saved at [`docs/github-pages-workflow.yml`](docs/github-pages-workflow.yml) — copy it to `.github/workflows/deploy.yml` from a machine/token with `workflow` scope, then set Pages source to **GitHub Actions**.
- The production build uses a relative Vite base (`./`), and routing is hash-based, so it works from `https://<user>.github.io/StudioLab/` (or any subpath) with no server rewrite rules.
- Everything runs client-side; there is no backend, account, or API key required.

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
- **Quantize & transpose:** `Q` (or the **Quantize** button) snaps the selected note — or all notes in the clip when none is selected — to the current Grid value. Transpose with the toolbar `−12 / −1 / +1 / +12` buttons, `↑`/`↓` (±1 semitone), or `Shift + ↑/↓` (±12). Undoable.

![StudioLab piano roll with the Midnight Keys instrument](docs/screenshots/piano-roll-dark.jpg)

### Musical Typing + MIDI controller recording
- **Musical Typing** (`⌘/Ctrl + K` or the keyboard button in the transport bar): play the selected/armed instrument from the computer keyboard using the physical `A W S E D F T G Y H U J K O L P ; '` keys (two chromatic octaves). `Z`/`X` shift the octave; the current octave is shown beside the toggle.
- **Web MIDI input**: the radio icon in the transport bar requests MIDI access (Chrome/Edge) and listens to all connected MIDI inputs. The first MIDI note-on/off messages play the armed or selected instrument track; devices are hot-plugged via `MIDIInputMap` state changes.
- Both sources audition through the real track chain (instrument, inserts, fader, pan, sends, VCA, meters, master limiter).
- **Recording**: arm an instrument track (`R`) or select it and press Record (`R`/red button). Notes captured while the transport runs are written into an existing MIDI clip under the playhead, or a new `MIDI Take N` clip at the bar containing the playhead and placed on the active playlist. Notes are written as they are released; held notes are finalized when recording stops. With **Cycle** on, every loop pass becomes its own `Take N` playlist automatically (see Take comping).

### Take comping
- Open **Take Comp** from the bottom dock tab, the Inspector **Comp** button, or the header Layers icon.
- Every playlist on the selected audio track appears as a lane; the active playlist is the **COMP** target.
- **Comp range** tool: drag across any take lane to copy that range into the active comp (non-destructive — takes are never modified). Existing comp material in the selected range is replaced; material outside is preserved.
- **Erase comp** tool: drag across the comp lane to cut a range out of the comp.
- **New Comp** creates an empty comp playlist and makes it the target; **New Take** creates a new take playlist, arms the track, and sets it active so you can record or edit into it.
- **Automatic loop-record take splitting:** with Cycle on, Record on an audio track splits the continuous loop recording into one WAV take per pass (`Take N` playlists, partial first/last passes preserved), leaves the active comp untouched, and opens the Take Comp panel for comping. MIDI loop recording does the same per pass: notes played during each loop pass are collected and flushed into separate `Take N` MIDI playlists when recording stops. (If a MIDI pass has no notes it does not create an empty take.)
- Works with audio and MIDI clips (MIDI notes are sliced into the comp piece).

![StudioLab Take Comping panel with comp and take lanes](docs/screenshots/comping-dark.jpg)

### Tempo map
- Inspector → Session → **Tempo map**: **Add at playhead** inserts a tempo change (snapped to the current grid, using the tempo already in effect), editable in BPM (`30–300`), jumpable, and removable. The starting tempo remains the main **Tempo** field.
- Changes appear as `♩ BPM` flags on the ruler and reshape bar/beat lines across the ruler, track lanes, Take Comp lanes, and Piano Roll.
- Grid snapping, metronome clicks/accents, quantize, and new MIDI loop-take clips follow the tempo map through integrated seconds ↔ beats conversion.
- Existing audio/MIDI clips and notes remain **anchored to timeline seconds** (they do not relocate or time-stretch when the tempo map changes) — this is a working tempo map for timing/grid/metronome/quantize, not yet a tick-based elastic timeline.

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
| Musical Typing on/off | `⌘/Ctrl + K` |
| Musical Typing notes | `A W S E D F T G Y H U J K O L P ; '` · `Z`/`X` shift octave |
| Tools | `1` Select · `2` Grabber · `3` Trim · `4` Range · `5` Split |
| Split selected clip at playhead | `S` |
| Duplicate selected clip | `⌘/Ctrl + D` |
| Quantize note(s) (Piano Roll) | `Q` — selected note, or all notes in the clip if none selected |
| Transpose selected note(s) | `↑` / `↓` ±1 semitone · `Shift + ↑/↓` ±12 semitones |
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
- The **document** (`Project`, schema v3) is immutable and undoable; transport/UI state is separate.
- Every document mutation flows through one store, with `beginGesture`/`updateLive`/`endGesture` coalescing pointer drags into single undo steps.
- Realtime engine and offline renderer share chain behavior: clip events → track (automation → VCA offset → EQ → compressor → fader → pan) → direct bus out, pre/post send taps → FX returns → master limiter → destination.
- MIDI notes are scheduled through the same track input as audio clips, so automation, VCA offsets, inserts, sends, buses, pan, meters, and export all apply uniformly. Held live notes (Musical Typing / MIDI controller) use `startLiveInstrumentNote` with release envelopes.
- Structural changes (clip/MIDI/instrument/send/pre-post/routing/cycle/tempo-map changes) rebuild and reschedule the graph from the current transport position; mix-only changes (faders, pans, send levels, return levels, delay time/feedback, VCA gains, mute/solo) apply live without rescheduling.
- Tempo math lives in `lib/tempo.ts`: piecewise tempo segments integrate seconds ↔ quarter-note beats, drive grid lines, snapping, metronome beat events, and loop-pass timing. Bar/beat lines are rendered from those computed positions instead of uniform CSS gradients.
- Loop recording splits at the **pass level** using `lib/loopRecord.ts`: audio buffers are sliced per pass into WAV take assets; MIDI passes are tracked from `AudioEngine.getCyclePass()` (exact pass index + position) and flushed into take playlists on stop.
- Schema migration runs on project load; new fields (`tempoEvents`, etc.) are defaulted without touching existing audio material or blobs.

### Directory map

```text
src/
├── App.tsx                   Hash routes, project open/close, transport loop
├── main.tsx                  Entry point
├── types.ts                  Project/track/MIDI/return/VCA/UI types
├── styles.css                Theme tokens, shared controls, landing page
├── studio.css                Studio, timeline, sidebar, mixer, v0.2/v0.3 panels, mobile breakpoints
├── audio/
│   ├── engine.ts             Realtime graph, scheduling, meters, returns/VCA/sends, live notes, loop-pass info
│   ├── synth.ts              Note-level + held live instrument voices (keys/bass/lead/drums)
│   ├── returns.ts            Reverb impulse + aux effect chains
│   ├── render.ts             Offline WAV bounce (includes MIDI/sends/returns/VCA)
│   ├── envelope.ts           Clip fade/gain envelope (tested)
│   ├── wav.ts                WAV encoder + peak analysis
│   ├── waveform.ts           Shared waveform canvas drawing
│   └── demo.ts               "Neon Afterglow" procedural arrangement + MIDI track
├── components/
│   ├── Dashboard.tsx
│   ├── Studio.tsx            Studio shell, shortcuts, Musical Typing, Web MIDI wiring, drag/drop, dock
│   ├── StudioHeader.tsx      Session controls + Add Track menu + dock toggles
│   ├── TransportBar.tsx      Tools, 4 edit modes, transport, Musical Typing / MIDI In, master, zoom
│   ├── DockHeader.tsx        Mixer / Piano Roll / Take Comp shared header
│   ├── MixerPanel.tsx        VCA, track, bus, FX return, master strips
│   ├── PianoRollPanel.tsx    Note editor, tempo-aware grid, quantize/transpose, instrument controls
│   ├── CompPanel.tsx         Comp target + take lanes + range comping + tempo-aware grid
│   ├── SpotDialog.tsx        Spot-mode exact placement dialog
│   ├── RightSidebar.tsx      Inspector (clip/track/instrument/sends/playlists/tempo map/session/returns/VCAs), markers, shortcuts
│   ├── common.tsx            Editable fields, live sliders, meters, toast
│   └── timeline/
│       ├── TimelineArea.tsx  Scroll geometry, tempo-aware grid lines, lanes, playhead follow
│       ├── Ruler.tsx         Bars/beats, tempo flags, scrub, cycle region, markers
│       ├── TrackHeader.tsx
│       ├── ClipView.tsx      Waveform/MIDI preview, fades, move/trim, shuffle/spot
│       ├── AutomationLane.tsx
│       └── layout.ts         Shared timeline geometry constants
├── lib/
│   ├── project.ts            Model defaults, schema v3 migration, musical time helpers
│   ├── tempo.ts              Tempo-segment integration, grid lines, snapping, beat events
│   ├── midiInput.ts          Web MIDI manager + Musical Typing layout
│   ├── loopRecord.ts         Loop-pass planning + audio buffer slicing
│   ├── midi.ts               Pitch helpers, Spot parsing/formatting
│   ├── arrange.ts            Shuffle repack/move, comp range copying
│   ├── clipOps.ts            Audio + MIDI split/range/duplicate operations
│   ├── shortcuts.ts
│   └── *.test.ts
├── store/useStudioStore.ts   Session actions, history, MIDI/audio recording, take splitting, export
└── storage/db.ts             IndexedDB helpers
```

## Demo session

**Neon Afterglow (Demo)** is synthesized at runtime: a 92 BPM, 16-bar, A-minor sketch with six tracks:

- **Drums** (audio, Master, Rhythm VCA), **Sub Bass** (compressor, Rhythm VCA), **Keys** (EQ, Bus A, Synth VCA, Reverb send), **Lead** (Delay + Reverb sends, volume automation), **Midnight Keys** (Studio Keys instrument track, two 4-bar MIDI clips, Synth VCA, Reverb send), and an armed **Vocal** track for recording.
- Markers split it into Intro / Verse / Hook / Outro, and a cycle region covers the Verse.
- Two VCA groups (*Rhythm VCA*, *Synth VCA*), two FX returns (*Reverb*, *Delay*), and two Buses demonstrate the full signal path.
- Drums include an empty “Alt / no drums” playlist to try playlist switching or comping.
- No audio files are shipped; everything is generated from deterministic DSP and WAV-encoded in the browser.

## Mobile status

**Short answer: the landing/dashboard adapt to small screens, but the DAW workspace is not yet genuinely mobile-friendly.** It is a desktop-first interface that can load on a phone, and the studio has breakpoint fallbacks for narrow desktop windows — not a touch-first mobile layout.

What currently happens on a phone (e.g. ~390 × 844):

- The **landing page and session list** reflow: cards stack, the hero visual hides its floating chips, and the feature grid becomes one column.
- **Studio header** compacts: labels are hidden, the project title shrinks, some icon buttons remain, and the Export label collapses to icon-only at ≤700 px.
- **Transport bar** wraps: the tools/mode row scrolls horizontally, the transport group drops to its own line, the hint row hides at ≤1080 px, and zoom controls hide at ≤980 px.
- **Right sidebar** becomes an overlay (≤1080 px) rather than taking permanent width.
- **Mixer** strips scroll horizontally; **Piano Roll / Take Comp** remain fixed-height bottom panels with internally scrolling grids and 88 px / 176 px fixed label columns.
- **Timeline** keeps the 252 px sticky track header and a 12 px/s minimum zoom; on a 390 px-wide screen the visible lane area is roughly 138 px, clips are tiny, and many controls are below comfortable touch-target size.
- Clip/note/lane dragging uses Pointer Events and works with mouse/pen, but there is **no pinch-to-zoom, touch-specific gesture handling, `touch-action` strategy for clip dragging, or compact mobile tool layout**; touch browsers may scroll the timeline instead of dragging a clip. Rotated vertical faders and small piano keys/notes are usable but cramped.
- Web MIDI and MediaRecorder behavior varies on mobile browsers; Safari/iOS still needs device testing even for the desktop-style layout.

**Practical recommendation:** use a tablet or desktop in landscape for the studio today. A dedicated mobile mode is a separate design pass: mobile tool palette + context inspector, pinch/pan timeline, larger hit targets, collapsible 80 px track headers, simplified bottom sheet for Piano Roll/Comp, and touch-friendly clip handles.

## Known limitations in 0.3.0

- **Tempo map is seconds-anchored:** tempo changes reshape bar/beat lines, snapping, metronome, quantize, and new MIDI loop takes after their position, but existing clips and MIDI notes remain at their timeline seconds — they do not relocate or time-stretch. MIDI notes are still stored in seconds relative to their clip, not in musical ticks with a tempo map. No elastic audio/time-stretch or tempo-map curve drawing yet.
- **MIDI input:** Web MIDI requires a Chromium-based browser and user permission; only note on/off is handled (no sustain pedal, pitch bend, aftertouch, clock, or program change). Musical Typing uses physical US-layout key codes and a fixed two-octave range; there is no computer-keyboard MIDI recording of chords beyond keyboard rollover limits.
- **MIDI recording:** non-loop recording writes notes into an existing clip under the playhead or creates `MIDI Take N` on the active playlist; loop recording collects notes per pass and creates the take playlists only when recording stops (takes are not shown live during the passes). There is no step recording, quantize-on-input, overdub/replace mode, or input monitoring latency compensation yet.
- **Automatic loop-record splitting (audio):** take boundaries come from the decoded MediaRecorder buffer duration and pass plan, not sample-accurate timestamps; the first pass includes any MediaRecorder start latency, and browsers that produce compressed chunks (WebM/Opus, MP4) are fully decoded before slicing into WAV take assets. A real loop pass left unrecorded for >0.1 s still creates a silent take clip.
- **Take comping** copies ranges manually; there are no automatic comp proposals, crossfades between comp pieces, or take-lane solo/mute controls.
- **Shuffle mode** implements basic contiguous ripple semantics; it is not a full Pro Tools Shuffle implementation. **Spot mode** placement works through the click dialog only (not trims/drops).
- **Sends** are limited to the two built-in returns (convolution reverb, feedback delay); no user-added returns/plugins, send automation, or sends on returns. Reverb impulse length/character is fixed.
- **VCA groups** are a single flat offset; no nested VCAs, VCA trim automation, or VCA on returns/buses.
- **Playback precision:** structural edits while playing rebuild and reschedule from the current position rather than crossfading seamlessly. Live notes are stopped on structural graph rebuilds and transport pause. Recording uses MediaRecorder + decode, not sample-accurate AudioWorklet capture with latency compensation.
- Not yet implemented: crossfades/batch fades, Shuffle/Spot trims, folder tracks, scrubber/pencil/glue tools, stems/MP3 export, project archive export, OPFS blob storage, cloud sync, collaboration, sharing/community, and a touch-first mobile layout.
- Audio blobs use IndexedDB; very large sessions hit memory/quota limits sooner than with OPFS.
- Desktop Chromium is the primary tested target; Safari/Firefox need device testing (especially Web MIDI, MediaRecorder formats, Web Audio decoding, and Convolver behavior).

## Reference hygiene

BandLab and Pro Tools were used only to understand public behavior and workflows. StudioLab does not copy BandLab markup, styles, scripts, images, sounds, loops, fonts, or account data.

- Raw BandLab captures (`reference/*.mhtml`, the saved Studio HTML + assets) contain personal account data in `window.fromAPI`. They are ignored by `.gitignore` and must not be committed.
- Product notes are in [`docs/BUILD_REFERENCE.md`](docs/BUILD_REFERENCE.md) and [`docs/STUDIO_REFERENCE_ANALYSIS.md`](docs/STUDIO_REFERENCE_ANALYSIS.md).
- Demo audio is original and procedurally generated.

## Roadmap

1. **Mobile/tablet mode:** touch-first transport and tool palette, pinch/pan timeline, collapsible track headers, bottom-sheet Piano Roll/Comp, larger clip/note handles, and a mobile compatibility pass (Safari/iOS audio/Web MIDI).
2. **Tick-based timing:** musical-time clips/notes, tempo and meter maps that relocate material, time-stretch / elastic audio, and tempo-map curve editing.
3. **Recording depth:** sample-accurate AudioWorklet capture with latency compensation, live take lanes during loop recording, MIDI overdub/replace, sustain pedal/pitch bend, step input, quantize-on-input.
4. **Comping ergonomics:** crossfades, quick-select ranges, take solo/mute, comp proposals, batch fades.
5. **More returns/effects**, send automation, gain-reduction meters, clip indicators, VCA trim/nested groups, folder tracks, advanced Shuffle/Spot behaviors.
6. **Sharing and scale:** OPFS asset storage, project archive import/export, account sync, sharing pages, live collaboration.
