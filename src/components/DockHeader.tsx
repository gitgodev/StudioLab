import type { ReactNode } from 'react';
import { Layers, Music2, SlidersHorizontal, X } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import type { BottomPanel } from '../types';

const TABS: Array<{ id: BottomPanel; label: string; icon: ReactNode }> = [
  { id: 'mixer', label: 'Mixer', icon: <SlidersHorizontal size={13} /> },
  { id: 'pianoRoll', label: 'Piano Roll', icon: <Music2 size={13} /> },
  { id: 'comp', label: 'Take Comp', icon: <Layers size={13} /> },
];

/** Shared header for the bottom dock (Mixer / Piano Roll / Take Comp). */
export function DockHeader({ info }: { info?: ReactNode }) {
  const bottomPanel = useStudioStore((state) => state.bottomPanel);
  const openBottomPanel = useStudioStore((state) => state.openBottomPanel);
  const closeBottomPanel = useStudioStore((state) => state.closeBottomPanel);

  return (
    <div className="mixer-topline dock-topline">
      <div className="dock-tabs" role="tablist" aria-label="Bottom panels">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={bottomPanel === tab.id}
            className={`dock-tab ${bottomPanel === tab.id ? 'active' : ''}`}
            onClick={() => openBottomPanel(tab.id)}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>
      <div className="dock-info">{info}</div>
      <button
        type="button"
        className="icon-button icon-button-sm"
        title="Hide bottom panel"
        aria-label="Hide bottom panel"
        onClick={closeBottomPanel}
      >
        <X size={15} />
      </button>
    </div>
  );
}
