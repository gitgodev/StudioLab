import type { ReactNode } from 'react';
import {
  Activity,
  Download,
  Keyboard,
  MapPin,
  Moon,
  PanelRight,
  Plus,
  Redo2,
  Save,
  SlidersHorizontal,
  Sun,
  Undo2,
  Upload,
} from 'lucide-react';
import { navigate } from '../lib/nav';
import { useStudioStore } from '../store/useStudioStore';
import { EditableText, Logo } from './common';

function HeaderIconButton({
  title,
  active = false,
  onClick,
  disabled = false,
  children,
}: {
  title: string;
  active?: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`icon-button ${active ? 'is-active' : ''}`}
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function StudioHeader({ onImportClick }: { onImportClick: () => void }) {
  const project = useStudioStore((state) => state.project);
  const saveStatus = useStudioStore((state) => state.saveStatus);
  const pastLength = useStudioStore((state) => state.past.length);
  const futureLength = useStudioStore((state) => state.future.length);
  const undo = useStudioStore((state) => state.undo);
  const redo = useStudioStore((state) => state.redo);
  const addTrack = useStudioStore((state) => state.addTrack);
  const saveNow = useStudioStore((state) => state.saveNow);
  const exportWav = useStudioStore((state) => state.exportWav);
  const isExporting = useStudioStore((state) => state.isExporting);
  const closeProject = useStudioStore((state) => state.closeProject);
  const updateTitle = useStudioStore((state) => state.updateTitle);
  const automationOpen = useStudioStore((state) => state.automationOpen);
  const toggleAutomationOpen = useStudioStore((state) => state.toggleAutomationOpen);
  const showMixer = useStudioStore((state) => state.showMixer);
  const toggleMixer = useStudioStore((state) => state.toggleMixer);
  const rightOpen = useStudioStore((state) => state.rightOpen);
  const rightTab = useStudioStore((state) => state.rightTab);
  const openRightTab = useStudioStore((state) => state.openRightTab);
  const theme = useStudioStore((state) => state.theme);
  const setTheme = useStudioStore((state) => state.setTheme);

  if (!project) return null;

  const statusText: Record<typeof saveStatus, string> = {
    saved: 'Saved',
    saving: 'Saving…',
    dirty: 'Unsaved',
    error: 'Save failed',
  };

  const goHome = async () => {
    await closeProject();
    navigate('#/');
  };

  return (
    <header className="studio-header">
      <button
        type="button"
        className="brand studio-brand"
        onClick={() => void goHome()}
        title="Back to sessions (saves first)"
      >
        <Logo size={26} />
        <span className="brand-name">StudioLab</span>
        <span className="brand-beta">STUDIO</span>
      </button>

      <div className="studio-project">
        <EditableText
          value={project.title}
          onCommit={updateTitle}
          className="project-title"
          ariaLabel="Session title"
          maxLength={80}
          selectOnFocus
        />
        <span className={`save-badge save-${saveStatus}`} title="Local autosave status">
          <i />
          {statusText[saveStatus]}
          {project.isDemo ? <em>Demo</em> : null}
        </span>
      </div>

      <div className="studio-header-actions">
        <div className="header-button-group">
          <HeaderIconButton title="Undo (⌘/Ctrl + Z)" onClick={undo} disabled={pastLength === 0}>
            <Undo2 size={17} />
          </HeaderIconButton>
          <HeaderIconButton
            title="Redo (⇧ + ⌘/Ctrl + Z)"
            onClick={redo}
            disabled={futureLength === 0}
          >
            <Redo2 size={17} />
          </HeaderIconButton>
        </div>

        <span className="header-divider" />

        <button type="button" className="btn btn-secondary btn-compact" onClick={addTrack}>
          <Plus size={15} />
          <span className="btn-label">Track</span>
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-compact"
          onClick={onImportClick}
          title="Import audio files"
        >
          <Upload size={15} />
          <span className="btn-label">Import</span>
        </button>

        <span className="header-divider" />

        <div className="header-button-group">
          <HeaderIconButton
            title="Volume automation lane (A)"
            active={automationOpen}
            onClick={toggleAutomationOpen}
          >
            <Activity size={17} />
          </HeaderIconButton>
          <HeaderIconButton title="Mixer" active={showMixer} onClick={toggleMixer}>
            <SlidersHorizontal size={17} />
          </HeaderIconButton>
          <HeaderIconButton
            title="Markers"
            active={rightOpen && rightTab === 'markers'}
            onClick={() => openRightTab('markers')}
          >
            <MapPin size={17} />
          </HeaderIconButton>
          <HeaderIconButton
            title="Inspector"
            active={rightOpen && rightTab === 'inspector'}
            onClick={() => openRightTab('inspector')}
          >
            <PanelRight size={17} />
          </HeaderIconButton>
          <HeaderIconButton
            title="Keyboard shortcuts (?)"
            active={rightOpen && rightTab === 'shortcuts'}
            onClick={() => openRightTab('shortcuts')}
          >
            <Keyboard size={17} />
          </HeaderIconButton>
        </div>

        <span className="header-divider" />

        <HeaderIconButton
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </HeaderIconButton>

        <button
          type="button"
          className="btn btn-secondary btn-compact"
          onClick={() => void saveNow()}
          title="Save session (⌘/Ctrl + S)"
        >
          <Save size={15} />
          <span className="btn-label">Save</span>
        </button>
        <button
          type="button"
          className="btn btn-primary btn-compact export-button"
          onClick={() => void exportWav()}
          disabled={isExporting}
          title="Render a stereo WAV mixdown"
        >
          <Download size={15} />
          <span>{isExporting ? 'Rendering…' : 'Export WAV'}</span>
        </button>
      </div>
    </header>
  );
}
