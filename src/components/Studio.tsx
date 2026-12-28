import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Upload } from 'lucide-react';
import { STUDIO_IMPORT_INPUT_ID } from '../lib/constants';
import { snapTime } from '../lib/project';
import { useStudioStore } from '../store/useStudioStore';
import { Logo, ToastView } from './common';
import { CompPanel } from './CompPanel';
import { MixerPanel } from './MixerPanel';
import { PianoRollPanel } from './PianoRollPanel';
import { RightSidebar } from './RightSidebar';
import { SpotDialog } from './SpotDialog';
import { StudioHeader } from './StudioHeader';
import { TimelineArea } from './timeline/TimelineArea';
import { TransportBar } from './TransportBar';

const AUDIO_EXTENSIONS =
  /\.(wav|wave|mp3|m4a|aac|flac|ogg|oga|aif|aiff|webm|opus)$/i;

function isAudioFile(file: File): boolean {
  return file.type.startsWith('audio/') || AUDIO_EXTENSIONS.test(file.name);
}

export function Studio() {
  const project = useStudioStore((state) => state.project);
  const rightOpen = useStudioStore((state) => state.rightOpen);
  const bottomPanel = useStudioStore((state) => state.bottomPanel);
  const opening = useStudioStore((state) => state.opening);
  const importAudioFiles = useStudioStore((state) => state.importAudioFiles);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragActive, setDragActive] = useState(false);

  // Global, focus-aware keyboard workflow.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const state = useStudioStore.getState();
      if (!state.project) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      const input = target as HTMLInputElement | null;
      const nonTypingInputs = new Set([
        'range',
        'checkbox',
        'radio',
        'button',
        'submit',
        'file',
      ]);
      const typing =
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable === true ||
        (tag === 'INPUT' &&
          !nonTypingInputs.has((input?.type ?? 'text').toLowerCase()));
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key;
      const lower = key.toLowerCase();

      if (mod && lower === 's') {
        event.preventDefault();
        void state.saveNow();
        return;
      }
      if (typing) return;

      const onButton =
        tag === 'BUTTON' || tag === 'A' || Boolean(target?.closest('[role="button"]'));
      if (onButton && (key === ' ' || key === 'Enter')) {
        // Let the focused control activate natively.
        return;
      }

      if (mod && lower === 'z') {
        event.preventDefault();
        if (event.shiftKey) state.redo();
        else state.undo();
        return;
      }
      if (mod && lower === 'y') {
        event.preventDefault();
        state.redo();
        return;
      }
      if (mod && lower === 'd') {
        event.preventDefault();
        state.duplicateSelectedClip();
        return;
      }
      if (mod && (key === '+' || key === '=')) {
        event.preventDefault();
        state.zoomBy(1.25);
        return;
      }
      if (mod && (key === '-' || key === '_')) {
        event.preventDefault();
        state.zoomBy(0.8);
        return;
      }
      if (mod) return;

      if (key === ' ') {
        event.preventDefault();
        if (!event.repeat) void state.togglePlay();
        return;
      }
      if (key === 'Home' || key === 'Enter') {
        event.preventDefault();
        if (!event.repeat) void state.returnToStart();
        return;
      }
      if (key === 'Escape') {
        event.preventDefault();
        if (state.spotDialog) {
          state.closeSpotDialog();
        } else if (state.bottomPanel === 'pianoRoll' && state.selectedNoteId) {
          state.selectNote(null);
        } else {
          state.clearSelection();
        }
        return;
      }
      if (event.altKey) return;

      switch (lower) {
        case 'r':
          event.preventDefault();
          if (event.repeat) return;
          if (state.isRecording) void state.stopRecording();
          else void state.startRecording();
          break;
        case 'c':
          if (!event.repeat) state.toggleCycle();
          break;
        case 'm':
          if (!event.repeat) {
            if (event.shiftKey) state.addMarkerAtPlayhead();
            else state.toggleMetronome();
          }
          break;
        case 'g':
          if (!event.repeat) {
            state.setEditMode(state.editMode === 'grid' ? 'slip' : 'grid');
          }
          break;
        case 'a':
          if (!event.repeat) state.toggleAutomationOpen();
          break;
        case 's':
          event.preventDefault();
          if (!event.repeat) state.splitSelectedAtPlayhead();
          break;
        case 'delete':
        case 'backspace':
          event.preventDefault();
          if (state.bottomPanel === 'pianoRoll' && state.selectedNoteId) {
            state.deleteSelectedNote();
          } else {
            state.deleteSelection();
          }
          break;
        case '?':
          state.openRightTab('shortcuts');
          break;
        case 'f':
          if (!event.repeat) state.fitProjectToView();
          break;
        case 'l':
          if (!event.repeat) state.toggleFollowPlayhead();
          break;
        case '1':
          state.setTool('select');
          break;
        case '2':
          state.setTool('grab');
          break;
        case '3':
          state.setTool('trim');
          break;
        case '4':
          state.setTool('range');
          break;
        case '5':
          state.setTool('split');
          break;
        case '+':
        case '=':
          event.preventDefault();
          state.zoomBy(1.25);
          break;
        case '-':
        case '_':
          event.preventDefault();
          state.zoomBy(0.8);
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openImportPicker = () => {
    fileInputRef.current?.click();
  };

  const handleFileInput = (files: FileList | null) => {
    const list = Array.from(files ?? []).filter(isAudioFile);
    if (list.length > 0) void importAudioFiles(list);
    else if (files && files.length > 0) {
      useStudioStore
        .getState()
        .showToast('Choose an audio file (WAV, MP3, M4A, FLAC, OGG…).', 'info');
    }
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    dragDepth.current += 1;
    setDragActive(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragActive(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragActive(false);
    const files = Array.from(event.dataTransfer.files);
    const audioFiles = files.filter(isAudioFile);
    const state = useStudioStore.getState();
    if (audioFiles.length === 0) {
      state.showToast('Drop audio files (WAV, MP3, M4A, FLAC, OGG…).', 'info');
      return;
    }
    let atTime: number | undefined;
    if (state.project) {
      const under = document.elementFromPoint(
        event.clientX,
        event.clientY,
      ) as HTMLElement | null;
      const lane = under?.closest('[data-lane-track]') as HTMLElement | null;
      if (lane) {
        const rect = lane.getBoundingClientRect();
        const raw = Math.max(0, (event.clientX - rect.left) / state.pxPerSec);
        atTime =
          state.editMode === 'grid'
            ? snapTime(state.project, raw, state.editMode, state.snapDivision)
            : raw;
      }
    }
    void state.importAudioFiles(audioFiles, atTime);
  };

  if (!project) {
    return (
      <div className="studio-loading">
        <Logo size={40} />
        <div className="spinner" aria-hidden="true" />
        <span>{opening ? 'Opening session…' : 'Loading studio…'}</span>
      </div>
    );
  }

  return (
    <div
      className="studio"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <StudioHeader onImportClick={openImportPicker} />
      <TransportBar />

      <div className="studio-body">
        <TimelineArea />
        {rightOpen ? <RightSidebar /> : null}
      </div>

      {bottomPanel === 'mixer' ? <MixerPanel /> : null}
      {bottomPanel === 'pianoRoll' ? <PianoRollPanel /> : null}
      {bottomPanel === 'comp' ? <CompPanel /> : null}

      <SpotDialog />

      <input
        id={STUDIO_IMPORT_INPUT_ID}
        ref={fileInputRef}
        type="file"
        accept="audio/*,.wav,.mp3,.m4a,.flac,.ogg,.aif,.aiff"
        multiple
        className="visually-hidden"
        onChange={(event) => {
          handleFileInput(event.currentTarget.files);
          event.currentTarget.value = '';
        }}
      />

      {dragActive ? (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-card">
            <Upload size={26} />
            <strong>Drop audio to add tracks</strong>
            <span>Drop on a lane to place clips at that spot, or anywhere to use the playhead.</span>
          </div>
        </div>
      ) : null}

      <ToastView />
    </div>
  );
}
