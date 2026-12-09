import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Download,
  FileCheck2,
  FolderSync,
  Search,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import type { PlotMetrics, PlotSourceData } from '../types/plot';
import type { DriveBlockerResolution } from '../utils/dataRoomParser';
import {
  buildSkillSetChecklistMarkdown,
  evaluateSitePlanReadiness,
  getMandatoryProfessionalsSkillSet,
  PROJECT_PHASES,
  type MassingAssumptions,
  type PreliminaryEnvelopeEstimate,
  type ProjectPhaseId,
} from '../utils/buildReadiness';

interface BuildReadinessOverlayProps {
  plot: PlotSourceData;
  metrics: PlotMetrics;
  massingAssumptions: MassingAssumptions;
  envelope: PreliminaryEnvelopeEstimate;
  show3DBuilding: boolean;
  driveResolvedBlockers?: Record<string, DriveBlockerResolution>;
  onChangeMassingAssumptions: (next: MassingAssumptions) => void;
  onToggleShow3DBuilding: () => void;
  onReturnTo3D: () => void;
  onOpenDownloads: () => void;
  onTriggerUpload: () => void;
}

type PhaseFilter = 'all' | ProjectPhaseId;

function formatNumber(n: number, decimals = 0): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function BuildReadinessOverlay({
  plot,
  metrics,
  massingAssumptions,
  envelope,
  show3DBuilding,
  driveResolvedBlockers,
  onChangeMassingAssumptions,
  onToggleShow3DBuilding,
  onReturnTo3D,
  onOpenDownloads,
  onTriggerUpload,
}: BuildReadinessOverlayProps) {
  const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [engagedIds, setEngagedIds] = useState<Set<string>>(() => new Set());
  const [resolvedBlockerIds, setResolvedBlockerIds] = useState<Set<string>>(
    () => new Set()
  );
  const [briefSaved, setBriefSaved] = useState<boolean>(false);

  const report = useMemo(
    () => evaluateSitePlanReadiness(plot, metrics),
    [plot, metrics]
  );

  const professionals = useMemo(
    () => getMandatoryProfessionalsSkillSet(plot, metrics),
    [plot, metrics]
  );

  const updateMassing = (patch: Partial<MassingAssumptions>) => {
    onChangeMassingAssumptions({ ...massingAssumptions, ...patch });
  };

  const updatePrimarySplit = (
    key: 'residentialPct' | 'hotelPct' | 'officePct',
    nextVal: number
  ) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVal)));
    const otherKeys = (['residentialPct', 'hotelPct', 'officePct'] as const).filter(
      (k) => k !== key
    );
    const remaining = 100 - clamped;
    const prevOtherSum =
      massingAssumptions.primaryUseSplit[otherKeys[0]] +
      massingAssumptions.primaryUseSplit[otherKeys[1]];

    const nextA =
      prevOtherSum > 0
        ? Math.round(
            (massingAssumptions.primaryUseSplit[otherKeys[0]] / prevOtherSum) *
              remaining
          )
        : Math.round(remaining / 2);
    const nextB = Math.max(0, remaining - nextA);

    updateMassing({
      primaryUseSplit: {
        ...massingAssumptions.primaryUseSplit,
        [key]: clamped,
        [otherKeys[0]]: nextA,
        [otherKeys[1]]: nextB,
      },
    });
  };

  const visibleProfessionals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return professionals.filter((pro) => {
      if (phaseFilter !== 'all' && pro.phaseId !== phaseFilter) return false;
      if (!q) return true;
      return (
        pro.roleTitle.toLowerCase().includes(q) ||
        pro.category.toLowerCase().includes(q) ||
        pro.licensingNote.toLowerCase().includes(q) ||
        pro.keySkills.some((s) => s.toLowerCase().includes(q)) ||
        pro.coreDeliverables.some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [professionals, phaseFilter, searchQuery]);

  const toggleEngaged = (id: string) => {
    setEngagedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleBlockerResolved = (id: string) => {
    setResolvedBlockerIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDownloadBrief = () => {
    const markdown = buildSkillSetChecklistMarkdown(
      plot,
      report,
      professionals,
      envelope,
      engagedIds,
      resolvedBlockerIds
    );
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = (plot.plotNumber ?? plot.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${slug}-developer-architecture-brief.md`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    setBriefSaved(true);
    window.setTimeout(() => setBriefSaved(false), 2400);
  };

  const reg = plot.regulatoryData;
  const effectiveResolvedBlockerIds = useMemo(() => {
    const merged = new Set(resolvedBlockerIds);
    if (driveResolvedBlockers) {
      for (const id of Object.keys(driveResolvedBlockers)) {
        merged.add(id);
      }
    }
    return merged;
  }, [resolvedBlockerIds, driveResolvedBlockers]);

  const unresolvedCount = report.missingBlockers.filter(
    (b) => !effectiveResolvedBlockerIds.has(b.id)
  ).length;

  return (
    <main className="fixed inset-x-0 top-14 bottom-0 z-20 overflow-y-auto bg-[#f4f7fa] px-4 sm:px-8 py-6">
      <div className="mx-auto max-w-[1320px] space-y-6 pb-12">
        {/* Page Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-900/10">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#17202a] text-balance">
              Developer &amp; Architecture Build Skill Set
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-600">
              <span className="font-medium text-slate-800">{plot.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {formatNumber(report.plotAreaSqm, 2)} m²
              </span>
              {reg?.authority && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{reg.authority}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {engagedIds.size} of {professionals.length} consultants engaged
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onTriggerUpload}
              className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Upload Another PDF
            </button>
            <button
              type="button"
              onClick={onReturnTo3D}
              className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              View 3D Survey
            </button>
            <button
              type="button"
              onClick={handleDownloadBrief}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1d5b8a] hover:bg-[#16476d] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {briefSaved ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Brief Saved (.MD)</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Download Build Brief</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Section 1: Site Plan Sufficiency Audit */}
        <section
          aria-labelledby="audit-heading"
          className="bg-white border border-slate-900/10 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5 sm:p-6 space-y-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-900/8">
            <div className="max-w-3xl space-y-2">
              <p className="text-xs font-medium text-slate-500">
                01. Site Plan Document Sufficiency Audit
              </p>
              <h2
                id="audit-heading"
                className="font-display text-xl sm:text-2xl font-semibold text-[#17202a] text-balance"
              >
                {report.verdictHeadline}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {report.verdictDetail}
              </p>
            </div>

            <div className="shrink-0 space-y-1.5 text-xs sm:text-right">
              <div className="flex items-center sm:justify-end gap-1.5 font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Concept Massing: Ready</span>
              </div>
              <div className="flex items-center sm:justify-end gap-1.5 font-semibold text-amber-700">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="font-mono tabular-nums">
                  Construction Permit: {unresolvedCount} blocking{' '}
                  {unresolvedCount === 1 ? 'item' : 'items'}
                </span>
              </div>
              {report.validity.issueDateIso && (
                <p
                  className={`font-mono text-xs tabular-nums ${
                    report.validity.isExpired ? 'text-red-700 font-medium' : 'text-slate-500'
                  }`}
                >
                  {report.validity.label}
                </p>
              )}
            </div>
          </div>

          {/* Extracted Key Metrics Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-5 border-b border-slate-900/8">
            <div>
              <p className="text-xs text-slate-500">Official / Calibrated Plot Area</p>
              <p className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-[#17202a]">
                {formatNumber(report.plotAreaSqm, 2)} m²
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {plot.corners.length}-sided parcel · Perimeter {formatNumber(metrics.perimeterMeters, 1)} m
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Max Podium Footprint</p>
              <p className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-[#17202a]">
                {report.maxPodiumFootprintSqm
                  ? `${formatNumber(report.maxPodiumFootprintSqm, 1)} m²`
                  : 'Per DCR'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {reg?.podiumCoveragePct
                  ? `${reg.podiumCoveragePct}% of plot area (before setbacks)`
                  : 'Confirm podium ratio in DCR'}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Max Tower Floorplate</p>
              <p className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-[#17202a]">
                {report.maxTowerFootprintSqm
                  ? `${formatNumber(report.maxTowerFootprintSqm, 1)} m²`
                  : 'Per DCR'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {reg?.towerCoveragePct
                  ? `${reg.towerCoveragePct}% of plot area · Height: Unlimited (DCAA)`
                  : 'Confirm tower coverage in DCR'}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Mandated Retail Share</p>
              <p className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums text-[#17202a]">
                {report.retailGfaSharePct !== null
                  ? `${report.retailGfaSharePct}% of GFA`
                  : 'Not Stated'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {reg?.gfaExplicitlyStated
                  ? 'Total GFA confirmed on sheet'
                  : 'Max GFA / FAR missing — verify via DCR'}
              </p>
            </div>
          </div>

          {/* Two-Column Audit Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Provided Column */}
            <div>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-900/10">
                <h3 className="font-display text-base font-semibold text-[#17202a]">
                  Provided in Attached Document
                </h3>
                <span className="font-mono text-xs tabular-nums text-emerald-700 font-medium">
                  {report.providedItems.length} parameters extracted
                </span>
              </div>

              <ul className="divide-y divide-slate-900/8">
                {report.providedItems.map((item) => (
                  <li key={item.id} className="py-3.5 space-y-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-semibold text-slate-900">
                        {item.parameter}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded font-mono text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                        [FROM PDF]
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700">{item.valueInDocument}</p>
                    <p className="text-xs text-slate-500">{item.impact}</p>
                  </li>
                ))}
              </ul>
            </div>

            {/* Missing / Blockers Column */}
            <div>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-900/10">
                <h3 className="font-display text-base font-semibold text-[#17202a]">
                  Missing or Blocking Before Construction
                </h3>
                <span className="font-mono text-xs tabular-nums text-amber-700 font-medium">
                  {unresolvedCount} remaining
                </span>
              </div>

              <ul className="divide-y divide-slate-900/8">
                {report.missingBlockers.map((item) => {
                  const driveResolution = driveResolvedBlockers?.[item.id];
                  const isResolved = effectiveResolvedBlockerIds.has(item.id);
                  const statusLabel = driveResolution
                    ? 'Resolved [FROM DRIVE]'
                    : isResolved
                      ? 'Obtained'
                      : item.status === 'expired'
                        ? 'Expired'
                        : item.status === 'deferred'
                          ? 'Deferred to DCR'
                          : 'Missing';

                  return (
                    <li key={item.id} className="py-3.5 flex items-start gap-3">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isResolved}
                        aria-label={`Mark ${item.parameter} as obtained`}
                        onClick={() => toggleBlockerResolved(item.id)}
                        className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          isResolved
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-white border-slate-300 hover:border-slate-500 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              isResolved ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {item.parameter}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded font-mono text-[11px] font-semibold shrink-0 ${
                              driveResolution
                                ? 'bg-sky-50 text-[#1d5b8a] border border-[#1d5b8a]/30'
                                : isResolved
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : item.status === 'expired'
                                    ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                        {driveResolution && (
                          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-sky-50/80 border border-[#1d5b8a]/20 font-mono text-[11px] text-[#1d5b8a]">
                            <FolderSync className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              {driveResolution.filename}
                              {driveResolution.page ? ` · p. ${driveResolution.page}` : ''}
                            </span>
                            <span className="text-slate-500 font-sans">
                              — {driveResolution.reason}
                            </span>
                          </div>
                        )}
                        <p className="text-xs text-slate-600">{item.valueInDocument}</p>
                        <p className="text-xs text-slate-500">
                          <span className="font-medium text-slate-700">Next step:</span>{' '}
                          {item.requiredAction}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </section>

        {/* Section 2: Mandatory Land-to-Build Professionals & Skill Set Matrix */}
        <section
          aria-labelledby="skills-heading"
          className="bg-white border border-slate-900/10 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-3xl space-y-1">
              <p className="text-xs font-medium text-slate-500">
                02. Mandatory Land-to-Build Developer &amp; Architecture Skill Set
              </p>
              <h2
                id="skills-heading"
                className="font-display text-xl sm:text-2xl font-semibold text-[#17202a] text-balance"
              >
                10 Required Professional Disciplines to Take Raw Land to a Completed Building
              </h2>
              <p className="text-sm text-slate-600">
                Every discipline below is legally or technically mandatory when transitioning an empty parcel into a permitted, bankable construction project. Track which consultants you have engaged.
              </p>
            </div>

            {/* Search Filter */}
            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter roles, skills, or NOCs…"
                aria-label="Filter mandatory professionals and skills"
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#f8fafc] border border-slate-900/12 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#1d5b8a]"
              />
            </div>
          </div>

          {/* Phase Segmented Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filter mandatory professionals by project phase"
              className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/75 rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={phaseFilter === 'all'}
                onClick={() => setPhaseFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  phaseFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Phases ({professionals.length})
              </button>
              {PROJECT_PHASES.map((phase) => {
                const count = professionals.filter((p) => p.phaseId === phase.id).length;
                return (
                  <button
                    key={phase.id}
                    type="button"
                    role="tab"
                    aria-selected={phaseFilter === phase.id}
                    onClick={() => setPhaseFilter(phase.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      phaseFilter === phase.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {phase.shortLabel} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-600">
              <FileCheck2 className="w-4 h-4 text-[#1d5b8a]" aria-hidden="true" />
              <span className="font-mono tabular-nums font-medium text-slate-800">
                Team Assembly: {engagedIds.size} / {professionals.length} engaged
              </span>
            </div>
          </div>

          {/* Discipline List */}
          {visibleProfessionals.length === 0 ? (
            <div className="py-10 text-center space-y-2 border-t border-slate-900/8">
              <p className="text-sm text-slate-600">
                No disciplines match &ldquo;{searchQuery}&rdquo; in this phase.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPhaseFilter('all');
                }}
                className="px-3.5 py-1.5 text-xs font-medium text-[#1d5b8a] hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-900/10 border-t border-slate-900/10">
              {visibleProfessionals.map((pro) => {
                const isEngaged = engagedIds.has(pro.id);
                const phaseInfo = PROJECT_PHASES.find((p) => p.id === pro.phaseId);

                return (
                  <article
                    key={pro.id}
                    className="py-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
                  >
                    {/* Left: Role Identity & Why Mandatory */}
                    <div className="lg:col-span-5 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-mono tabular-nums font-semibold text-[#1d5b8a]">
                          {String(pro.typicalOrderIndex).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{phaseInfo?.shortLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{pro.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700">{pro.mandatoryLevel}</span>
                      </div>

                      <h3 className="font-display text-base sm:text-lg font-semibold text-[#17202a]">
                        {pro.roleTitle}
                      </h3>

                      <p className="text-xs text-slate-500">
                        <span className="font-medium text-slate-700">Authority / License:</span>{' '}
                        {pro.licensingNote}
                      </p>

                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed pt-1">
                        {pro.whyMandatoryForLandowner}
                      </p>
                    </div>

                    {/* Middle: Plot-Specific Trigger, Skills & Deliverables */}
                    <div className="lg:col-span-5 space-y-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-slate-800">
                          Why Required on This Plot
                        </p>
                        <p className="mt-0.5 text-slate-600 leading-relaxed">
                          {pro.plotSpecificTrigger}
                        </p>
                      </div>

                      <div>
                        <p className="font-semibold text-slate-800">Core Skill Set</p>
                        <p className="mt-0.5 text-slate-600 leading-relaxed">
                          {pro.keySkills.join(' · ')}
                        </p>
                      </div>

                      <div>
                        <p className="font-semibold text-slate-800">Mandatory Deliverables</p>
                        <p className="mt-0.5 text-slate-600 leading-relaxed">
                          {pro.coreDeliverables.join(' / ')}
                        </p>
                      </div>
                    </div>

                    {/* Right: Engagement Action */}
                    <div className="lg:col-span-2 flex lg:justify-end">
                      <button
                        type="button"
                        onClick={() => toggleEngaged(pro.id)}
                        aria-pressed={isEngaged}
                        className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          isEngaged
                            ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                            : 'bg-white text-slate-800 border border-slate-300 hover:border-[#1d5b8a] hover:text-[#1d5b8a]'
                        }`}
                      >
                        {isEngaged ? (
                          <>
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Engaged</span>
                          </>
                        ) : (
                          <span>Mark Engaged</span>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 3: Interactive Preliminary Massing & Yield Simulator */}
        <section
          aria-labelledby="massing-heading"
          className="bg-white border border-slate-900/10 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-900/8">
            <div className="max-w-3xl space-y-1">
              <p className="text-xs font-medium text-slate-500">
                03. Conceptual Massing &amp; GFA Yield Estimator (Using Sheet Coverage Rules)
              </p>
              <h2
                id="massing-heading"
                className="font-display text-xl font-semibold text-[#17202a] text-balance"
              >
                Test Hypothetical FAR &amp; Podium Depth Until Official DCR GFA Is Confirmed
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Live changes sync directly to the 3D Survey viewport massing prism and calculate closed-loop Trakhees/Dubai parking demand, net sellable area, BUA, and compliance status.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleShow3DBuilding}
                aria-pressed={show3DBuilding}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  show3DBuilding
                    ? 'bg-[#1d5b8a] text-white border-[#1d5b8a] hover:bg-[#16476d]'
                    : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
                }`}
              >
                <Building2 className="w-4 h-4" aria-hidden="true" />
                <span>{show3DBuilding ? '3D Massing Visible' : 'Show 3D Massing'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenDownloads}
                className="px-3.5 py-2 text-xs sm:text-sm font-medium text-[#1d5b8a] bg-white border border-[#1d5b8a]/40 hover:bg-[#1d5b8a]/5 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Export Vertically Aligned Plot Crops
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Assumption Controls */}
            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                <span className="inline-flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#1d5b8a]" aria-hidden="true" />
                  <span>Scenario Inputs (Synced to 3D Viewport)</span>
                </span>
                <span className="font-mono text-[#1d5b8a] tabular-nums">
                  {envelope.floorFormula}
                </span>
              </div>

              {/* FAR */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="far-slider" className="font-medium text-slate-700">
                    Floor Area Ratio (FAR)
                  </label>
                  <span className="font-mono tabular-nums font-semibold text-[#17202a]">
                    {massingAssumptions.assumedFar.toFixed(1)}×
                  </span>
                </div>
                <input
                  id="far-slider"
                  type="range"
                  min={2.0}
                  max={14.0}
                  step={0.5}
                  value={massingAssumptions.assumedFar}
                  onChange={(e) =>
                    updateMassing({ assumedFar: parseFloat(e.target.value) })
                  }
                  className="survey-slider w-full"
                />
              </div>

              {/* Coverage Overrides (clamped <= regulatory ceiling) */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="podium-cov-slider" className="font-medium text-slate-700">
                      Podium Cov.
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-[#17202a]">
                      {Math.min(
                        massingAssumptions.podiumCoverageOverridePct,
                        envelope.allowedPodiumCoveragePct
                      )}
                      %
                    </span>
                  </div>
                  <input
                    id="podium-cov-slider"
                    type="range"
                    min={40}
                    max={envelope.allowedPodiumCoveragePct}
                    step={5}
                    value={Math.min(
                      massingAssumptions.podiumCoverageOverridePct,
                      envelope.allowedPodiumCoveragePct
                    )}
                    onChange={(e) =>
                      updateMassing({
                        podiumCoverageOverridePct: parseInt(e.target.value, 10),
                      })
                    }
                    className="survey-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="tower-cov-slider" className="font-medium text-slate-700">
                      Tower Cov.
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-[#17202a]">
                      {Math.min(
                        massingAssumptions.towerCoverageOverridePct,
                        envelope.allowedTowerCoveragePct
                      )}
                      %
                    </span>
                  </div>
                  <input
                    id="tower-cov-slider"
                    type="range"
                    min={20}
                    max={envelope.allowedTowerCoveragePct}
                    step={5}
                    value={Math.min(
                      massingAssumptions.towerCoverageOverridePct,
                      envelope.allowedTowerCoveragePct
                    )}
                    onChange={(e) =>
                      updateMassing({
                        towerCoverageOverridePct: parseInt(e.target.value, 10),
                      })
                    }
                    className="survey-slider w-full"
                  />
                </div>
              </div>

              {/* Setbacks */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="podium-setback-slider" className="font-medium text-slate-700">
                      Podium Setback
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-[#17202a]">
                      {massingAssumptions.podiumSetbackM.toFixed(1)} m
                    </span>
                  </div>
                  <input
                    id="podium-setback-slider"
                    type="range"
                    min={0}
                    max={10}
                    step={0.5}
                    value={massingAssumptions.podiumSetbackM}
                    onChange={(e) =>
                      updateMassing({ podiumSetbackM: parseFloat(e.target.value) })
                    }
                    className="survey-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="tower-setback-slider" className="font-medium text-slate-700">
                      Tower Setback
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-[#17202a]">
                      {massingAssumptions.towerSetbackM.toFixed(1)} m
                    </span>
                  </div>
                  <input
                    id="tower-setback-slider"
                    type="range"
                    min={0}
                    max={15}
                    step={0.5}
                    value={massingAssumptions.towerSetbackM}
                    onChange={(e) =>
                      updateMassing({ towerSetbackM: parseFloat(e.target.value) })
                    }
                    className="survey-slider w-full"
                  />
                </div>
              </div>

              {/* Basements & Podium Levels */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="basement-slider" className="font-medium text-slate-700">
                      Basements (B)
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-[#17202a]">
                      {massingAssumptions.basementLevels}B
                      {envelope.resolvedBasementLevels !== massingAssumptions.basementLevels && (
                        <span className="ml-1 text-[#1d5b8a]">
                          (auto {envelope.resolvedBasementLevels}B)
                        </span>
                      )}
                    </span>
                  </div>
                  <input
                    id="basement-slider"
                    type="range"
                    min={0}
                    max={4}
                    step={1}
                    value={massingAssumptions.basementLevels}
                    onChange={(e) =>
                      updateMassing({ basementLevels: parseInt(e.target.value, 10) })
                    }
                    className="survey-slider w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="podium-slider" className="font-medium text-slate-700">
                      Podiums (P)
                    </label>
                    <span className="font-mono tabular-nums font-semibold text-[#17202a]">
                      {massingAssumptions.podiumLevels}P
                      {envelope.resolvedPodiumLevels !== massingAssumptions.podiumLevels && (
                        <span className="ml-1 text-[#1d5b8a]">
                          (auto {envelope.resolvedPodiumLevels}P)
                        </span>
                      )}
                    </span>
                  </div>
                  <input
                    id="podium-slider"
                    type="range"
                    min={0}
                    max={6}
                    step={1}
                    value={massingAssumptions.podiumLevels}
                    onChange={(e) =>
                      updateMassing({ podiumLevels: parseInt(e.target.value, 10) })
                    }
                    className="survey-slider w-full"
                  />
                </div>
              </div>

              {/* DCAA Height Cap */}
              <div className="pt-1 flex items-center justify-between gap-3 text-xs border-t border-slate-900/8">
                <label htmlFor="dcaa-cap-toggle" className="font-medium text-slate-700">
                  DCAA Aviation Height Cap
                </label>
                <div className="flex items-center gap-2">
                  <button
                    id="dcaa-cap-toggle"
                    type="button"
                    onClick={() =>
                      updateMassing({
                        dcaaHeightCapM:
                          massingAssumptions.dcaaHeightCapM === null ? 150 : null,
                      })
                    }
                    className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      massingAssumptions.dcaaHeightCapM === null
                        ? 'bg-slate-50 border-slate-300 text-slate-700 hover:border-slate-400'
                        : 'bg-sky-50 border-sky-200 text-[#1d5b8a] hover:bg-sky-100'
                    }`}
                  >
                    {massingAssumptions.dcaaHeightCapM === null ? 'Unlimited' : 'Capped'}
                  </button>
                  {massingAssumptions.dcaaHeightCapM !== null && (
                    <input
                      type="number"
                      min={30}
                      max={400}
                      step={10}
                      aria-label="DCAA Height Cap in meters"
                      value={massingAssumptions.dcaaHeightCapM}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (Number.isFinite(v)) {
                          updateMassing({ dcaaHeightCapM: Math.max(20, Math.min(500, v)) });
                        }
                      }}
                      className="w-20 px-2 py-1 text-right font-mono tabular-nums border border-slate-300 rounded-lg bg-white text-[#17202a] focus:outline-none focus:border-[#1d5b8a]"
                    />
                  )}
                </div>
              </div>

              {/* Primary Use Split (70% Non-Retail GFA) */}
              <div className="pt-2 space-y-2 border-t border-slate-900/8 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-700">
                    Primary 70% Mix (Res / Hotel / Office)
                  </span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {massingAssumptions.primaryUseSplit.residentialPct}% /{' '}
                    {massingAssumptions.primaryUseSplit.hotelPct}% /{' '}
                    {massingAssumptions.primaryUseSplit.officePct}%
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { key: 'residentialPct', label: 'Res %' },
                      { key: 'hotelPct', label: 'Hotel %' },
                      { key: 'officePct', label: 'Office %' },
                    ] as const
                  ).map((item) => (
                    <label key={item.key} className="space-y-0.5 text-[11px] text-slate-600">
                      <span>{item.label}</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={5}
                        value={massingAssumptions.primaryUseSplit[item.key]}
                        onChange={(e) =>
                          updatePrimarySplit(item.key, parseFloat(e.target.value) || 0)
                        }
                        className="w-full px-2 py-1 font-mono tabular-nums text-right border border-slate-300 rounded-lg bg-white text-[#17202a] focus:outline-none focus:border-[#1d5b8a]"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Tabular Output + Compliance Checks */}
            <div className="lg:col-span-7 space-y-5">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-900/12 text-xs text-slate-500">
                      <th className="py-2 pr-4 font-medium">Development Metric</th>
                      <th className="py-2 px-4 font-medium text-right">Output</th>
                      <th className="py-2 pl-4 font-medium">Basis / Trakhees Constraint</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/8">
                    <tr>
                      <td className="py-2 pr-4 font-medium text-slate-800">Floor Configuration &amp; Height</td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-[#17202a]">
                        {envelope.floorFormula} · {formatNumber(envelope.totalHeightM, 1)} m
                      </td>
                      <td className="py-2 pl-4 text-xs text-slate-500">
                        G {massingAssumptions.floorToFloorGroundRetailM}m · P {massingAssumptions.floorToFloorPodiumM}m · Amenity {massingAssumptions.floorToFloorAmenityM}m · F {massingAssumptions.floorToFloorTowerM}m
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-4 font-medium text-slate-800">Total GFA · NSA · Total BUA</td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-[#17202a]">
                        {formatNumber(envelope.estimatedTotalGfaSqm, 0)} / {formatNumber(envelope.netSellableAreaSqm, 0)} / {formatNumber(envelope.totalBuaSqm, 0)} m²
                      </td>
                      <td className="py-2 pl-4 text-xs text-slate-500">
                        FAR {massingAssumptions.assumedFar.toFixed(1)}× · 82% tower / 85% retail NSA efficiency
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-4 font-medium text-slate-800">
                        Retail GFA (Locked {envelope.retailGfaSharePct}%)
                      </td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-[#17202a]">
                        {formatNumber(envelope.retailGfaSqm, 0)} m²
                      </td>
                      <td className="py-2 pl-4 text-xs text-slate-500">
                        Ground {formatNumber(envelope.groundRetailGfaSqm, 0)} m² + Podium {formatNumber(envelope.podiumRetailGfaSqm, 0)} m²
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-4 font-medium text-slate-800">
                        Primary GFA (Res / Hotel / Office)
                      </td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-[#17202a]">
                        {formatNumber(envelope.residentialGfaSqm, 0)} / {formatNumber(envelope.hotelGfaSqm, 0)} / {formatNumber(envelope.officeGfaSqm, 0)} m²
                      </td>
                      <td className="py-2 pl-4 text-xs text-slate-500">
                        70% balance across {envelope.towerFloors} tower storeys (≤ {formatNumber(envelope.governingTowerFootprintSqm, 0)} m² plate)
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-4 font-medium text-slate-800">
                        Closed-Loop Parking Balance
                      </td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-[#17202a]">
                        {envelope.parkingCapacityBays} / {envelope.requiredParkingBays} bays
                      </td>
                      <td className="py-2 pl-4 text-xs text-slate-500">
                        {envelope.parkingShortfallBays === 0
                          ? `Balanced (${formatNumber(envelope.requiredParkingBuaSqm, 0)} m² req at 35 m²/bay)`
                          : `Shortfall ${envelope.parkingShortfallBays} bays · Needs ${envelope.requiredParkingPodiumLevels}P`}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 5-Rule PASS / WARN / FAIL Regulatory Compliance Matrix */}
              <div className="pt-3 border-t border-slate-900/10 space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Regulatory Compliance Checks (PASS / WARN / FAIL)
                </p>
                <ul className="divide-y divide-slate-900/8">
                  {envelope.complianceChecks.map((chk) => (
                    <li
                      key={chk.id}
                      className="py-2 flex flex-wrap items-baseline justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold text-slate-900">{chk.label}</span>
                        <span className="mx-1.5 text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-600">{chk.detail}</span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[11px] font-semibold shrink-0 ${
                          chk.status === 'PASS'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : chk.status === 'WARN'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {chk.status === 'PASS' && (
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        )}
                        {chk.status === 'WARN' && (
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                        )}
                        {chk.status === 'FAIL' && (
                          <XCircle className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{chk.status}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
