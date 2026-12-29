# Studio Reference Analysis: BandLab Studio → StudioLab

**Status:** Working notes for implementation  
**Captured:** 2026-12-27  
**Sources:** user-supplied saved HTML page and MHTML archive of a BandLab Studio session, plus the public landing page captured earlier.

> This document records **behavior and structure only**. No BandLab markup, styles, scripts, sounds, or account data are copied into StudioLab. Raw reference files contain personal account data and must stay out of version control.

## 1. What was captured

| Item | Observation |
|---|---|
| Saved page | BandLab Studio session titled “High & Tipsy - Studio” |
| App version | `10.3.24` |
| Build hash | `c8f12b90b4db9dd9c1a6d262d60e420432c2da6d` |
| Reference URL | `/studio?id=…&triggered_from=revision_page` |
| HTML | Fully rendered studio DOM with Angular-style bindings, sticky header/toolbar, tracks, regions, side tabs, modals, and global player |
| MHTML archive | 19 MIME parts: ~720 KB rendered HTML, ~3 MB CSS bundle, font CSS, images, analytics/reCAPTCHA scripts |
| Missing from capture | The BandLab application JavaScript bundle was not archived; only third-party analytics/reCAPTCHA scripts and CSS are present. The audio engine and state logic cannot be studied from these files, and would not be reused anyway. |

### Sanitization warning

The captured HTML and MHTML include the signed-in user's `window.fromAPI` payload, including email, birthday, linked social accounts, IDs, and counters. Do not copy those files into `docs/`, `src/`, tests, or public repositories. Keep only structural findings like those below.

## 2. BandLab Studio: observed UX and component map

### 2.1 Page shell

- Full-viewport **mix editor** (`mix-editor`) with a fixed header, a transport/action toolbar, a scrollable track workspace, and collapsible side tabs.
- **Header:** project name (editable input), collaboration/save status (“Last Saved 2d ago”), **Save**, **Publish**, notifications, and invite.
- **Toolbar left:** undo/redo, musical typing toggle, metronome + metronome settings, BPM, time signature (`4 / 4`), key (`A♭ maj`), and time display.
- **Toolbar center:** play/pause, return/stop, record, cycle (loop), and a time-mode toggle (time ↔ beats).
- **Toolbar right:** mastering toggle, master volume slider with meters and dB readout, invite, notifications, and a “Spatial” control.
- **Track action bar:** **Add Track**, **Arm Automation Recording**, **Show/Hide Automation**, **Toggle Region Stretch Mode**.
- **Footer:** context-sensitive segmented controls for the selected track/item — e.g. AutoPitch, Effects, Editor; Lyrics/Notes; Sounds browser; **Shortcuts**.

### 2.2 Track and region model

- Six **color-coded tracks** in the captured session, each with:
  - index (`01`, `02`, …), editable name, instrument/audio icon;
  - **M** (mute) and **S** (solo) buttons with `aria-pressed`;
  - collapse control, more-actions menu, effects badge, status icons;
  - volume and pan sliders with dB readouts;
  - selected state and a **take-lane header wrapper**.
- Each track lane holds **regions** (audio or MIDI clips) with:
  - a title, waveform canvas, start offset, width;
  - **fade-in / fade-out handles**;
  - **left trim**, **right trim**, **loop**, and **stretch** handles;
  - loop repetition containers (first loop + extra loops);
  - a context menu and double-click to open an editor;
  - drag between positions and tracks, with selection handles.
- Ruler shows bar numbers, a playhead, cycle/loop region with draggable left/right handles, and grid graduations.
- Ruler controls include **Snap to Grid (G)**, **Zoom Out**, **Zoom In**.

### 2.3 Side tabs and panels

Observed side tabs (shown one at a time):

