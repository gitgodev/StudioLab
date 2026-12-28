import { useEffect, useState } from 'react';
import { audioEngine } from './audio/engine';
import { Dashboard } from './components/Dashboard';
import { Studio } from './components/Studio';
import { navigate } from './lib/nav';
import { useStudioStore } from './store/useStudioStore';

type Route = { view: 'dashboard' } | { view: 'studio'; id: string };

function parseRoute(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts[0] === 'studio' && parts[1]) {
    try {
      return { view: 'studio', id: decodeURIComponent(parts[1]) };
    } catch {
      return { view: 'dashboard' };
    }
  }
  return { view: 'dashboard' };
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));

  useEffect(() => {
    void useStudioStore.getState().initLibrary();
  }, []);

  useEffect(() => {
    const onHashChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Sync route → open/close the session in the store.
  useEffect(() => {
    let cancelled = false;
    const sync = async () => {
      let state = useStudioStore.getState();
      if (route.view === 'studio') {
        // A direct link (or a first-load studio URL) may arrive before the
        // library — and its seeded demo session — has finished initialising.
        if (!state.libraryLoaded) {
          await state.initLibrary();
          if (cancelled) return;
          state = useStudioStore.getState();
        }
        if (state.project?.id === route.id) return;
        const ok = await state.openProject(route.id);
        if (!ok && !cancelled) navigate('#/');
      } else if (state.project) {
        await state.closeProject();
      }
    };
    void sync();
    return () => {
      cancelled = true;
    };
  }, [route]);

  // Single transport loop drives the playhead UI and handles end-of-session stop.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const state = useStudioStore.getState();
      if (state.isPlaying && state.project) {
        const position = audioEngine.getPosition();
        const cycle = state.project.cycle;
        const cycling = cycle.enabled && cycle.end - cycle.start > 0.05;
        if (!cycling && !state.isRecording) {
          const end = audioEngine.end;
          if (position >= end) {
            audioEngine.pause();
            useStudioStore.setState({
              isPlaying: false,
              isRecording: false,
              playhead: end,
            });
            raf = requestAnimationFrame(tick);
            return;
          }
        }
        useStudioStore.setState({ playhead: position });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (route.view === 'studio') return <Studio />;
  return <Dashboard />;
}
