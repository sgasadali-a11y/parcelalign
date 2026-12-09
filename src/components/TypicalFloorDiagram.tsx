import { useMemo } from 'react';
import type { PlotSourceData } from '../types/plot';
import { computeAlignedPolygonMeters } from '../utils/massingEngine';
import {
  formatAreaValue,
  UNIT_TYPE_METADATA,
  type AreaUnit,
  type TypicalFloorBlockSpec,
  type UnitMixOptimizationResult,
  type UnitTypeKey,
} from '../utils/unitMixOptimizer';

interface TypicalFloorDiagramProps {
  plot: PlotSourceData;
  rotationDeg: number;
  plotAreaSqm: number;
  optimization: UnitMixOptimizationResult;
  areaUnit: AreaUnit;
  highlightedType: UnitTypeKey | null;
  onHoverType: (key: UnitTypeKey | null) => void;
}

interface PositionedUnitBlock {
  spec: TypicalFloorBlockSpec;
  x: number;
  y: number;
  w: number;
  h: number;
  wing: 'north' | 'south' | 'west' | 'east';
}

const META_BY_KEY = Object.fromEntries(
  UNIT_TYPE_METADATA.map((m) => [m.key, m])
) as Record<UnitTypeKey, (typeof UNIT_TYPE_METADATA)[number]>;

/**
 * Partitions the typical floor's unit blocks cleanly across the 4 perimeter wings
 * surrounding the centered circulation/lift core, proportional to wing capacities
 * and individual unit areas.
 */
function layoutPerimeterUnitBlocks(
  blocks: TypicalFloorBlockSpec[],
  plateBox: { minX: number; minY: number; maxX: number; maxY: number },
  coreBox: { x: number; y: number; w: number; h: number }
): PositionedUnitBlock[] {
  if (blocks.length === 0) return [];

  const plateW = plateBox.maxX - plateBox.minX;
  const plateH = plateBox.maxY - plateBox.minY;

  // Define 4 non-overlapping perimeter bands around the central core:
  // North & South span full width; West & East occupy the side corridors flanking the core.
  const northRect = {
    x: plateBox.minX,
    y: plateBox.minY,
    w: plateW,
    h: Math.max(8, coreBox.y - plateBox.minY),
  };
  const southRect = {
    x: plateBox.minX,
    y: coreBox.y + coreBox.h,
    w: plateW,
    h: Math.max(8, plateBox.maxY - (coreBox.y + coreBox.h)),
  };
  const westRect = {
    x: plateBox.minX,
    y: coreBox.y,
    w: Math.max(8, coreBox.x - plateBox.minX),
    h: coreBox.h,
  };
  const eastRect = {
    x: coreBox.x + coreBox.w,
    y: coreBox.y,
    w: Math.max(8, plateBox.maxX - (coreBox.x + coreBox.w)),
    h: coreBox.h,
  };

  type WingId = 'north' | 'south' | 'west' | 'east';
  const wings: Array<{
    id: WingId;
    rect: { x: number; y: number; w: number; h: number };
    area: number;
    horizontal: boolean;
    assigned: TypicalFloorBlockSpec[];
    assignedWeight: number;
  }> = [
    { id: 'north', rect: northRect, area: northRect.w * northRect.h, horizontal: true, assigned: [], assignedWeight: 0 },
    { id: 'south', rect: southRect, area: southRect.w * southRect.h, horizontal: true, assigned: [], assignedWeight: 0 },
    { id: 'west', rect: westRect, area: westRect.w * westRect.h, horizontal: false, assigned: [], assignedWeight: 0 },
    { id: 'east', rect: eastRect, area: eastRect.w * eastRect.h, horizontal: false, assigned: [], assignedWeight: 0 },
  ];

  // If only 1-3 units fit on a very small floor plate, place them across North/South cleanly
  const totalWingArea = wings.reduce((s, w) => s + w.area, 0);
  const totalBlockWeight = blocks.reduce((s, b) => s + b.weight, 0);

  // Greedy capacity-balanced assignment: place each unit into the wing with lowest load/capacity ratio
  for (const block of blocks) {
    let bestWing = wings[0];
    let bestRatio = Infinity;
    for (const wing of wings) {
      const targetCapacity = (wing.area / Math.max(1, totalWingArea)) * totalBlockWeight;
      const ratio = (wing.assignedWeight + block.weight * 0.5) / Math.max(1, targetCapacity);
      if (ratio < bestRatio) {
        bestRatio = ratio;
        bestWing = wing;
      }
    }
    bestWing.assigned.push(block);
    bestWing.assignedWeight += block.weight;
  }

  // If West or East received 0 units (e.g., few large units), expand North/South seamlessly
  // so no dead unassigned strip appears on the schematic.
  const westEmpty = wings[2].assigned.length === 0;
  const eastEmpty = wings[3].assigned.length === 0;
  if (westEmpty && eastEmpty) {
    const midY = coreBox.y + coreBox.h / 2;
    wings[0].rect = { x: plateBox.minX, y: plateBox.minY, w: plateW, h: midY - plateBox.minY };
    wings[1].rect = { x: plateBox.minX, y: midY, w: plateW, h: plateBox.maxY - midY };
  } else {
    // Expand any empty side wing's vertical space into North/South slightly or keep clean corridor
    if (westEmpty && wings[0].assigned.length > 0) {
      wings[0].rect.h = coreBox.y - plateBox.minY;
    }
    if (eastEmpty && wings[1].assigned.length > 0) {
      wings[1].rect.h = plateBox.maxY - (coreBox.y + coreBox.h);
    }
  }

  const placed: PositionedUnitBlock[] = [];
  for (const wing of wings) {
    if (wing.assigned.length === 0) continue;
    const sumW = wing.assigned.reduce((s, b) => s + b.weight, 0);
    let cursor = wing.horizontal ? wing.rect.x : wing.rect.y;
    const span = wing.horizontal ? wing.rect.w : wing.rect.h;

    for (const spec of wing.assigned) {
      const frac = spec.weight / Math.max(1, sumW);
      const seg = span * frac;
      if (wing.horizontal) {
        placed.push({
          spec,
          x: cursor,
          y: wing.rect.y,
          w: seg,
          h: wing.rect.h,
          wing: wing.id,
        });
      } else {
        placed.push({
          spec,
          x: wing.rect.x,
          y: cursor,
          w: wing.rect.w,
          h: seg,
          wing: wing.id,
        });
      }
      cursor += seg;
    }
  }

  return placed;
}

