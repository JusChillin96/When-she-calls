import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import {
  SHOTS,
  ShotAct,
  ShotEntry,
  REFERENCE_SHEETS,
  ReferenceSheet,
  filterShotsByAct,
  formatSecondsClock,
  getTotalRuntimeSec,
} from '../data/shotList';

interface ShotTimelineProps {
  selectedShotId: number;
  onSelectShot: (shotId: number) => void;
  onOpenSheet: (sheet: ReferenceSheet) => void;
}

const ACT_TABS: { id: ShotAct; label: string }[] = [
  { id: 'all', label: 'All Shots' },
  { id: 'street', label: 'Street Walk' },
  { id: 'first-call', label: 'First Call' },
  { id: 'descent', label: 'Name Call & Descent' },
];

export function ShotTimeline({
  selectedShotId,
  onSelectShot,
  onOpenSheet,
}: ShotTimelineProps) {
  const [activeAct, setActiveAct] = useState<ShotAct>('all');
  const [inspectorImgError, setInspectorImgError] = useState<Record<number, boolean>>({});

  const visibleShots = filterShotsByAct(SHOTS, activeAct);
  const totalSeconds = getTotalRuntimeSec(SHOTS);
  const activeShot: ShotEntry =
    SHOTS.find((shot) => shot.id === selectedShotId) ?? SHOTS[0];
  const matchingSheet =
    REFERENCE_SHEETS.find((sheet) => sheet.src === activeShot.referenceImage) ??
    REFERENCE_SHEETS[0];
  const previewSrc =
    activeShot.storyboardImage ?? activeShot.wipStoryboardImage ?? activeShot.referenceImage;
  const activeFrameSrc = activeShot.storyboardImage ?? activeShot.wipStoryboardImage;
  const previewSheet: ReferenceSheet = activeFrameSrc
    ? {
        id: `storyboard-${activeShot.code}`,
        title: `Storyboard Frame ${activeShot.code} — ${activeShot.title}`,
        category: activeShot.storyboardImage ? 'Approved Storyboard' : 'In Progress Storyboard',
        resolutionNote: `${activeShot.timecode} · ${activeShot.cameraFraming}`,
        description: activeShot.action,
        src: activeFrameSrc,
      }
    : matchingSheet;

  const handleActChange = (act: ShotAct) => {
    setActiveAct(act);
    const subset = filterShotsByAct(SHOTS, act);
    if (subset.length > 0 && !subset.some((s) => s.id === activeShot.id)) {
      onSelectShot(subset[0].id);
    }
  };

  const stepShot = (delta: -1 | 1) => {
    const idx = visibleShots.findIndex((s) => s.id === activeShot.id);
    if (idx === -1 && visibleShots.length > 0) {
      onSelectShot(visibleShots[0].id);
      return;
    }
    const nextIdx = Math.min(Math.max(0, idx + delta), visibleShots.length - 1);
    if (visibleShots[nextIdx]) {
      onSelectShot(visibleShots[nextIdx].id);
    }
  };

  const activeVisibleIndex = visibleShots.findIndex((s) => s.id === activeShot.id);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        const idx = visibleShots.findIndex((s) => s.id === activeShot.id);
        if (idx > 0 && visibleShots[idx - 1]) {
          onSelectShot(visibleShots[idx - 1].id);
        } else if (idx === -1 && visibleShots.length > 0) {
          onSelectShot(visibleShots[0].id);
        }
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        const idx = visibleShots.findIndex((s) => s.id === activeShot.id);
        if (idx === -1 && visibleShots.length > 0) {
          onSelectShot(visibleShots[0].id);
        } else if (idx >= 0 && idx < visibleShots.length - 1 && visibleShots[idx + 1]) {
          onSelectShot(visibleShots[idx + 1].id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeShot.id, onSelectShot, visibleShots]);

  return (
    <section id="shot-list" className="mx-auto max-w-[1200px] px-6 py-16 border-t border-zinc-800/80">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-[#2dd4bf]">01. Shot Breakdown</p>
          <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-zinc-100">
            2-Minute Sequence &amp; Timeline
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-zinc-400 leading-relaxed">
            Select any segment on the timeline or table row below to inspect camera framing,
            micro-expression shifts, lighting cues, and synchronized Web Audio triggers.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter shots by story act"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-zinc-800 bg-[#0d0f12] p-1 self-start"
        >
          {ACT_TABS.map((tab) => {
            const isSelected = activeAct === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleActChange(tab.id)}
                className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2dd4bf] ${
                  isSelected
                    ? 'bg-[#2dd4bf] text-[#050505]'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Proportional 120s Timeline Strip */}
      <div className="mt-8 rounded-2xl border border-zinc-800/90 bg-[#0b0d10] p-4 sm:p-5">
        <div className="flex items-center justify-between text-xs text-zinc-400 mb-3">
          <span>Timeline Scrubber</span>
          <span className="font-mono tabular-nums">
            0:00 — {formatSecondsClock(totalSeconds)} ({totalSeconds}s total)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
          {SHOTS.map((shot) => {
            const isActive = shot.id === activeShot.id;
            const isInFilter = activeAct === 'all' || shot.act === activeAct;
            return (
              <button
                key={shot.id}
                type="button"
                onClick={() => onSelectShot(shot.id)}
                aria-label={`Inspect Shot ${shot.code}: ${shot.title} (${shot.timecode})`}
                aria-pressed={isActive}
                className={`group flex min-w-0 flex-col justify-between overflow-hidden rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#2dd4bf] ${
                  isActive
                    ? 'border-[#2dd4bf] bg-[#2dd4bf]/12 text-zinc-100'
                    : isInFilter
                      ? 'border-zinc-800 bg-[#12151a] text-zinc-300 hover:border-zinc-700'
                      : 'border-zinc-900 bg-[#08090b] text-zinc-500 opacity-75 hover:opacity-95'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
                  <span className="font-mono tabular-nums text-[11px] font-medium shrink-0">
                    #{shot.code}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-zinc-400 shrink-0">
                    {shot.durationSec}s
                  </span>
                </div>
                <span className="mt-1.5 truncate text-xs font-medium w-full">
                  {shot.title}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Shot Inspector */}
        <div className="mt-5 grid gap-6 border-t border-zinc-800/90 pt-5 lg:grid-cols-[1.35fr_1fr] items-stretch">
          <div className="flex flex-col justify-between gap-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-zinc-400 font-mono tabular-nums">
                  Shot {activeShot.code} ({activeShot.id} of {SHOTS.length}){' '}
                  <span aria-hidden="true">·</span> {activeShot.timecode}{' '}
                  <span aria-hidden="true">·</span> {activeShot.actLabel}
                </div>

                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline font-mono text-[11px] text-zinc-500 mr-1">
                    ← / →
                  </span>
                  <button
                    type="button"
                    onClick={() => stepShot(-1)}
                    disabled={activeVisibleIndex <= 0}
                    aria-label="Previous shot"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-[#12151a] text-zinc-200 hover:border-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepShot(1)}
                    disabled={
                      activeVisibleIndex === -1 ||
                      activeVisibleIndex >= visibleShots.length - 1
                    }
                    aria-label="Next shot"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-[#12151a] text-zinc-200 hover:border-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <h3 className="mt-3 font-display text-2xl font-semibold text-zinc-100">
                {activeShot.title}
              </h3>
              <p className="mt-2 text-sm text-zinc-300 leading-relaxed">{activeShot.action}</p>
            </div>

            <dl className="grid gap-4 sm:grid-cols-2 border-t border-zinc-800/80 pt-4 text-sm">
              <div>
                <dt className="text-xs text-zinc-400">Camera &amp; Movement</dt>
                <dd className="mt-1 font-medium text-zinc-100">{activeShot.cameraFraming}</dd>
                <dd className="mt-0.5 text-xs text-zinc-400">{activeShot.cameraMove}</dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-400">Facial Expression Beat</dt>
                <dd className="mt-1 font-medium text-[#5eead4]">{activeShot.expression}</dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-400">Lighting &amp; Atmosphere</dt>
                <dd className="mt-1 text-xs text-zinc-300 leading-relaxed">
                  {activeShot.lighting}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-400">Web Audio Cue</dt>
                <dd className="mt-1 text-xs text-zinc-300 leading-relaxed">
                  {activeShot.audioCue}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-[#050505] p-3">
            <button
              type="button"
              onClick={() => onOpenSheet(previewSheet)}
              aria-label={`Expand preview: ${previewSheet.title}`}
              className="group relative block w-full overflow-hidden rounded-lg text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
            >
              {inspectorImgError[activeShot.id] ? (
                <div className="flex aspect-video w-full items-center justify-center bg-zinc-900 p-4 text-xs text-zinc-400">
                  {previewSheet.title}
                </div>
              ) : (
                <img
                  src={previewSrc}
                  alt={previewSheet.title}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setInspectorImgError((prev) => ({ ...prev, [activeShot.id]: true }))
                  }
                  className="aspect-video w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
              )}
              <div className="mt-2.5 flex items-center justify-between gap-3 px-1">
                <span className="text-xs font-medium text-zinc-200 truncate">
                  {activeShot.storyboardImage
                    ? 'Approved Storyboard'
                    : activeShot.wipStoryboardImage
                      ? 'In Progress (Current Working Shot)'
                      : `Reference: ${matchingSheet.title}`}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-[#2dd4bf] shrink-0">
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Inspect
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Full Production Table */}
      <div className="mt-8 overflow-x-auto rounded-2xl border border-zinc-800/90 bg-[#0b0d10]">
        <table className="w-full min-w-[880px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-800 text-xs text-zinc-400">
              <th className="px-4 py-3.5 font-medium">Shot</th>
              <th className="px-4 py-3.5 font-medium">Timecode</th>
              <th className="px-4 py-3.5 font-medium">Camera Framing</th>
              <th className="px-4 py-3.5 font-medium">Action &amp; Expression</th>
              <th className="px-4 py-3.5 font-medium">Lighting &amp; Rain</th>
              <th className="px-4 py-3.5 font-medium">Web Audio Cue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/70">
            {visibleShots.map((shot) => {
              const isSelected = shot.id === activeShot.id;
              return (
                <tr
                  key={shot.id}
                  className={`transition-colors ${
                    isSelected ? 'bg-[#2dd4bf]/8' : 'hover:bg-zinc-900/60'
                  }`}
                >
                  <td className="px-4 py-4 align-top">
                    <button
                      type="button"
                      onClick={() => onSelectShot(shot.id)}
                      className="text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
                    >
                      <span className="block font-mono tabular-nums text-xs text-zinc-400">
                        #{shot.code}
                      </span>
                      <span className="mt-0.5 block font-medium text-zinc-100 hover:text-[#5eead4]">
                        {shot.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-zinc-500">
                        {shot.actLabel}
                      </span>
                    </button>
                  </td>
                  <td className="px-4 py-4 align-top font-mono tabular-nums text-xs text-zinc-200 whitespace-nowrap">
                    <div>{shot.timecode}</div>
                    <div className="mt-1 text-zinc-500">{shot.durationSec}s</div>
                  </td>
                  <td className="px-4 py-4 align-top max-w-[200px]">
                    <div className="font-medium text-zinc-200 text-xs">{shot.cameraFraming}</div>
                    <div className="mt-1 text-xs text-zinc-400 leading-relaxed">
                      {shot.cameraMove}
                    </div>
                  </td>
                  <td className="px-4 py-4 align-top max-w-[260px]">
                    <div className="text-xs text-zinc-300 leading-relaxed">{shot.action}</div>
                    <div className="mt-1.5 text-xs text-[#5eead4]">{shot.expression}</div>
                  </td>
                  <td className="px-4 py-4 align-top max-w-[240px] text-xs text-zinc-400 leading-relaxed">
                    {shot.lighting}
                  </td>
                  <td className="px-4 py-4 align-top max-w-[240px] text-xs text-zinc-300 leading-relaxed">
                    {shot.audioCue}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