1. **Lyrics/Notes** — per-project notes.
2. **Loops library** — search, browse, packs, samples, palette, “find similar” discovery.
3. **Beats** — loop/beat browser companion.
4. **Version History** — autosaved revision cards with timestamps and authors.
5. **Collaborators** — presence/people panel.
6. **MIDI Mappings** — controller mapping.
7. **Mastering** — reference matching, tonal profile presets, intensity, EQ (low/mid/high), apply action.

### 2.4 Audio input and global context

- A dedicated **audio input panel** with input gain and a header showing the track/instrument target.
- Global site top bar (Feed, Discover, Services, Library, Create, Get Membership, search, notifications, chat).
- Persistent **global player** outside the studio view, with queue/next/previous, repeat, shuffle, like, share, and playlist actions.
- Floating chat/conversation widget persists across views.
- Saved keyboard shortcuts are grouped into Edit, Tools, View, Transport, Settings, Project, and Special.

### 2.5 Shortcut observations (BandLab)

| Category | Examples |
|---|---|
| Edit | Slice Region `S`, Delete `Backspace/Delete`, Copy `⌘C`, Paste `⌘V`, Cut `⌘X`, Select All `⌘A`, Undo `⌘Z`, Redo `⇧⌘Z`, Duplicate region/note `⌥Drag` |
| Tools | Automation `A`, Cycle `C`, Musical Typing `⌘K`, Mute `⇧M`, Solo `⇧S`, Add Track `⇧T`, Duplicate Track `⇧D`, Delete Track `⇧Delete`, Collapse all `⌥Click` |
| View | Sounds browser `L`, Zoom Out `⌘-`, Zoom In `⌘+`, Shortcuts `⌘/` |
| Transport | Play/Stop `Space`, Pause/resume/restart `⇧Space`, Record `R`, Return to start `Enter` |
| Settings | Metronome `M`, Snap `G`, Arm Automation Recording `⇧A` |
| Project | Save `⌘S` |

## 3. Where StudioLab should go deeper: Pro Tools-grade capabilities

BandLab is optimized for fast, accessible creation. Pro Tools is optimized for **precision editing, routing, comping, automation, and keyboard-driven workflows**. StudioLab combines the former's approachability with the latter's depth.

### 3.1 Capability matrix

| Capability | BandLab Studio (observed) | Pro Tools standard | StudioLab target | Phase |
|---|---|---|---|---|
| Edit modes | Snap toggle (grid on/off) | Slip, Grid, Shuffle, Spot | **Slip + Grid** in first build; add Shuffle/Spot later | v0.1 / later |
| Editing tools | Slice, trim, fades, looping, stretch, drag, context menus | Smart Tool, Grabber, Trim, Selector, Range, Scrubber, Pencil, Loop Trim | **Select, Grabber, Trim, Range, Split** in first build; Scrubber/Pencil/Glue later | v0.1 / later |
| Playlists / takes | Take-lane header hooks; loop regions | Multiple playlists per track, loop recording, comping | **Multiple playlists per track** (new, rename, duplicate, switch, delete) | v0.1 |
| Clip gain and fades | Visible fades and handles | Clip Gain, batch fades, crossfades | **Clip gain + fade in/out controls**; batch fades/crossfades later | v0.1 / later |
| Markers / memory locations | Cycle region visible; no marker UI in captured shell | Markers with comments, recall, selection ranges | **Timeline markers** (add at playhead, jump, rename, delete) | v0.1 |
| Routing and buses | Tracks feed master; mastering bus | Inserts, sends, buses, aux inputs, VCA, folders | **Track output to Bus A / Bus B or Master**, two submix buses with gain | v0.1 |
| Mixer | Track volume/pan, master volume, meters | Channel strips, inserts, sends, groups, automation modes | **Channel strips per track + buses + master** with fader, pan, M/S/R, output, meters | v0.1 |
| Automation | Toggle/show/arm automation, automation recording shortcut | Volume/pan/send/mute automation; Read/Touch/Latch/Write/Trim | **Volume automation lane** (add, drag, delete points; played back and exported) | v0.1 / later |
| Metering | Master meters, dB readout | Peak/RMS, gain reduction, calibrated scales | **Per-channel peak + RMS meters**, clip indication, master limiter | v0.1 / later |
| Effects | Preset effects, AutoPitch, mastering | Insert chains, AudioSuite, offline commit | **Per-track 3-band EQ + compressor**, master limiter; presets/library later | v0.1 / later |
| MIDI / instruments | MIDI editor, musical typing, MIDI mappings | Instrument/MIDI tracks, tempo/meter map, quantize, score | MIDI tracks reserved in data model; implement in v0.2 | v0.2 |
| Tempo / meter / key | BPM, time signature, key displayed | Tempo/meter maps, key signature changes | **Editable BPM, time signature, key**; single tempo for now | v0.1 / later |
| Export / bounce | Publish; core export UI not in capture | Bounce to disk, stems, offline, MP3 | **Stereo WAV bounce** using the same graph; stems and lossy later | v0.1 / later |
| Undo / session recovery | Autosave/revision history (cloud) | Undo history, autosave, session backups | **Multi-step undo/redo**, IndexedDB + OPFS autosave, local recovery | v0.1 |
| Collaboration | Version history, collaborators, chat, global player | Cloud collaboration, track transfer | Async exchange first; cloud sync and live editing in Phase 3 | later |
| Nudge / keyboard workflow | Extensive shortcuts | Extensive, transport/clip-based | Keyboard-first transport, tools, edit commands, shortcuts reference | v0.1 |