export function TypicalFloorDiagram({
  plot,
  rotationDeg,
  plotAreaSqm,
  optimization,
  areaUnit,
  highlightedType,
  onHoverType,
}: TypicalFloorDiagramProps) {
  const diagram = useMemo(() => {
    const aligned = computeAlignedPolygonMeters(plot, rotationDeg);
    const towerLinearScale = Math.sqrt(
      Math.max(0.15, Math.min(1, optimization.typicalFloorGrossSqm / Math.max(1, plotAreaSqm)))
    );

    const cxM =
      aligned.points.reduce((s, v) => s + v.x, 0) / Math.max(1, aligned.points.length);
    const cyM =
      aligned.points.reduce((s, v) => s + v.y, 0) / Math.max(1, aligned.points.length);

    const towerVerticesM = aligned.points.map((v) => ({
      x: cxM + (v.x - cxM) * towerLinearScale,
      y: cyM + (v.y - cyM) * towerLinearScale,
    }));

    const minXM = Math.min(...towerVerticesM.map((v) => v.x));
    const maxXM = Math.max(...towerVerticesM.map((v) => v.x));
    const minYM = Math.min(...towerVerticesM.map((v) => v.y));
    const maxYM = Math.max(...towerVerticesM.map((v) => v.y));
    const spanXM = Math.max(1, maxXM - minXM);
    const spanYM = Math.max(1, maxYM - minYM);

    const svgW = 560;
    const svgH = 420;
    const padX = 72;
    const padY = 58;
    const scale = Math.min((svgW - padX * 2) / spanXM, (svgH - padY * 2) / spanYM);
    const drawW = spanXM * scale;
    const drawH = spanYM * scale;
    const offsetX = (svgW - drawW) / 2;
    const offsetY = (svgH - drawH) / 2 + 6;

    const svgPts = towerVerticesM.map((v) => ({
      x: offsetX + (v.x - minXM) * scale,
      y: offsetY + (v.y - minYM) * scale,
    }));

    const polyPointsAttr = svgPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const plateBox = {
      minX: offsetX,
      minY: offsetY,
      maxX: offsetX + drawW,
      maxY: offsetY + drawH,
    };

    // Size central core rectangle to exact area percentage (coreAreaPct%) of the plate area
    const coreLinearRatio = Math.sqrt(
      Math.max(0.1, Math.min(0.32, optimization.coreAreaPct / 100))
    );
    const coreW = drawW * coreLinearRatio;
    const coreH = drawH * coreLinearRatio;
    const coreBox = {
      x: offsetX + (drawW - coreW) / 2,
      y: offsetY + (drawH - coreH) / 2,
      w: coreW,
      h: coreH,
    };

    const blocks = layoutPerimeterUnitBlocks(
      optimization.typicalFloorBlocks,
      plateBox,
      coreBox
    );

    return {
      svgW,
      svgH,
      polyPointsAttr,
      plateBox,
      coreBox,
      blocks,
      spanXM,
      spanYM,
    };
  }, [plot, rotationDeg, plotAreaSqm, optimization]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#17202a]">
            Typical Tower Floor Diagram
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Proportional sellable units surrounding {optimization.coreAreaPct}% central lift &amp; stair core
          </p>
        </div>
        <div className="text-right font-mono text-xs tabular-nums text-[#17202a] shrink-0">
          <div className="font-semibold">
            {formatAreaValue(optimization.typicalFloorGrossSqm, areaUnit, 0)} plate
          </div>
          <div className="text-[11px] text-slate-500">
            {optimization.totalUnitsPerFloor} units / floor
          </div>
        </div>
      </div>

      {/* Daylight Architectural Drafting Sheet SVG */}
      <div className="relative flex-1 min-h-[340px] rounded-xl bg-[#f8fafc] border border-slate-200 overflow-hidden flex items-center justify-center">
        <svg
          viewBox={`0 0 ${diagram.svgW} ${diagram.svgH}`}
          className="w-full h-full max-h-[430px] select-none"
          role="img"
          aria-label={`Typical tower floor schematic showing ${optimization.coreAreaPct}% core and ${optimization.totalUnitsPerFloor} proportional apartment blocks`}
        >
          <defs>
            {/* Subtle architectural drafting grid */}
            <pattern id="unitmix-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="rgba(15, 23, 42, 0.06)"
                strokeWidth="1"
              />
            </pattern>
            {/* Diagonal architectural hatch for central non-sellable core */}
            <pattern
              id="unitmix-core-hatch"
              width="8"
              height="8"
              patternTransform="rotate(45)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="8"
                stroke="rgba(51, 65, 85, 0.24)"
                strokeWidth="1.2"
              />
            </pattern>
            {/* Exact aligned tower plate polygon clip path */}
            <clipPath id="unitmix-tower-clip">
              <polygon points={diagram.polyPointsAttr} />
            </clipPath>
          </defs>

          {/* Drafting Grid Background */}
          <rect width={diagram.svgW} height={diagram.svgH} fill="url(#unitmix-grid)" />

          {/* Top horizontal dimension line */}
          <line
            x1={diagram.plateBox.minX}
            y1={diagram.plateBox.minY - 20}
            x2={diagram.plateBox.maxX}
            y2={diagram.plateBox.minY - 20}
            stroke="rgba(71, 85, 105, 0.45)"
            strokeWidth="1"
          />
          <line
            x1={diagram.plateBox.minX}
            y1={diagram.plateBox.minY - 25}
            x2={diagram.plateBox.minX}
            y2={diagram.plateBox.minY - 15}
            stroke="#475569"
            strokeWidth="1"
          />
          <line
            x1={diagram.plateBox.maxX}
            y1={diagram.plateBox.minY - 25}
            x2={diagram.plateBox.maxX}
            y2={diagram.plateBox.minY - 15}
            stroke="#475569"
            strokeWidth="1"
          />
          <text
            x={(diagram.plateBox.minX + diagram.plateBox.maxX) / 2}
            y={diagram.plateBox.minY - 26}
            textAnchor="middle"
            fill="#475569"
            fontSize="11"
            fontFamily="JetBrains Mono, monospace"
          >
            {diagram.spanXM.toFixed(1)} m TOWER WIDTH
          </text>

          {/* Left vertical dimension line */}
          <line
            x1={diagram.plateBox.minX - 22}
            y1={diagram.plateBox.minY}
            x2={diagram.plateBox.minX - 22}
            y2={diagram.plateBox.maxY}
            stroke="rgba(71, 85, 105, 0.45)"
            strokeWidth="1"
          />
          <line
            x1={diagram.plateBox.minX - 27}
            y1={diagram.plateBox.minY}
            x2={diagram.plateBox.minX - 17}
            y2={diagram.plateBox.minY}
            stroke="#475569"
            strokeWidth="1"
          />
          <line
            x1={diagram.plateBox.minX - 27}
            y1={diagram.plateBox.maxY}
            x2={diagram.plateBox.minX - 17}
            y2={diagram.plateBox.maxY}
            stroke="#475569"
            strokeWidth="1"
          />
          <text
            x={diagram.plateBox.minX - 30}
            y={(diagram.plateBox.minY + diagram.plateBox.maxY) / 2}
            textAnchor="middle"
            fill="#475569"
            fontSize="11"
            fontFamily="JetBrains Mono, monospace"
            transform={`rotate(-90 ${diagram.plateBox.minX - 30} ${(diagram.plateBox.minY + diagram.plateBox.maxY) / 2})`}
          >
            {diagram.spanYM.toFixed(1)} m DEPTH
          </text>

          {/* North indicator in top-right */}
          <g transform={`translate(${diagram.svgW - 42}, 34)`}>
            <circle cx="0" cy="0" r="14" fill="#ffffff" stroke="rgba(71,85,105,0.35)" strokeWidth="1" />
            <polygon points="0,-10 3.5,2 0,-1 -3.5,2" fill="#1d5b8a" />
            <text
              x="0"
              y="10"
              textAnchor="middle"
              fill="#475569"
              fontSize="8"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              N
            </text>
          </g>

          {/* Clipped Sellable Unit Blocks inside real chamfered Tower Plate */}
          <g clipPath="url(#unitmix-tower-clip)">
            {/* Base slab fill */}
            <polygon points={diagram.polyPointsAttr} fill="#ffffff" />

            {diagram.blocks.map((block) => {
              const meta = META_BY_KEY[block.spec.typeKey];
              const isDimmed =
                highlightedType !== null && highlightedType !== block.spec.typeKey;
              const isActive = highlightedType === block.spec.typeKey;
              const showAreaText = block.w >= 54 && block.h >= 34;
              const showShortLabel = block.w >= 32 && block.h >= 20;

              return (
                <g
                  key={block.spec.id}
                  onMouseEnter={() => onHoverType(block.spec.typeKey)}
                  onMouseLeave={() => onHoverType(null)}
                  className="cursor-pointer transition-opacity duration-150"
                  style={{ opacity: isDimmed ? 0.35 : 1 }}
                >
                  <rect
                    x={block.x + 1.2}
                    y={block.y + 1.2}
                    width={Math.max(1, block.w - 2.4)}
                    height={Math.max(1, block.h - 2.4)}
                    fill={meta.fillHex}
                    stroke={isActive ? '#17202a' : meta.strokeHex}
                    strokeWidth={isActive ? 2.2 : 1.25}
                    rx="2"
                  />
                  {showShortLabel && (
                    <text
                      x={block.x + block.w / 2}
                      y={block.y + block.h / 2 + (showAreaText ? -3 : 3.5)}
                      textAnchor="middle"
                      fill="#17202a"
                      fontSize={block.w < 48 ? '9.5' : '11'}
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {block.spec.shortLabel}
                    </text>
                  )}
                  {showAreaText && (
                    <text
                      x={block.x + block.w / 2}
                      y={block.y + block.h / 2 + 11}
                      textAnchor="middle"
                      fill="#475569"
                      fontSize="9.5"
                      fontWeight="500"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {areaUnit === 'sqft'
                        ? `${Math.round(block.spec.areaSqm * 10.7639)} ft²`
                        : `${Math.round(block.spec.areaSqm)} m²`}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Corridor Ring Buffer + Central Non-Sellable Core (Lifts, Fire Stairs, Circulation) */}
            <rect
              x={diagram.coreBox.x - 5}
              y={diagram.coreBox.y - 5}
              width={diagram.coreBox.w + 10}
              height={diagram.coreBox.h + 10}
              fill="rgba(241, 245, 249, 0.95)"
              stroke="#94a3b8"
              strokeWidth="1"
              strokeDasharray="3 2"
              rx="3"
            />
            <rect
              x={diagram.coreBox.x}
              y={diagram.coreBox.y}
              width={diagram.coreBox.w}
              height={diagram.coreBox.h}
              fill="#e2e8f0"
              stroke="#475569"
              strokeWidth="1.5"
              rx="2"
            />
            <rect
              x={diagram.coreBox.x}
              y={diagram.coreBox.y}
              width={diagram.coreBox.w}
              height={diagram.coreBox.h}
              fill="url(#unitmix-core-hatch)"
              rx="2"
            />

            {/* Schematic twin lift shafts & fire stair detail inside Core */}
            {diagram.coreBox.w >= 64 && diagram.coreBox.h >= 54 && (
              <g opacity="0.6">
                <rect
                  x={diagram.coreBox.x + 8}
                  y={diagram.coreBox.y + 8}
                  width={16}
                  height={16}
                  fill="none"
                  stroke="#334155"
                  strokeWidth="1"
                />
                <line
                  x1={diagram.coreBox.x + 8}
                  y1={diagram.coreBox.y + 8}
                  x2={diagram.coreBox.x + 24}
                  y2={diagram.coreBox.y + 24}
                  stroke="#334155"
                  strokeWidth="0.8"
                />
                <rect
                  x={diagram.coreBox.x + 28}
                  y={diagram.coreBox.y + 8}
                  width={16}
                  height={16}
                  fill="none"
                  stroke="#334155"
                  strokeWidth="1"
                />
                <line
                  x1={diagram.coreBox.x + 28}
                  y1={diagram.coreBox.y + 8}
                  x2={diagram.coreBox.x + 44}
                  y2={diagram.coreBox.y + 24}
                  stroke="#334155"
                  strokeWidth="0.8"
                />
                {/* Fire stair treads on right edge of core */}
                {[0, 4, 8, 12, 16].map((dy) => (
                  <line
                    key={dy}
                    x1={diagram.coreBox.x + diagram.coreBox.w - 22}
                    y1={diagram.coreBox.y + 8 + dy}
                    x2={diagram.coreBox.x + diagram.coreBox.w - 8}
                    y2={diagram.coreBox.y + 8 + dy}
                    stroke="#334155"
                    strokeWidth="0.9"
                  />
                ))}
              </g>
            )}

            {/* Central Core Label */}
            <rect
              x={diagram.coreBox.x + diagram.coreBox.w / 2 - 48}
              y={diagram.coreBox.y + diagram.coreBox.h / 2 - 12}
              width="96"
              height="32"
              rx="3"
              fill="rgba(255, 255, 255, 0.94)"
              stroke="#cbd5e1"
              strokeWidth="0.9"
            />
            <text
              x={diagram.coreBox.x + diagram.coreBox.w / 2}
              y={diagram.coreBox.y + diagram.coreBox.h / 2 + 1}
              textAnchor="middle"
              fill="#334155"
              fontSize="10"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              CORE · {optimization.coreAreaPct}%
            </text>
            <text
              x={diagram.coreBox.x + diagram.coreBox.w / 2}
              y={diagram.coreBox.y + diagram.coreBox.h / 2 + 14}
              textAnchor="middle"
              fill="#475569"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              {formatAreaValue(optimization.coreAreaSqm, areaUnit, 0)}
            </text>
          </g>

          {/* Crisp Tower Facade Structural Perimeter Outline */}
          <polygon
            points={diagram.polyPointsAttr}
            fill="none"
            stroke="#17202a"
            strokeWidth="2"
          />
        </svg>
      </div>

      {/* Unboxed Architectural Legend & Efficiency Readout */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 border border-slate-500" />
            <span>Core &amp; Lifts ({optimization.coreAreaPct}%)</span>
          </span>
          {UNIT_TYPE_METADATA.map((meta) => (
            <button
              key={meta.key}
              type="button"
              onMouseEnter={() => onHoverType(meta.key)}
              onMouseLeave={() => onHoverType(null)}
              className="inline-flex items-center gap-1.5 hover:text-[#17202a] transition-colors cursor-pointer"
            >
              <span
                className="w-2.5 h-2.5 rounded-xs border"
                style={{ backgroundColor: meta.fillHex, borderColor: meta.strokeHex }}
              />
              <span>{meta.shortLabel}</span>
            </button>
          ))}
        </div>
        <div className="font-mono text-[11px] tabular-nums text-slate-600 font-medium">
          Sellable {optimization.sellableEfficiencyPct}% ({formatAreaValue(optimization.sellableFloorAreaSqm, areaUnit, 0)}) · Plate Fit {optimization.floorPlateUtilizationPct.toFixed(0)}%
        </div>
      </div>
    </div>
  );
}
