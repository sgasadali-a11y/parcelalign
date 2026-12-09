import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Printer,
  X,
  XCircle,
} from 'lucide-react';
import type { ComplianceCheckStatus } from '../utils/buildReadiness';
import {
  buildStandaloneBriefHtml,
  type ConceptBriefExportPayload,
} from '../utils/complianceExport';
import { SQM_TO_SQFT } from '../utils/massingEngine';

interface ConceptBriefModalProps {
  payload: ConceptBriefExportPayload;
  onClose: () => void;
}

function fmt(n: number, decimals = 0): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function PrintStatusPill({ status }: { status: ComplianceCheckStatus }) {
  if (status === 'PASS') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>PASS</span>
      </span>
    );
  }
  if (status === 'WARN') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
        <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>WARN</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200 whitespace-nowrap">
      <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>FAIL</span>
    </span>
  );
}

export function ConceptBriefModal({ payload, onClose }: ConceptBriefModalProps) {
  const [downloadedHtml, setDownloadedHtml] = useState(false);

  const {
    plot,
    allowances,
    envelope,
    unitMixConfig,
    scorecard,
    schedule,
    reconciliation,
    snapshotDataUrl,
    generatedAtIso,
  } = payload;

  const plotTitle = allowances.plotNumber.value || plot.name;
  const dateLabel = generatedAtIso.slice(0, 10);
  const unitMixRows = envelope.unitMixResult?.unitRows ?? [];

  // Toggle body print class while modal is mounted and support Esc dismissal
  useEffect(() => {
    document.body.classList.add('printing-concept-brief');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('printing-concept-brief');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const handlePrintPdf = () => {
    window.print();
  };

  const handleDownloadHtml = () => {
    const html = buildStandaloneBriefHtml(payload);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = plotTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-concept-massing-brief.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloadedHtml(true);
    window.setTimeout(() => setDownloadedHtml(false), 2400);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Concept Massing Brief for ${plotTitle}`}
      className="concept-brief-modal-root fixed inset-0 z-50 bg-slate-900/45 flex flex-col"
    >
      {/* Top Executive Preview Chrome (Hidden on Print) */}
      <div className="no-print shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-white border-b border-slate-200 text-[#17202a]">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[#17202a] truncate">
            Concept Massing Brief — {plotTitle}
          </div>
          <div className="text-xs font-mono text-slate-500">
            Print-ready A4 Architectural Feasibility Report · {envelope.floorFormula} ·{' '}
            {dateLabel}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 hover:border-slate-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {downloadedHtml ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Saved Brief (.HTML)</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download Brief (.HTML)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1d5b8a] hover:bg-[#16476d] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print / Save as PDF</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Concept Massing Brief preview"
            className="inline-flex items-center justify-center w-9 h-9 text-slate-600 hover:text-[#17202a] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Architectural White Sheet Canvas */}
      <div
        className="flex-1 overflow-y-auto p-4 sm:p-8"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <article className="concept-brief-print-sheet mx-auto max-w-[960px] bg-white text-slate-900 rounded-xl border border-slate-200 shadow-2xl p-6 sm:p-10 space-y-7">
          {/* Brief Title Block */}
          <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b-2 border-slate-900">
            <div>
              <p className="text-xs font-mono font-medium text-[#1d5b8a]">
                ParcelAlign · Concept Massing &amp; Regulatory Feasibility Brief
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 mt-1">
                {plotTitle}
              </h1>
              <p className="mt-1.5 text-xs font-mono tabular-nums text-slate-600">
                Plot Area: {fmt(allowances.plotAreaSqm.value, 2)} m² (
                {fmt(allowances.plotAreaSqm.value * SQM_TO_SQFT, 0)} sq. ft.) ·{' '}
                {allowances.permittedLandUse.value}
              </p>
            </div>
            <div className="text-left sm:text-right font-mono text-xs tabular-nums text-slate-600 space-y-0.5 shrink-0 whitespace-nowrap">
              <div className="font-semibold text-slate-900">{envelope.floorFormula}</div>
              <div>
                Height: {envelope.totalHeightM.toFixed(1)} m · GFA:{' '}
                {fmt(envelope.estimatedTotalGfaSqm, 0)} m²
              </div>
              <div>Issued: {dateLabel}</div>
            </div>
          </header>

          {/* Split Dual-Gate Engineering Status */}
          <section className="print-avoid-break grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              className={`rounded-lg border p-4 ${
                scorecard.gates.conceptGate.status === 'READY'
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-rose-50/70 border-rose-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {scorecard.gates.conceptGate.status === 'READY' ? (
                  <CheckCircle2
                    className="w-4 h-4 text-emerald-700 shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
                )}
                <h2 className="text-sm font-bold text-slate-950">
                  {scorecard.gates.conceptGate.headline}
                </h2>
              </div>
              <p className="mt-1.5 text-xs text-slate-700 leading-relaxed">
                {scorecard.gates.conceptGate.summary}
              </p>
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className="w-4 h-4 text-amber-700 shrink-0"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold text-slate-950">
                  {scorecard.gates.authorityGate.headline}
                </h2>
              </div>
              <p className="mt-1.5 text-xs text-slate-700 leading-relaxed">
                Required prior to Permit Submission:{' '}
                {scorecard.gates.authorityGate.items.map((i) => i.title).join(' · ')}.
              </p>
            </div>
          </section>

          {/* Section 01: Live 3D Snapshot */}
          <section className="print-avoid-break space-y-2.5">
            <div className="flex items-baseline justify-between border-b border-slate-200 pb-1.5">
              <h2 className="font-display text-base font-bold text-slate-950">
                01. 3D Compliant Massing Snapshot
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                {envelope.floorFormula} · {envelope.totalHeightM.toFixed(1)} m total height
              </span>
            </div>
            {snapshotDataUrl ? (
              <div className="rounded-lg border border-slate-200 overflow-hidden bg-[#cfd8e0]">
                <img
                  src={snapshotDataUrl}
                  alt={`Live 3D compliant building massing on ${plotTitle}`}
                  className="w-full max-h-[340px] object-contain mx-auto block"
                />
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center text-xs text-slate-600">
                3D viewport snapshot unavailable — return to 3D Survey to refresh WebGL view.
              </div>
            )}
          </section>

          {/* Section 02: Compliance Audit Matrix */}
          <section className="print-avoid-break space-y-2.5">
            <div className="flex items-baseline justify-between border-b border-slate-200 pb-1.5">
              <h2 className="font-display text-base font-bold text-slate-950">
                02. Compliance Audit Matrix (Allowed vs. Proposed)
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                {scorecard.passCount} PASS · {scorecard.warnCount} WARN ·{' '}
                {scorecard.failCount} FAIL
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <th className="py-2 px-2.5 text-left font-semibold">Parameter</th>
                    <th className="py-2 px-2.5 text-left font-semibold">
                      Allowed (Affection Plan)
                    </th>
                    <th className="py-2 px-2.5 text-left font-semibold">
                      Proposed (Current Model)
                    </th>
                    <th className="py-2 px-2.5 text-left font-semibold">Variance</th>
                    <th className="py-2 px-2.5 text-right font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {scorecard.rows.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2 px-2.5 font-medium text-slate-900">
                        {row.parameter}
                      </td>
                      <td className="py-2 px-2.5 font-mono tabular-nums text-slate-700">
                        {row.allowedLabel}
                      </td>
                      <td className="py-2 px-2.5 font-mono tabular-nums text-slate-900 font-medium">
                        {row.proposedLabel}
                      </td>
                      <td className="py-2 px-2.5 font-mono tabular-nums text-slate-600">
                        {row.varianceLabel}
                      </td>
                      <td className="py-2 px-2.5 text-right">
                        <PrintStatusPill status={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section 03: Area Reconciliation (GFA / NSA / BUA) */}
          <section className="print-avoid-break space-y-2.5">
            <div className="flex items-baseline justify-between border-b border-slate-200 pb-1.5">
              <h2 className="font-display text-base font-bold text-slate-950">
                03. Area Reconciliation (GFA / NSA / BUA)
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                Net Efficiency: {reconciliation.overallEfficiencyPct.toFixed(1)}% · GFA/BUA:{' '}
                {reconciliation.gfaToBuaRatioPct.toFixed(1)}%
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <th className="py-2 px-2.5 text-left font-semibold">Component</th>
                    <th className="py-2 px-2.5 text-right font-semibold">GFA (m²)</th>
                    <th className="py-2 px-2.5 text-right font-semibold">GFA (sq. ft.)</th>
                    <th className="py-2 px-2.5 text-right font-semibold">NSA (m²)</th>
                    <th className="py-2 px-2.5 text-right font-semibold">BUA (m²)</th>
                    <th className="py-2 px-2.5 text-right font-semibold">Efficiency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {reconciliation.rows.map((row) => (
                    <tr key={row.category}>
                      <td className="py-2 px-2.5 text-slate-800">{row.category}</td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-900">
                        {fmt(row.gfaSqm, 0)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-600">
                        {fmt(row.gfaSqft, 0)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-900">
                        {fmt(row.nsaSqm, 0)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-900">
                        {fmt(row.buaSqm, 0)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-700">
                        {row.efficiencyPct !== null ? `${row.efficiencyPct.toFixed(0)}%` : '—'}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-300">
                    <td className="py-2.5 px-2.5 text-slate-950">Total Project Envelope</td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-950">
                      {fmt(reconciliation.totalGfaSqm, 0)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                      {fmt(reconciliation.totalGfaSqft, 0)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-950">
                      {fmt(reconciliation.totalNsaSqm, 0)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-950">
                      {fmt(reconciliation.totalBuaSqm, 0)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-950">
                      {reconciliation.overallEfficiencyPct.toFixed(0)}%
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Section 04: Unit Mix & Parking Table */}
          <section className="print-avoid-break space-y-2.5">
            <div className="flex items-baseline justify-between border-b border-slate-200 pb-1.5">
              <h2 className="font-display text-base font-bold text-slate-950">
                04. Unit Mix &amp; Parking Schedule
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                Core {unitMixConfig.coreAreaPct}% · {envelope.parkingCapacityBays} provided /{' '}
                {envelope.requiredParkingBays} required bays
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <th className="py-2 px-2.5 text-left font-semibold">Unit Type</th>
                    <th className="py-2 px-2.5 text-right font-semibold">Mix %</th>
                    <th className="py-2 px-2.5 text-right font-semibold">Avg NSA (m²)</th>
                    <th className="py-2 px-2.5 text-right font-semibold">Units / Floor</th>
                    <th className="py-2 px-2.5 text-right font-semibold">Total Units</th>
                    <th className="py-2 px-2.5 text-right font-semibold">Dubai Parking Rule</th>
                    <th className="py-2 px-2.5 text-right font-semibold">Required Bays</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {unitMixRows.map((u) => (
                    <tr key={u.key}>
                      <td className="py-2 px-2.5 font-medium text-slate-900">{u.label}</td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-700">
                        {u.mixPct}%
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-700">
                        {fmt(u.avgSizeSqm, 0)} m²
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-900">
                        {u.unitsPerTypicalFloor}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-950">
                        {u.totalTowerUnits}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono text-slate-600">
                        {u.parkingBaysPerUnit.toFixed(1)} / unit
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-900">
                        {u.parkingBaysRequired.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td className="py-2 px-2.5 font-medium text-slate-900">
                      Retail Shops ({allowances.retailGfaSharePct.value}% Locked GFA)
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-700">
                      {allowances.retailGfaSharePct.value}% GFA
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-700">
                      {fmt(unitMixConfig.avgRetailShopSqm, 0)} m²
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono text-slate-500">—</td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums font-semibold text-slate-950">
                      {schedule.totals.retailShops}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono text-slate-600">
                      1 / 50 m² GFA
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-slate-900">
                      {envelope.parkingBreakdown.retailBays}
                    </td>
                  </tr>
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-300">
                    <td className="py-2.5 px-2.5 text-slate-950">
                      Total Project Units &amp; Parking (incl. Hotel/Office &amp; +10% Visitor)
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">100%</td>
                    <td className="py-2.5 px-2.5 text-right font-mono">—</td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                      {envelope.unitMixResult?.totalUnitsPerFloor ?? '—'} res
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                      {schedule.totals.totalUnits}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                      {envelope.parkingCapacityBays} provided
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums">
                      {envelope.requiredParkingBays} req
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Section 05: Floor Stack Schedule */}
          <section className="space-y-2.5">
            <div className="flex items-baseline justify-between border-b border-slate-200 pb-1.5">
              <h2 className="font-display text-base font-bold text-slate-950">
                05. Floor Stack Schedule (Floor-by-Floor)
              </h2>
              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                {schedule.totals.floorCount} structural levels · {envelope.floorFormula}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
                    <th className="py-1.5 px-2 text-left font-semibold">Level</th>
                    <th className="py-1.5 px-2 text-left font-semibold">Zone</th>
                    <th className="py-1.5 px-2 text-left font-semibold">Primary Use</th>
                    <th className="py-1.5 px-2 text-right font-semibold">Elev (m)</th>
                    <th className="py-1.5 px-2 text-right font-semibold">GFA (m²)</th>
                    <th className="py-1.5 px-2 text-right font-semibold">NSA (m²)</th>
                    <th className="py-1.5 px-2 text-right font-semibold">BUA (m²)</th>
                    <th className="py-1.5 px-2 text-right font-semibold">Units</th>
                    <th className="py-1.5 px-2 text-right font-semibold">Bays</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {schedule.rows.map((f) => (
                    <tr key={f.levelCode}>
                      <td className="py-1.5 px-2 font-mono font-semibold text-slate-950">
                        {f.levelCode}
                      </td>
                      <td className="py-1.5 px-2 text-slate-600">{f.zone}</td>
                      <td className="py-1.5 px-2 text-slate-800">{f.primaryUse}</td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-slate-600">
                        {f.elevationM.toFixed(1)}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-slate-900">
                        {fmt(f.gfaSqm, 0)}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-slate-700">
                        {fmt(f.nsaSqm, 0)}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-slate-700">
                        {fmt(f.buaSqm, 0)}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-slate-900">
                        {f.totalUnits > 0 ? f.totalUnits : '—'}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-slate-900">
                        {f.parkingBaysProvided > 0 ? f.parkingBaysProvided : '—'}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-300">
                    <td className="py-2 px-2 font-mono text-slate-950" colSpan={4}>
                      TOTAL ({envelope.floorFormula} · {schedule.totals.totalHeightM.toFixed(1)}{' '}
                      m)
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-950">
                      {fmt(schedule.totals.gfaSqm, 0)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-950">
                      {fmt(schedule.totals.nsaSqm, 0)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-950">
                      {fmt(schedule.totals.buaSqm, 0)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-950">
                      {schedule.totals.totalUnits}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-950">
                      {schedule.totals.parkingBaysProvided}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </article>
      </div>
    </div>,
    document.body
  );
}
