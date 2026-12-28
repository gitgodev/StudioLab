export interface ShortcutItem {
  keys: string[];
  label: string;
}

export interface ShortcutGroup {
  title: string;
  items: ShortcutItem[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Transport',
    items: [
      { keys: ['Space'], label: 'Play / pause' },
      { keys: ['Home'], label: 'Return to start' },
      { keys: ['R'], label: 'Start / stop recording' },
      { keys: ['C'], label: 'Toggle cycle (loop) playback' },
      { keys: ['M'], label: 'Toggle metronome' },
    ],
  },
  {
    title: 'Tools',
    items: [
      { keys: ['1'], label: 'Select tool' },
      { keys: ['2'], label: 'Grabber tool' },
      { keys: ['3'], label: 'Trim tool' },
      { keys: ['4'], label: 'Range tool' },
      { keys: ['5'], label: 'Split tool' },
      { keys: ['G'], label: 'Toggle Slip / Grid (Shuffle & Spot: toolbar)' },
      { keys: ['Double-click'], label: 'MIDI clip: open in Piano Roll' },
    ],
  },
  {
    title: 'Edit',
    items: [
      { keys: ['S'], label: 'Split clip at playhead' },
      { keys: ['⌘/Ctrl', 'D'], label: 'Duplicate selected clip' },
      { keys: ['Delete'], label: 'Delete note (Piano Roll) / clip or range' },
      { keys: ['Esc'], label: 'Close Spot dialog / clear selection' },
      { keys: ['⌘/Ctrl', 'Z'], label: 'Undo' },
      { keys: ['⇧', '⌘/Ctrl', 'Z'], label: 'Redo' },
    ],
  },
  {
    title: 'Markers & automation',
    items: [
      { keys: ['⇧', 'M'], label: 'Add marker at playhead' },
      { keys: ['A'], label: 'Show / hide volume automation' },
      { keys: ['Alt', 'Click point'], label: 'Remove automation point' },
    ],
  },
  {
    title: 'View',
    items: [
      { keys: ['⌘/Ctrl', '+'], label: 'Zoom in' },
      { keys: ['⌘/Ctrl', '-'], label: 'Zoom out' },
      { keys: ['F'], label: 'Fit session to view' },
      { keys: ['L'], label: 'Toggle playhead follow' },
      { keys: ['?'], label: 'Open shortcuts panel' },
    ],
  },
  {
    title: 'Project',
    items: [
      { keys: ['⌘/Ctrl', 'S'], label: 'Save session' },
      { keys: ['Shift', 'Click track'], label: 'Select track for inspector' },
    ],
  },
];
