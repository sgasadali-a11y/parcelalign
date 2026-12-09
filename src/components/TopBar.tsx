import { FolderSync } from 'lucide-react';
import type { ActiveWorkspaceView } from '../types/plot';

interface TopBarProps {
  activeView: ActiveWorkspaceView;
  cropCount: number;
  driveConnected?: boolean;
  driveFoundCount?: number;
  driveConflictCount?: number;
  onSelectView: (view: ActiveWorkspaceView) => void;
  onOpenDownloads: () => void;
  onOpenDataRoom: () => void;
}

export function TopBar({
  activeView,
  cropCount,
  driveConnected = false,
  driveFoundCount = 0,
  driveConflictCount = 0,
  onSelectView,
  onOpenDownloads,
  onOpenDataRoom,
}: TopBarProps) {
  const navLinkClass = (view: ActiveWorkspaceView) => {
    const active = activeView === view;
    return active
      ? 'text-[#1d5b8a] border-[#1d5b8a]'
      : 'text-slate-600 border-transparent hover:text-slate-900';
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-30 flex items-center justify-between gap-2 sm:gap-6 px-3 sm:px-6 h-14 border-b border-slate-900/10 bg-[rgba(248,250,252,0.97)] transition-colors">
      {/* Zone 1: Single-element brand wordmark */}
      <button
        type="button"
        onClick={() => onSelectView('3d-survey')}
        className="font-display text-base sm:text-lg font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer text-[#17202a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5b8a]"
      >
        ParcelAlign
      </button>

      {/* Zone 2: Clean single-line text navigation links */}
      <nav
        aria-label="Primary workspace navigation"
        className="flex items-center gap-2 sm:gap-4 lg:gap-5 text-xs sm:text-sm font-medium min-w-0"
      >
        <button
          type="button"
          onClick={() => onSelectView('3d-survey')}
          className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5b8a] ${navLinkClass('3d-survey')}`}
        >
          <span className="md:hidden">3D</span>
          <span className="hidden md:inline">3D Survey</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectView('2d-editor')}
          className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5b8a] ${navLinkClass('2d-editor')}`}
        >
          <span className="md:hidden">Outline</span>
          <span className="hidden md:inline">Outline Editor</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectView('downloads')}
          className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5b8a] ${navLinkClass('downloads')}`}
        >
          <span className="md:hidden">Crops</span>
          <span className="hidden md:inline">Crops ({cropCount})</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectView('build-plan')}
          className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5b8a] ${navLinkClass('build-plan')}`}
        >
          <span className="md:hidden">Build</span>
          <span className="hidden md:inline">Build Plan</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectView('massing-engine')}
          className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5b8a] ${navLinkClass('massing-engine')}`}
        >
          <span className="lg:hidden">Massing</span>
          <span className="hidden lg:inline">Compliant Massing Engine</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectView('unit-mix')}
          className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5b8a] ${navLinkClass('unit-mix')}`}
        >
          <span>Unit Mix</span>
        </button>
      </nav>

      {/* Zone 3: Drive Data Room + Primary Export Action */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenDataRoom}
          className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5b8a] ${
            driveConnected
              ? 'bg-white text-[#1d5b8a] border-[#1d5b8a]/35 hover:bg-[#1d5b8a]/5'
              : 'bg-white text-[#17202a] border-slate-900/15 hover:border-slate-900/30'
          }`}
        >
          <FolderSync className="w-3.5 h-3.5 shrink-0 text-[#1d5b8a]" aria-hidden="true" />
          <span className="hidden sm:inline">Drive Data Room</span>
          <span className="sm:hidden">Drive</span>
          {driveConnected && (
            <span
              className={`font-mono text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full ${
                driveConflictCount > 0
                  ? 'bg-rose-50 text-rose-800 border border-rose-200'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              }`}
            >
              {driveFoundCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenDownloads}
          className="px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-white bg-[#1d5b8a] hover:bg-[#16476d] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5b8a]"
        >
          <span className="sm:hidden">Export</span>
          <span className="hidden sm:inline">Download Plot</span>
        </button>
      </div>
    </header>
  );
}
