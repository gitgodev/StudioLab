import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  AudioLines,
  Clock,
  Download,
  FolderOpen,
  Layers,
  MapPin,
  Moon,
  Music2,
  Play,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import { navigate } from '../lib/nav';
import { useStudioStore } from '../store/useStudioStore';
import { Logo } from './common';

function relativeTime(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

const HERO_WAVE = Array.from({ length: 96 }, (_, i) => {
  const a = Math.abs(Math.sin(i * 0.47) * Math.cos(i * 0.13));
  const b = Math.abs(Math.sin(i * 1.31 + 0.8));
  return 0.18 + a * 0.6 + b * 0.22;
});

const HERO_TRACKS = [
  {
    name: 'Drums',
    color: '#f6b44c',
    clips: [
      { left: 0, width: 24 },
      { left: 25, width: 24 },
      { left: 50, width: 24 },
      { left: 75, width: 24 },
    ],
  },
  {
    name: 'Sub Bass',
    color: '#ff7a6b',
    clips: [
      { left: 0, width: 24 },
      { left: 25, width: 24 },
      { left: 50, width: 24 },
      { left: 75, width: 24 },
    ],
  },
  {
    name: 'Keys · Bus A',
    color: '#b08cff',
    clips: [
      { left: 25, width: 24 },
      { left: 50, width: 24 },
      { left: 75, width: 24 },
    ],
  },
  {
    name: 'Lead · Automation',
    color: '#5fb7ff',
    clips: [
      { left: 50, width: 24 },
      { left: 75, width: 24 },
    ],
  },
  {
    name: 'Vocal · Armed',
    color: '#5fd6b4',
    clips: [],
  },
];

const FEATURES = [
  {
    icon: AudioLines,
    title: 'From zero to sound, fast',
    body: 'Import or drag in audio, record a take, and build an arrangement without menus getting in the way. Every edit is non-destructive and undoable.',
  },
  {
    icon: Layers,
    title: 'Pro Tools depth, no manual',
    body: 'Slip and Grid modes, Select / Grabber / Trim / Range / Split tools, playlists per track, clip gain and fades, markers, and a real inspector.',
  },
  {
    icon: SlidersHorizontal,
    title: 'A mixer with a signal path',
    body: 'Per-track EQ and compression, Bus A / Bus B routing, master limiter, peak + RMS meters, and volume automation that follows your fader moves.',
  },
  {
    icon: Download,
    title: 'Bounce it and own it',
    body: 'Export a stereo WAV mixdown rendered through the same graph you hear, including fades, automation, effects, buses, pan, and limiter.',
  },
];

export function Dashboard() {
  const library = useStudioStore((state) => state.library);
  const libraryLoaded = useStudioStore((state) => state.libraryLoaded);
  const opening = useStudioStore((state) => state.opening);
  const initLibrary = useStudioStore((state) => state.initLibrary);
  const ensureDemoSession = useStudioStore((state) => state.ensureDemoSession);
  const createNewProject = useStudioStore((state) => state.createNewProject);
  const openProject = useStudioStore((state) => state.openProject);
  const deleteProject = useStudioStore((state) => state.deleteProject);
  const theme = useStudioStore((state) => state.theme);
  const setTheme = useStudioStore((state) => state.setTheme);
  const [busy, setBusy] = useState<'demo' | 'new' | 'open' | null>(null);

  useEffect(() => {
    void initLibrary();
  }, [initLibrary]);

  const launch = async (id: string) => {
    setBusy('open');
    const ok = await openProject(id);
    setBusy(null);
    if (ok) navigate(`#/studio/${encodeURIComponent(id)}`);
  };

  const handleDemo = async () => {
    setBusy('demo');
    const id = await ensureDemoSession();
    if (id) {
      const ok = await openProject(id);
      if (ok) navigate(`#/studio/${encodeURIComponent(id)}`);
    }
    setBusy(null);
  };

  const handleNew = async () => {
    setBusy('new');
    const id = await createNewProject();
    if (id) {
      const ok = await openProject(id);
      if (ok) navigate(`#/studio/${encodeURIComponent(id)}`);
    }
    setBusy(null);
  };

  const handleDelete = async (id: string, title: string) => {
    const confirmed = window.confirm(
      `Delete “${title}” from this browser? This cannot be undone.`,
    );
    if (confirmed) await deleteProject(id);
  };

  const busyAny = busy !== null || opening;

  return (
    <div className="landing">
      <header className="landing-nav">
        <a className="brand brand-link" href="#top" aria-label="StudioLab home">
          <Logo size={30} />
          <span className="brand-name">StudioLab</span>
          <span className="brand-beta">BETA</span>
        </a>
        <nav className="landing-links" aria-label="Primary">
          <a href="#features">Features</a>
          <a href="#sessions">Sessions</a>
          <span className="nav-tag">Local-first · Free core</span>
        </nav>
        <div className="landing-nav-actions">
          <button
            type="button"
            className="icon-button"
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label="Toggle color theme"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleDemo()}
            disabled={busyAny}
          >
            <Play size={15} fill="currentColor" />
            {busy === 'demo' ? 'Opening…' : 'Open studio'}
          </button>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-copy">
            <span className="eyebrow">
              <Sparkles size={13} />
              The free browser studio with real DAW depth
            </span>
            <h1>
              Start a song in seconds.
              <br />
              <span className="hero-grad">Finish it like a studio.</span>
            </h1>
            <p className="hero-lede">
              StudioLab brings BandLab&apos;s instant, browser-first workflow together
              with the precision that Pro Tools users expect: playlists, routing,
              automation, clip gain, markers, and a keyboard-driven edit workflow. No
              install. No paywall on your music.
            </p>
            <div className="hero-actions">
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => void handleDemo()}
                disabled={busyAny}
              >
                <Play size={17} fill="currentColor" />
                {busy === 'demo' ? 'Loading demo…' : 'Open the demo session'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-lg"
                onClick={() => void handleNew()}
                disabled={busyAny}
              >
                <Plus size={18} />
                {busy === 'new' ? 'Creating…' : 'New session'}
              </button>
            </div>
            <div className="hero-facts">
              <span>
                <ShieldCheck size={14} /> Sessions stay in this browser
              </span>
              <span>
                <Download size={14} /> Stereo WAV bounce
              </span>
              <span>
                <Activity size={14} /> Works offline after load
              </span>
            </div>
          </div>

          <div className="hero-visual" aria-hidden="true">
            <div className="hero-window">
              <div className="hw-bar">
                <div className="hw-dots">
                  <i />
                  <i />
                  <i />
                </div>
                <div className="hw-title">Neon Afterglow — Demo</div>
                <div className="hw-pills">
                  <span>GRID · 1/4</span>
                  <span className="hw-pill-accent">A minor</span>
                </div>
              </div>
              <div className="hw-toolbar">
                <div className="hw-tool-group">
                  <span className="hw-tool active">Select</span>
                  <span className="hw-tool">Grab</span>
                  <span className="hw-tool">Trim</span>
                  <span className="hw-tool">Range</span>
                </div>
                <div className="hw-transport">
                  <span className="hw-btn">
                    <Play size={11} fill="currentColor" />
                  </span>
                  <span className="hw-btn hw-rec" />
                  <span className="hw-time">0:10.4</span>
                </div>
                <span className="hw-tool">92 BPM</span>
              </div>
              <div className="hw-ruler">
                {Array.from({ length: 9 }, (_, i) => (
                  <span key={i}>{i * 2 + 1}</span>
                ))}
              </div>
              <div className="hw-tracks">
                {HERO_TRACKS.map((track) => (
                  <div className="hw-track" key={track.name}>
                    <div className="hw-track-name">
                      <i style={{ background: track.color }} />
                      {track.name}
                    </div>
                    <div className="hw-lane">
                      {track.clips.map((clip, index) => (
                        <div
                          className="hw-clip"
                          key={index}
                          style={{
                            left: `${clip.left}%`,
                            width: `${clip.width}%`,
                            background: `${track.color}33`,
                            borderColor: `${track.color}99`,
                          }}
                        >
                          <span
                            className="hw-clip-wave"
                            style={{
                              backgroundImage: `repeating-linear-gradient(90deg, ${track.color}cc 0 1px, transparent 1px 3px)`,
                            }}
                          />
                        </div>
                      ))}
                      {track.clips.length === 0 ? (
                        <div className="hw-empty-lane">armed · waiting for take</div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
              <div className="hw-bounce">
                <div className="hw-bounce-head">
                  <span>MASTER</span>
                  <span>-1.5 dB</span>
                </div>
                <div className="hw-wave">
                  {HERO_WAVE.map((value, index) => (
                    <i
                      key={index}
                      style={{
                        height: `${Math.round(value * 100)}%`,
                        opacity: index > 68 ? 1 : 0.55,
                      }}
                    />
                  ))}
                </div>
              </div>
              <div className="hw-playhead" />
            </div>
            <div className="hero-chip hero-chip-a">
              <Layers size={14} />
              <div>
                <strong>Playlists</strong>
                <span>Main · Alt / no drums</span>
              </div>
            </div>
            <div className="hero-chip hero-chip-b">
              <MapPin size={14} />
              <div>
                <strong>Markers</strong>
                <span>Intro · Verse · Hook · Outro</span>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="feature-section">
          <div className="section-heading">
            <span className="section-kicker">Built for the whole song</span>
            <h2>BandLab flow. Pro Tools bones.</h2>
            <p>
              A focused first release that already goes deeper than a loop arranger —
              and leaves room for MIDI, cloud sync, and collaboration next.
            </p>
          </div>
          <div className="feature-grid">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article className="feature-card" key={feature.title}>
                  <div className="feature-icon">
                    <Icon size={20} />
                  </div>
                  <h3>{feature.title}</h3>
                  <p>{feature.body}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section id="sessions" className="sessions-section">
          <div className="section-heading section-heading-row">
            <div>
              <span className="section-kicker">Local sessions</span>
              <h2>Pick up where you left off</h2>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void handleNew()}
              disabled={busyAny}
            >
              <Plus size={16} />
              New session
            </button>
          </div>

          {!libraryLoaded ? (
            <div className="session-empty">Reading local sessions…</div>
          ) : library.length === 0 ? (
            <div className="session-empty">
              <Music2 size={22} />
              <div>
                <strong>No sessions yet</strong>
                <span>Start a blank session or open the synthesized demo.</span>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleDemo()}
                disabled={busyAny}
              >
                Open demo
              </button>
            </div>
          ) : (
            <div className="session-grid">
              {library.map((session) => (
                <article
                  className={`session-card ${session.isDemo ? 'session-card-demo' : ''}`}
                  key={session.id}
                >
                  <button
                    type="button"
                    className="session-open"
                    onClick={() => void launch(session.id)}
                    disabled={busyAny}
                    aria-label={`Open ${session.title}`}
                  >
                    <div className="session-top">
                      <div className="session-icon">
                        {session.isDemo ? <Sparkles size={18} /> : <Music2 size={18} />}
                      </div>
                      <div className="session-badges">
                        {session.isDemo ? <span className="badge badge-accent">Demo</span> : null}
                        <span className="badge">{session.trackCount} tracks</span>
                        <span className="badge">{session.clipCount} clips</span>
                      </div>
                    </div>
                    <h3>{session.title}</h3>
                    <div className="session-meta">
                      <Clock size={13} />
                      Edited {relativeTime(session.updatedAt)}
                    </div>
                    <div className="session-footer">
                      <span>
                        {busy === 'open' ? 'Opening…' : 'Open session'}
                      </span>
                      <ArrowRight size={16} />
                    </div>
                  </button>
                  <button
                    type="button"
                    className="session-delete"
                    title="Delete session"
                    aria-label={`Delete ${session.title}`}
                    onClick={() => void handleDelete(session.id, session.title)}
                  >
                    <Trash2 size={15} />
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="roadmap-strip">
          <div className="roadmap-copy">
            <span className="section-kicker">Free where it matters</span>
            <h2>Your music is never held hostage.</h2>
            <p>
              Editing, local saving, and WAV export stay free. StudioLab is local-first
              today; optional cloud sync and collaboration come later without paywalling
              your own sessions.
            </p>
          </div>
          <div className="roadmap-list">
            <div className="roadmap-item done">
              <span className="roadmap-dot" />
              <div>
                <strong>In this build</strong>
                <span>Audio engine, timeline tools, playlists, mixer, buses, automation, WAV bounce</span>
              </div>
            </div>
            <div className="roadmap-item">
              <FolderOpen size={16} />
              <div>
                <strong>Next</strong>
                <span>MIDI instruments, piano roll, sends &amp; returns, take comping, project archive</span>
              </div>
            </div>
            <div className="roadmap-item">
              <Layers size={16} />
              <div>
                <strong>Later</strong>
                <span>Accounts, cloud sync, shared sessions, live collaboration and community</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="brand">
          <Logo size={22} />
          <span className="brand-name">StudioLab</span>
        </div>
        <p>
          An original, local-first studio. Not affiliated with BandLab or Avid. Demo audio
          is synthesized in the browser.
        </p>
      </footer>
    </div>
  );
}