### 3.2 Pro Tools concepts intentionally deferred

These are high-value but should not delay a reliable first studio:

- Shuffle and Spot edit modes, TC/E, Beat Detective, Elastic Audio.
- Playlist comping with take lanes and matching alternatives.
- Touch/Latch/Write/Trim automation modes, preview/punch automation.
- VCA masters, track groups, folder tracks, hardware insert delay compensation.
- Scrubber, Pencil, Glue, loop-trim tools, tab-to-transient.
- Offline AudioSuite-style processing, track commit/freeze, track bounce.
- Stem/MP3/AAF/OMF interchange and session import.

Add these in order of user demand once the core editing loop is trustworthy.

## 4. First build: concrete acceptance criteria

The first implementation is a **local-first browser studio prototype** with:

1. **Studio shell** — top bar, transport/tool toolbar, timeline, track headers, right inspector/markers/shortcuts sidebar, collapsible mixer, toasts, responsive dark/light themes.
2. **Demo session** — an original procedurally generated arrangement (no BandLab audio) that opens immediately and demonstrates clips, playlists, automation, markers, cycle playback, buses, and mixing.
3. **Audio** — import files (picker or drag/drop), record from microphone, play/pause/seek/cycle, metronome, master limiter, per-track EQ/compressor, per-channel meters.
4. **Editing** — select, move within/between tracks, trim, split, range-delete, duplicate, clip gain/fade, snap to grid in Grid mode, free movement in Slip mode.
5. **Pro Tools depth** — track playlists, markers, volume automation, bus routing, mixer, keyboard shortcuts, undo/redo.
6. **Persistence** — project JSON in IndexedDB, audio blobs in IndexedDB (OPFS upgrade later), debounced autosave, manual Save.
7. **Export** — offline stereo WAV mixdown matching the audible mix (including gain, pan, mute/solo, clip gain/fades, automation, effects, buses, limiter).

### Non-goals for this first build

- Accounts, cloud sync, sharing/community, chat, real-time collaboration.
- MIDI/instruments/piano roll.
- Shuffle/Spot modes, comping, sends/returns, VCA groups.
- Mobile-first layout.

## 5. UX direction for StudioLab

- **Keep BandLab's immediate path to sound:** open session → press Space → hear music.
- **Expose Pro Tools precision without its intimidation:** tooltips everywhere, shortcut hints, clear active states, one obvious inspector, and no hidden modal workflows for common edits.
- **Use a single timeline geometry:** pixels-per-second zoom, bar/beat grid from BPM and meter, clip handles at the edges, automation lane directly under the selected track.
- **Surface session depth in the shell:** Edit mode and snap controls beside transport; Playlists, routing, and automation always reachable from the inspector and track header.
- **Keep destructive actions undoable:** all document edits flow through a single history-aware store.

## 6. Reference hygiene checklist

- [x] Extract structural findings into this document without copying markup or styles.
- [x] Identify what the MHTML archive does and does not include.
- [ ] Keep raw captures out of git (`reference/raw/`, or ignored files).
- [ ] Never use account data from `window.fromAPI` in fixtures, screenshots, or demos.
- [ ] Use only original or clearly licensed audio in the demo session.

## 7. Implementation update — 0.2.0

Implemented from the Pro Tools depth matrix:

- **MIDI / instruments:** Studio Keys, Sub Bass, Pulse Lead, and Drum Kit instrument tracks; draw/move/resize/erase piano roll; velocity and instrument controls.
- **Playlists / takes:** Take Comp panel with comp target + take lanes; range comping copies take material into the active comp non-destructively; erase tool removes comp ranges; New Comp / New Take actions.
- **Edit modes:** Shuffle (ripple/repack/reorder/close-gap semantics) and Spot (exact `bar|beat|tick` or seconds placement dialog) added alongside Slip and Grid.
- **Routing:** two aux returns — convolution Reverb and feedback Delay — with Pre/Post sends on every track, FX return strips in the Mixer, and live delay time/feedback control.
- **Mix automation / gain:** flat VCA groups with group faders in the Mixer that offset member tracks without carrying audio; gain included in playback and export.
- **Model:** schema v2 with automatic migration of 0.1.x sessions; MIDI clips can be split, trimmed, range-cut, duplicated, and comped.

Still deferred from the matrix: Shuffle/Spot trim variants, true loop-record take auto-splitting, comp crossfades, MIDI controller input, tempo map, quantization/transposition commands, user-added returns/plugins, send automation, VCA trim/nested groups, folder tracks, scrubber/pencil/glue tools, advanced metering, project archive import/export, cloud sync, and collaboration.

## 8. Implementation update — 0.3.0

- **MIDI input + recording:** Musical Typing (`⌘/Ctrl + K`, two octaves, Z/X octave shift), Web MIDI note on/off input, held live synth voices with release envelopes, armed/selected instrument recording, and loop-pass MIDI take playlists.
- **Tempo map:** tempo changes at grid-snapped playhead positions with editable BPM, tempo flags on the ruler, piecewise seconds ↔ beats integration, tempo-aware bar/beat grid lines across Ruler/track lanes/Take Comp/Piano Roll, snapping, metronome beat/accent scheduling, quantize, and new loop takes. Existing clips/notes remain anchored to timeline seconds.
- **Quantize/transpose:** Q/toolbar/Inspector quantize of selected note or all notes in clip; transpose via toolbar buttons and ↑/↓ / Shift+↑/↓.
- **Automatic loop-record take splitting:** audio loop recordings are sliced per pass into WAV take assets and `Take N` playlists; MIDI loop recordings are grouped per pass using exact engine cycle-pass info and flushed into take playlists on stop; Take Comp opens automatically; active comp stays untouched.
- **GitHub Pages:** relative production base, hash routing, GitHub Actions test+build+deploy workflow, live demo at `https://gitgodev.github.io/StudioLab/`.
- **Schema v3:** `tempoEvents` added with automatic migration from 0.1/0.2 sessions.

Still deferred: touch-first mobile/tablet studio layout (landing/dashboard are responsive; the DAW workspace is desktop-first), tick-based/elastic timeline with tempo-map relocation, sample-accurate audio capture/latency compensation, live loop-take lanes while recording, comping crossfades, and the remaining depth items listed in `BUILD_REFERENCE.md`.
