/**
 * Design direction: Instrument Panel / Midnight Graphite.
 * Keep the plotting field dominant, use amber/mint/red as semantic channels,
 * and preserve monospaced rhythm for all plotted numeric data.
 */
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ClipboardPaste, Eraser, Info, Play, RotateCcw, Search } from "lucide-react";

const SAMPLE = `979
063
395
603
626
481
598
116
690
593
504
503
336
041
867
606
662
665
962
044
221
863
843
209`;

const ROW_HEIGHT = 48;
const CHANNELS = [
  { key: "hundreds", label: "Hundreds", short: "H", className: "channel-amber", color: "#ffff00" },
  { key: "tens", label: "Tens", short: "T", className: "channel-mint", color: "#00ff00" },
  { key: "units", label: "Units", short: "U", className: "channel-red", color: "#ff0000" },
] as const;

type ParsedRow = { value: string; digits: number[] };
const GAP_ONE_COLOR = "#ffff00";
const GAP_RULES = [
  { gap: 1, color: "#ffff00", name: "Yellow", pairs: ["02","13","24","35","46","57","68","79","80"] },
  { gap: 2, color: "#00ff00", name: "Green", pairs: ["03","14","25","36","47","58","69","70"] },
  { gap: 3, color: "#ff0000", name: "Red", pairs: ["04","15","26","37","48","50"] },
  { gap: 4, color: "#0080ff", name: "Blue", pairs: ["05","16","27","38","49"] },
  { gap: 5, color: "#ff00ff", name: "Pink", pairs: ["06","17","28","39","40"] },
  { gap: 6, color: "#8a2be2", name: "Royal Purple", pairs: ["07","18","29","30"] },
  { gap: 7, color: "#a0522d", name: "Brown", pairs: ["08","19","20"] },
  { gap: 8, color: "#2ee7ef", name: "Cyan / Turquoise", pairs: ["09","10"] },
] as const;

/*
 * Pair strings follow the 0 → 1 → ... → 9 → END 0 cycle direction.
 * Both orientations are checked. Thus 800 can match 08 (Gap 7) and
 * 80 (Gap 1) at the same time, and both colors remain visible.
 */
function getGapMarks(digits: number[]) {
  const marks = new Map<number, string[]>();
  if (digits.length !== 3) return marks;

  // Keep the actual pair direction: START 0 is cycle position 0,
  // while END 0 is cycle position 10. They are not interchangeable.
  const distinctDigits = [...new Set(digits)];
  if (distinctDigits.length !== 2) return marks;
  const presentDigits = new Set(distinctDigits);

  const add = (cycleIndex: number, color: string) => {
    const colors = marks.get(cycleIndex) ?? [];
    if (!colors.includes(color)) marks.set(cycleIndex, [...colors, color]);
  };

  for (const rule of GAP_RULES) {
    for (const pair of rule.pairs) {
      const from = Number(pair[0]);
      const to = Number(pair[1]);

      if (!presentDigits.has(from) || !presentDigits.has(to) || from === to) continue;

      const startPosition = from === 0 ? 0 : from;
      const endPosition = to === 0 ? 10 : to;

      if (startPosition >= endPosition) continue;

      for (let cyclePosition = startPosition + 1; cyclePosition < endPosition; cyclePosition++) {
        add(cyclePosition, rule.color);
      }
    }
  }

  return marks;
}

type DistinctGapMark = { span: number; frameColors: string[]; stripeColors: string[] };
function getDistinctDigitMarks(digits: number[], rowValue: string) {
  const marks = new Map<number, DistinctGapMark>();
  const stars = new Set<number>();
  const whiteStars = new Set<number>();
  const redStars = new Set<number>();
  if (digits.length !== 3) return { marks, stars, whiteStars, redStars };

  const uniqueDigitCount = new Set(digits).size;
  if (uniqueDigitCount === 2) {
    // Exactly two digits match: place a red star in the next free cycle
    // position after the largest digit (e.g. 112 -> position 3).
    redStars.add(Math.max(...digits) + 1);
    return { marks, stars, whiteStars, redStars };
  }
  if (uniqueDigitCount !== 3) return { marks, stars, whiteStars, redStars };

  const cycleDistance = (from: number, to: number) => (to - from + 10) % 10;
  const interiorStart = (from: number) => from === 0 ? 1 : from + 1;
  const colorForGap = (gap: number) => GAP_RULES.find((rule) => rule.gap === gap)?.color;

  const addStripe = (column: number, color: string) => {
    const current = marks.get(column);
    if (current && !current.stripeColors.includes(color)) {
      current.stripeColors = [...current.stripeColors, color];
    }
  };

  const addSegment = (from: number, to: number, totalColors: string[] = []) => {
    const distance = to === 10 ? 10 - from : cycleDistance(from, to);
    const gap = distance - 1;
    if (gap === 0) {
      const secondPosition = to === 10 ? 10 : to;
      stars.add(secondPosition < 10 ? secondPosition + 1 : 0);
      return false;
    }

    const frameColor = colorForGap(gap);
    if (!frameColor) return false;
    const startColumn = interiorStart(from);
    const current = marks.get(startColumn) ?? { span: gap, frameColors: [], stripeColors: [] };
    if (!current.frameColors.includes(frameColor)) current.frameColors = [...current.frameColors, frameColor];
    totalColors.forEach((color) => {
      if (!current.stripeColors.includes(color)) current.stripeColors = [...current.stripeColors, color];
    });
    marks.set(startColumn, current);
    return true;
  };

  const zeroCount = digits.filter((digit) => digit === 0).length;
  if (zeroCount === 1) {
    // A zero-containing three-distinct-digit number is shown in both
    // interpretations: START-0→largest and smallest→END-0.
    const [a, b] = digits.filter((digit) => digit !== 0).sort((left, right) => left - right);
    const leadingTotalColor = colorForGap(b - 1);
    const trailingTotalColor = colorForGap(9 - a);
    const pairedVerticalColors = [leadingTotalColor, trailingTotalColor].filter(
      (color): color is string => Boolean(color)
    );

    // Preserve each original gap as its own square border. Both full-color
    // verticals sit side-by-side at the center of every existing gap border,
    // including the START-0 and END-0 segments. A zero-gap pair remains a star.
    const zeroSegments = [[0, a], [a, b], [b, 10]] as const;
    zeroSegments.forEach(([from, to]) => addSegment(from, to, pairedVerticalColors));
  } else {
    // For three non-zero distinct digits, use the two adjacent gaps in
    // ascending digit order; the smallest-to-largest gap sets the stripe.
    const [first, middle, last] = [...digits].sort((left, right) => left - right);
    const totalColor = colorForGap(last - first - 1);
    const verticalColors = totalColor ? [totalColor] : [];
    addSegment(first, middle, verticalColors);
    addSegment(middle, last, verticalColors);
  }

  // Three consecutive digits use one white star. 012 and 890 are
  // interpreted on the full 0→0 cycle, so their outer zero segments
  // still retain their independently calculated gap frames and stripes.
  const consecutiveStarPositions: Record<string, number> = {
    "123": 4, "234": 5, "345": 6, "456": 7, "567": 8,
    "678": 9, "789": 10, "089": 0, "012": 3,
  };
  const normalizedSeniorDigits = [...rowValue].sort().join("");
  const whiteStarPosition = consecutiveStarPositions[normalizedSeniorDigits];
  if (whiteStarPosition !== undefined) {
    stars.clear();
    whiteStars.add(whiteStarPosition);
  }

  // Preserve the separately specified 130 behavior.
  if (rowValue === "130") {
    stars.add(2);
    const extraColor = colorForGap(2);
    if (extraColor) addStripe(2, extraColor);
  }

  return { marks, stars, whiteStars, redStars };
}
type ColorReadItem = { kind: "diamond" | "stick" | "star"; color: string; key: string };
function getColorReadItems(row: ParsedRow): ColorReadItem[] {
  const digits = row.digits;
  if (digits.length !== 3) return [];
  const unique = [...new Set(digits)];
  const normalizedDigits = [...row.value].sort().join("");
  const isThreeConsecutive = ["012", "123", "234", "345", "456", "567", "678", "789", "089"].includes(normalizedDigits);
  if (isThreeConsecutive) return [{ kind: "star", color: "#ffffff", key: "white-star" }];

  const items: ColorReadItem[] = [];
  const add = (kind: ColorReadItem["kind"], color: string, key: string) => {
    if (!items.some((item) => item.kind === kind && item.color === color && item.key === key)) {
      items.push({ kind, color, key });
    }
  };
  const distinct = getDistinctDigitMarks(digits, row.value);
  const redRepeated = unique.length === 2;

  if (redRepeated) {
    const gapColors = [...getGapMarks(digits).values()].flat();
    GAP_RULES.forEach((rule) => {
      if (gapColors.includes(rule.color)) add("diamond", rule.color, "repeat-gap-" + rule.gap);
    });
    add("star", "#ff0000", "red-star");
  } else {
    // Each square-thick segment is read as its own diamond, in gap-color order.
    const frameColors = [...distinct.marks.values()].flatMap((mark) => mark.frameColors);
    GAP_RULES.forEach((rule) => {
      const count = frameColors.filter((color) => color === rule.color).length;
      for (let i = 0; i < count; i++) add("diamond", rule.color, "frame-" + rule.gap + "-" + i);
    });
    // Vertical full-color stripes are shown as separate vertical sticks.
    const stripeColors = [...new Set([...distinct.marks.values()].flatMap((mark) => mark.stripeColors))];
    GAP_RULES.forEach((rule) => {
      if (stripeColors.includes(rule.color)) add("stick", rule.color, "stripe-" + rule.gap);
    });
    if (distinct.whiteStars.size) add("star", "#ffffff", "white-star");
    else if (distinct.stars.size) add("star", "#0080ff", "blue-star");
  }

  // Senior two-digit pairs (e.g. 56, 78, 89) retain their blue-star marker.
  // A three-digit consecutive senior number is represented only by its white star.
  if (!isThreeConsecutive && digits.some((digit, index) => digits.some((other, otherIndex) => index !== otherIndex && Math.abs(digit - other) === 1))) {
    add("star", "#0080ff", "blue-star");
  }
  return items;
}

type ColorPairFilter = { id: string; label: string; kind: ColorReadItem["kind"]; color: string };
const COLOR_PAIR_FILTERS: ColorPairFilter[] = [
  ...GAP_RULES.map((rule) => ({ id: "diamond-" + rule.gap, label: rule.name + " Diamond", kind: "diamond" as const, color: rule.color })),
  ...GAP_RULES.map((rule) => ({ id: "stick-" + rule.gap, label: rule.name + " Stick", kind: "stick" as const, color: rule.color })),
  { id: "star-blue", label: "Blue Star", kind: "star", color: "#0080ff" },
  { id: "star-red", label: "Red Star", kind: "star", color: "#ff0000" },
  { id: "star-white", label: "White Star", kind: "star", color: "#ffffff" },
];

function getNumbersForColorFilters(filters: ColorPairFilter[]) {
  if (!filters.length) return [];
  const matches: string[] = [];
  for (let value = 0; value <= 999; value++) {
    const number = String(value).padStart(3, "0");
    const row = { value: number, digits: number.split("").map(Number) };
    const items = getColorReadItems(row);
    // AND logic: every selected Color Pair must be present in this number.
    if (filters.every((filter) => items.some((item) => item.kind === filter.kind && item.color === filter.color))) {
      matches.push(number);
    }
  }
  return matches;
}

function ColorCycleTable({ rows }: { rows: ParsedRow[] }) {
  const cycle = [0,1,2,3,4,5,6,7,8,9,0];
  const positionColors = ["#ffff00", "#00ff00", "#ff0000"];
  const gapMarksByRow = rows.map((row) => getGapMarks(row.digits));
  const distinctMarksByRow = rows.map((row) => getDistinctDigitMarks(row.digits, row.value));

  return (
    <div className="plot-card color-cycle-card">
      <div className="plot-topline">
        <span>0 TO 0 COLOR CYCLE</span>
        <span className="axis-label">START 0 → 1 → ... → 9 → END 0</span>
        <span>11 POSITIONS PER ROW</span>
        <span className="color-read-heading">COLOR READ</span>
      </div>

      <div className="color-cycle-scroll">
        <div className="color-cycle-grid">
          {rows.length > 0 ? rows.map((row, rowIndex) => (
            <div className="color-cycle-row" key={"color-cycle-row-" + rowIndex}>
              <div className="color-cycle-row-label">
                <strong>ROW {String(rowIndex + 1).padStart(2, "0")}</strong>
                <small>{row.value}</small>
              </div>

              {cycle.map((digit, cycleIndex) => {
                const channels = row.digits.flatMap((value, position) =>
                  value === digit ? [positionColors[position]] : []
                );
                const gapColors = gapMarksByRow[rowIndex].get(cycleIndex) ?? [];
                const isGapFill = channels.length === 0 && gapColors.length > 0;
                const distinctMark = distinctMarksByRow[rowIndex].marks.get(cycleIndex);
                const isDistinctGap = Boolean(distinctMark);
                const hasZeroGapStar = distinctMarksByRow[rowIndex].stars.has(cycleIndex);
                const hasWhiteConsecutiveStar = distinctMarksByRow[rowIndex].whiteStars.has(cycleIndex);
                const hasRedRepeatedStar = distinctMarksByRow[rowIndex].redStars.has(cycleIndex);

                return (
                  <div
                    key={"color-cycle-cell-" + rowIndex + "-" + cycleIndex}
                    className={"color-cycle-cell" + (channels.length ? " has-cycle-color" : "") + (isGapFill ? " has-gap-fill" : "") + (isDistinctGap ? " has-distinct-gap" : "") + (hasZeroGapStar ? " has-zero-gap-star" : "") + (hasRedRepeatedStar ? " has-red-repeated-star" : "")} data-gap-color={isGapFill ? gapColors.join(",") : undefined}
                    style={isGapFill ? {
                      // Exact color is applied to the cell itself, not a pseudo-element or inherited class.
                      backgroundColor: gapColors.length === 1 ? gapColors[0] : "transparent",
                      boxShadow: "none",
                      filter: "none",
                      opacity: 1,
                      backgroundImage: gapColors.length > 1
                        ? `conic-gradient(${gapColors.map((color, index) => {
                            const start = (index / gapColors.length) * 100;
                            const end = ((index + 1) / gapColors.length) * 100;
                            return `${color} ${start}% ${end}%`;
                          }).join(", ")})`
                        : "none",
                      backgroundRepeat: "no-repeat",
                      backgroundSize: "100% 100%",
                    } : undefined}
                    title={channels.length
                      ? "Cycle position: " + channels.length + " color ring(s)"
                      : isGapFill
                        ? "Full gap color"
                        : isDistinctGap
                          ? "Square gap strip with vertical gap-color stripe"
                          : hasZeroGapStar
                            ? "Zero gap: blue full star"
                            : cycleIndex === 0
                              ? "Start 0"
                              : cycleIndex === 10
                                ? "End 0"
                                : "Cycle digit"}
                  >
                    {isGapFill ? null : (
                      <span className="color-cycle-digit-wrap">
                        {channels.length > 0 && (
                          <svg className="color-cycle-ring" viewBox="0 0 40 40" aria-hidden="true">
                            {channels.map((color, index) => (
                              <circle
                                key={color + "-" + index}
                                cx="20"
                                cy="20"
                                r="15"
                                fill="none"
                                stroke={color}
                                strokeWidth="5"
                                strokeLinecap="butt"
                                strokeDasharray={`${(2 * Math.PI * 15) / channels.length} ${2 * Math.PI * 15}`}
                                strokeDashoffset={-index * ((2 * Math.PI * 15) / channels.length)}
                                transform="rotate(-90 20 20)"
                                style={{ filter: `drop-shadow(0 0 4px ${color}) drop-shadow(0 0 7px ${color})` }}
                              />
                            ))}
                          </svg>
                        )}
                        <span className="color-cycle-digit">{digit}</span>
                      </span>
                    )}
                    {distinctMark && (
                      <span
                        className="distinct-gap-decoration"
                        aria-hidden="true"
                        style={{ width: `${distinctMark.span * 100}%` }}
                      >
                        {distinctMark.frameColors.map((color, index) => (
                          <span
                            key={"frame-" + color + "-" + index}
                            className={`distinct-gap-frame${color.toLowerCase() === GAP_ONE_COLOR ? " gap-one-frame" : ""}`}
                            style={{
                              borderColor: color.toLowerCase() === GAP_ONE_COLOR ? GAP_ONE_COLOR : color,
                              borderStyle: "solid",
                              backgroundColor: "transparent",
                              backgroundImage: "none",
                              opacity: 1,
                              filter: "none",
                              mixBlendMode: "normal",
                              boxShadow: "none",
                            }}
                          />
                        ))}
                        {distinctMark.stripeColors.map((color, index) => {
                          const offset = 50 + (index - (distinctMark.stripeColors.length - 1) / 2) * 12;
                          return (
                            <span
                              key={"stripe-" + color + "-" + index}
                              className="distinct-gap-stripe"
                              style={{
                                left: `${offset}%`,
                                backgroundColor: color,
                                opacity: 1,
                                filter: "none",
                                boxShadow: "none",
                              }}
                            />
                          );
                        })}
                      </span>
                    )}
                    {hasZeroGapStar && <span className="zero-gap-star" aria-hidden="true">★</span>}
                    {hasWhiteConsecutiveStar && <span className="white-consecutive-star" aria-hidden="true">★</span>}
                    {hasRedRepeatedStar && <span className="red-repeated-star" aria-hidden="true">★</span>}
                  </div>
                );
              })}
              <div className="color-read-cell" aria-label={`Color read for ${row.value}`}>
                {getColorReadItems(row).map((item) => item.kind === "diamond" ? (
                  <span key={item.key} className="color-read-diamond" style={{ color: item.color, borderColor: item.color }} aria-label="diamond color" />
                ) : item.kind === "stick" ? (
                  <span key={item.key} className="color-read-stick" style={{ backgroundColor: item.color }} aria-label="vertical color stick" />
                ) : (
                  <span key={item.key} className="color-read-star" style={{ color: item.color, WebkitTextStroke: item.color === "#ffffff" ? "1px #ffffff" : "1px #0080ff" }} aria-label={item.color === "#ffffff" ? "white star" : item.color === "#ff0000" ? "red star" : "blue star"}>★</span>
                ))}
              </div>
            </div>
          )) : (
            <div className="color-cycle-empty">
              Paste three-digit rows to show one complete 0-to-0 cycle on every row.
            </div>
          )}
        </div>
      </div>

      <div className="color-cycle-legend">
        <span><i className="h-yellow-swatch" style={{backgroundColor:"#ffff00", color:"#ffff00"}}/>H Yellow</span>
        <span><i style={{backgroundColor:"#00ff00", color:"#00ff00"}}/>T Green</span>
        <span><i style={{backgroundColor:"#ff0000", color:"#ff0000"}}/>U Red</span>
        {GAP_RULES.map((rule) => (
          <span key={rule.gap}><i className={rule.gap === 1 ? "gap-one-yellow" : ""} style={{backgroundColor:rule.color, color:rule.color}}/>Gap {rule.gap} · {rule.name}</span>
        ))}
      </div>

      <div className="plot-footer">
        <span>Rows: <strong>{rows.length}</strong></span>
        <span>Cycle positions per row: <strong>11</strong></span>
        <span>Color methods: <strong>Repeated + 3 distinct digits</strong></span>
      </div>
    </div>
  );
}

function parseRows(value: string) {
  const tokens = value.trim() ? value.trim().split(/\s+/) : [];
  const rows: ParsedRow[] = [];
  const invalid: string[] = [];
  tokens.forEach((token) => {
    if (/^\d{3}$/.test(token)) rows.push({ value: token, digits: token.split("").map(Number) });
    else invalid.push(token);
  });
  return { rows, invalid };
}

function GridRow({ row, index }: { row: ParsedRow; index: number }) {
  return (
    <div className="digit-row" style={{ height: ROW_HEIGHT }}>
      <div className="row-index">{String(index + 1).padStart(2, "0")}</div>
      <div className="digit-cells">
        {Array.from({ length: 10 }, (_, digit) => {
          const positions = row.digits.reduce<number[]>((matches, value, index) => value === digit ? [...matches, index] : matches, []);
          const isHundreds = positions.includes(0);
          const isTens = positions.includes(1);
          const isUnits = positions.includes(2);
          const isRepeated = positions.length > 1;
          return (
            <div key={digit} className="digit-cell">
              <span
                className={`digit-glyph ${isHundreds ? "is-amber" : ""} ${isTens ? "is-mint" : ""} ${isUnits ? "is-red" : ""} ${isRepeated ? "is-repeated" : ""} ${positions.length === 3 ? "is-triple" : ""}`}
                style={{
                  color: isHundreds ? "#ffff00" : isTens ? "#00ff00" : isUnits ? "#ff0000" : undefined,
                  borderColor: isHundreds ? "#ffff00" : isTens ? "#00ff00" : isUnits ? "#ff0000" : "transparent",
                  boxShadow: isHundreds ? "0 0 14px 3px #ffff00, 0 0 30px 8px #ffff00, inset 0 0 8px #ffff00" : isTens ? "0 0 14px 3px #00ff00, 0 0 30px 8px #00ff00, inset 0 0 8px #00ff00" : isUnits ? "0 0 14px 3px #ff0000, 0 0 30px 8px #ff0000, inset 0 0 8px #ff0000" : "none",
                  textShadow: isHundreds ? "0 0 10px #ffff00, 0 0 22px #ffff00, 0 0 36px #ffff00" : isTens ? "0 0 10px #00ff00, 0 0 22px #00ff00, 0 0 36px #00ff00" : isUnits ? "0 0 10px #ff0000, 0 0 22px #ff0000, 0 0 36px #ff0000" : undefined,
                  filter: isHundreds ? "brightness(3.5) saturate(2)" : isTens ? "brightness(1.8) saturate(1.7)" : isUnits ? "brightness(1.8) saturate(1.7)" : undefined
                }}
              >
                {digit}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ConnectorLayer({ rows, digitIndex, markerId, color }: { rows: ParsedRow[]; digitIndex: number; markerId: string; color: string }) {
  const points = rows.map((row, index) => `${row.digits[digitIndex] * 100 + 50},${index * ROW_HEIGHT + ROW_HEIGHT / 2}`).join(" ");
  if (rows.length < 2) return null;
  return (
    <svg className="connector-layer" viewBox={`0 0 1000 ${rows.length * ROW_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function CombinedCycleTable({ rows }: { rows: ParsedRow[] }) {
  const pointsFor = (digitIndex: number) => rows.map((row, index) => `${row.digits[digitIndex] * 100 + 50},${index * ROW_HEIGHT + ROW_HEIGHT / 2}`).join(" ");
  return (
    <div className="plot-card combined-cycle-card">
      <div className="plot-topline"><span>COMBINED CYCLE TABLE</span><span className="axis-label">HUNDREDS · TENS · UNITS</span><span>ONE GRID / THREE LINES</span></div>
      <div className="combined-cycle-wrap">
        <div className="combined-cycle-canvas" style={{ minHeight: Math.max(rows.length * ROW_HEIGHT + 42, 262) }}>
          <div className="axis-row"><div className="row-index">#</div><div className="axis-cells">{Array.from({ length: 10 }, (_, digit) => <span key={digit}>{digit}</span>)}</div></div>
          {rows.length > 0 ? <div className="combined-rows-layer">
            {rows.map((row, index) => <div className="combined-cycle-row" style={{ height: ROW_HEIGHT }} key={`combined-cycle-${row.value}-${index}`}>
              <div className="row-index">{String(index + 1).padStart(2, "0")}</div>
              <div className="combined-axis-cells">{Array.from({ length: 10 }, (_, digit) => <span key={digit} className="plain-digit">{[0, 1, 2].map((position) => row.digits[position] === digit ? <b key={position} className={position === 0 ? "amber-text" : position === 1 ? "green-text" : "red-text"} style={{ color: position === 0 ? "#ffff00" : position === 1 ? "#00ff00" : "#ff0000", textShadow: `0 0 7px ${position === 0 ? "#ffff00" : position === 1 ? "#00ff00" : "#ff0000"}` }}>{row.digits[position]}</b> : null)}</span>)}</div>
            </div>)}
            {rows.length > 1 && <svg className="combined-connector-layer" viewBox={`0 0 1000 ${rows.length * ROW_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
              <polyline points={pointsFor(0)} fill="none" stroke="#ffff00" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              <polyline points={pointsFor(1)} fill="none" stroke="#00ff00" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              <polyline points={pointsFor(2)} fill="none" stroke="#ff0000" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>}
          </div> : <div className="empty-plot"><Search size={18} /><p>Paste a sequence to join all three cycles.</p><span>Simple lines connect each cycle on one 0—9 grid.</span></div>}
        </div>
      </div>
      <div className="plot-footer"><span>Rows: <strong>{rows.length}</strong></span><span>Connections: <strong>{rows.length > 1 ? `${rows.length - 1} × 3` : "—"}</strong></span><span><strong className="amber-text">H</strong> <strong className="green-text">T</strong> <strong className="red-text">U</strong></span></div>
    </div>
  );
}

export default function Home() {
  const [input, setInput] = useState("");
  const [hasRendered, setHasRendered] = useState(true);
  const [rightSlantEnabled, setRightSlantEnabled] = useState(false);
  const [leftSlantEnabled, setLeftSlantEnabled] = useState(false);
  const [selectedColorPairs, setSelectedColorPairs] = useState<ColorPairFilter[]>([]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const preFilterInputRef = useRef("");
  const toggleColorPair = (filter: ColorPairFilter) => {
    const alreadySelected = selectedColorPairs.some((item) => item.id === filter.id);
    const nextFilters = alreadySelected
      ? selectedColorPairs.filter((item) => item.id !== filter.id)
      : [...selectedColorPairs, filter];
    if (selectedColorPairs.length === 0 && nextFilters.length > 0) preFilterInputRef.current = input;
    setSelectedColorPairs(nextFilters);
    if (nextFilters.length > 0) {
      setInput(getNumbersForColorFilters(nextFilters).join("\\n"));
    } else {
      setInput(preFilterInputRef.current);
    }
    setHasRendered(true);
  };
  const parsed = useMemo(() => parseRows(input), [input]);
  const slantedRows = useMemo(() => {
    if (parsed.rows.length < 3) return [];
    return Array.from({ length: parsed.rows.length - 2 }, (_, index) => {
      const digits = [
        parsed.rows[index].digits[0],
        parsed.rows[index + 1].digits[1],
        parsed.rows[index + 2].digits[2],
      ];
      const value = digits.join("");
      return { value, digits };
    });
  }, [parsed.rows]);
  const leftSlantedRows = useMemo(() => {
    if (parsed.rows.length < 3) return [];
    return Array.from({ length: parsed.rows.length - 2 }, (_, index) => {
      const digits = [
        parsed.rows[index].digits[2],
        parsed.rows[index + 1].digits[1],
        parsed.rows[index + 2].digits[0],
      ];
      const value = digits.join("");
      return { value, digits };
    });
  }, [parsed.rows]);
  const activeRows = rightSlantEnabled
    ? slantedRows
    : leftSlantEnabled
      ? leftSlantedRows
      : parsed.rows;
  const visibleRows = hasRendered ? activeRows : [];

  const renderSequence = () => setHasRendered(true);
  const clearAll = () => {
    setInput("");
    setHasRendered(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  const loadSample = () => {
    setInput(SAMPLE);
    setHasRendered(true);
  };

  return (
    <main className="app-shell">
      <aside className="control-rail">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true"><i /><i /><i /></div>
          <div><div className="brand-name">CYCLE / 03</div><div className="brand-subtitle">unit digit visualizer</div></div>
        </div>

        <div className="rail-intro">
          <p className="eyebrow">Sequence instrument</p>
          <h1>Trace the<br /><em>last digit.</em></h1>
          <p className="intro-copy">Paste three-digit rows to reveal position cycles and the unit-digit path between them.</p>
        </div>

        <section className="input-panel" aria-labelledby="sequence-label">
          <div className="section-heading"><label id="sequence-label" htmlFor="sequence-input">Input sequence</label><span>{(rightSlantEnabled ? slantedRows.length : parsed.rows.length)} rows</span></div>
          <div className="textarea-wrap">
            <ClipboardPaste size={15} aria-hidden="true" />
            <textarea ref={inputRef} id="sequence-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder="979\n063\n395" spellCheck={false} aria-describedby="input-help" />
          </div>
          <p id="input-help" className="helper-text">One three-digit value per line. Leading zeroes are preserved.</p>
          <div className="right-slant-control slant-controls">
            <button
              type="button"
              className={leftSlantEnabled ? "left-slant-button is-active" : "left-slant-button"}
              aria-pressed={leftSlantEnabled}
              onClick={() => {
                setLeftSlantEnabled((enabled) => !enabled);
                setRightSlantEnabled(false);
              }}
              title="Use units from row 1, tens from row 2, and hundreds from row 3; then slide down one row."
            >
              <ArrowLeft size={14} />
              ဘယ်စောင်း
              <span>{leftSlantEnabled ? "ON" : "OFF"}</span>
            </button>
            <button
              type="button"
              className={rightSlantEnabled ? "right-slant-button is-active" : "right-slant-button"}
              aria-pressed={rightSlantEnabled}
              onClick={() => {
                setRightSlantEnabled((enabled) => !enabled);
                setLeftSlantEnabled(false);
              }}
              title="Use hundreds from row 1, tens from row 2, and units from row 3; then slide down one row."
            >
              <ArrowRight size={14} />
              ညာစောင်း
              <span>{rightSlantEnabled ? "ON" : "OFF"}</span>
            </button>
            {(rightSlantEnabled || leftSlantEnabled) && (
              <small className="right-slant-count">
                {(rightSlantEnabled ? slantedRows : leftSlantedRows).length} pairs · 3 rows per pair
              </small>
            )}
          </div>
          {parsed.invalid.length > 0 && <p className="validation-note"><Info size={13} /> Ignored: {parsed.invalid.slice(0, 3).join(", ")}{parsed.invalid.length > 3 ? "…" : ""}</p>}
          <button className="render-button" style={{
            background: "rgb(255, 255, 0)",
            backgroundColor: "rgb(255, 255, 0)",
            backgroundImage: "none",
            color: "#080808",
            opacity: 1,
            filter: "none",
            mixBlendMode: "normal",
            boxShadow: "none",
            textShadow: "none",
            WebkitAppearance: "none",
            appearance: "none"
          }} onClick={renderSequence}><Play size={15} fill="currentColor" /> Render sequence <ArrowRight size={15} /></button>
          <div className="secondary-actions"><button onClick={loadSample}><RotateCcw size={14} /> Load sample</button><button onClick={clearAll}><Eraser size={14} /> Refresh table</button></div>
        </section>

        <section className="color-pair-filter" aria-label="Color Pair Filter">
          <div className="section-heading"><span>Color Pair Filter · AND</span><span>{selectedColorPairs.length} selected</span></div>
          <p className="color-pair-help">ရွေးထားသော symbol အားလုံး ပါဝင်သည့် Number များကိုသာ Search Bar တွင် ပြမည်။</p>
          <div className="color-pair-groups">
            {(["diamond", "stick", "star"] as const).map((kind) => (
              <div className="color-pair-group" key={kind}>
                <div className="color-pair-group-title">{kind === "diamond" ? "DIAMOND" : kind === "stick" ? "VERTICAL STICK" : "STAR"}</div>
                <div className="color-pair-options">
                  {COLOR_PAIR_FILTERS.filter((filter) => filter.kind === kind).map((filter) => (
                    <button
                      type="button"
                      key={filter.id}
                      className={selectedColorPairs.some((item) => item.id === filter.id) ? "color-pair-option is-selected" : "color-pair-option"}
                      aria-pressed={selectedColorPairs.some((item) => item.id === filter.id)}
                      onClick={() => toggleColorPair(filter)}
                      title={filter.label}
                    >
                      <span className={kind === "diamond" ? "filter-symbol filter-diamond" : kind === "stick" ? "filter-symbol filter-stick" : "filter-symbol filter-star"} style={{ color: filter.color, backgroundColor: kind === "stick" ? filter.color : "transparent", borderColor: filter.color }}> {kind === "star" ? "★" : ""}</span>
                      <span>{filter.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {selectedColorPairs.length > 0 && <button type="button" className="clear-color-pair" onClick={() => {
            setSelectedColorPairs([]);
            setInput(preFilterInputRef.current);
            setHasRendered(true);
          }}>Clear Color Pair Filter</button>}
        </section>

        <section className="legend" aria-label="Digit position legend">
          <div className="section-heading"><span>Colour channels</span><span className="legend-live">LIVE</span></div>
          {CHANNELS.map((channel) => <div className="legend-row" key={channel.key}><span className={`legend-dot ${channel.className}`} style={{
            backgroundColor: channel.color,
            boxShadow: "none"
          }} /><span>{channel.label}</span><kbd>{channel.short}</kbd></div>)}
        </section>

        <div className="rail-footer"><span>Note</span><strong>wai Yan</strong><p>Unit digits are linked in signal red from row to row.</p></div>
      </aside>

      <section className="visualizer-stage">
        <header className="stage-header"><div><p className="eyebrow">Live plot / hundreds + ten + unit channels</p><h2>Digit cycle tables</h2></div><div className="stage-meta"><span className="status-dot" /> <span>{visibleRows.length ? "Sequence rendered" : "Awaiting sequence"}</span><span className="meta-divider" /> <span>0—9 axis</span></div></header>
        <div className="table-stack">
          <div className="plot-card hundreds-table-card">
            <div className="plot-topline"><span>HUNDREDS DIGIT TABLE</span><span className="axis-label">DIGIT POSITION</span><span>CONNECTOR: HUNDREDS</span></div>
            <div className="plot-scroll">
              <div className="plot-canvas" style={{ minHeight: Math.max(visibleRows.length * ROW_HEIGHT, 220) }}>
                <div className="axis-row"><div className="row-index">#</div><div className="axis-cells">{Array.from({ length: 10 }, (_, digit) => <span key={digit}>{digit}</span>)}</div></div>
                {visibleRows.length > 0 ? <div className="rows-layer">{visibleRows.map((row, index) => <GridRow key={`hundreds-${row.value}-${index}`} row={row} index={index} />)}<ConnectorLayer rows={visibleRows} digitIndex={0} markerId="hundreds-arrow" color="#ffff00" /></div> : <div className="empty-plot"><Search size={18} /><p>Hundreds digit path will appear here.</p><span>Yellow arrows follow the first digit.</span></div>}
              </div>
            </div>
            <div className="plot-footer"><span>Rows: <strong>{visibleRows.length}</strong></span><span>Hundreds path: <strong className="amber-text">{visibleRows.length > 1 ? `${visibleRows.length - 1} connections` : "—"}</strong></span><span>Channel: <strong className="amber-text">HUNDREDS / YELLOW</strong></span></div>
          </div>

          <div className="plot-card">
            <div className="plot-topline"><span>UNIT DIGIT TABLE</span><span className="axis-label">DIGIT POSITION</span><span>CONNECTOR: UNIT</span></div>
            <div className="plot-scroll">
              <div className="plot-canvas" style={{ minHeight: Math.max(visibleRows.length * ROW_HEIGHT, 220) }}>
                <div className="axis-row"><div className="row-index">#</div><div className="axis-cells">{Array.from({ length: 10 }, (_, digit) => <span key={digit}>{digit}</span>)}</div></div>
                {visibleRows.length > 0 ? <div className="rows-layer">{visibleRows.map((row, index) => <GridRow key={`unit-${row.value}-${index}`} row={row} index={index} />)}<ConnectorLayer rows={visibleRows} digitIndex={2} markerId="unit-arrow" color="#ff0000" /></div> : <div className="empty-plot"><Search size={18} /><p>Paste a sequence to start plotting.</p><span>Three digits become three colour channels.</span></div>}
              </div>
            </div>
            <div className="plot-footer"><span>Rows: <strong>{visibleRows.length}</strong></span><span>Unit path: <strong className="red-text">{visibleRows.length > 1 ? `${visibleRows.length - 1} connections` : "—"}</strong></span><span>Format: <strong>000–999</strong></span></div>
          </div>

          <div className="plot-card ten-table-card">
            <div className="plot-topline"><span>TEN DIGIT TABLE</span><span className="axis-label">DIGIT POSITION</span><span>CONNECTOR: TEN</span></div>
            <div className="plot-scroll">
              <div className="plot-canvas" style={{ minHeight: Math.max(visibleRows.length * ROW_HEIGHT, 220) }}>
                <div className="axis-row"><div className="row-index">#</div><div className="axis-cells">{Array.from({ length: 10 }, (_, digit) => <span key={digit}>{digit}</span>)}</div></div>
                {visibleRows.length > 0 ? <div className="rows-layer">{visibleRows.map((row, index) => <GridRow key={`ten-${row.value}-${index}`} row={row} index={index} />)}<ConnectorLayer rows={visibleRows} digitIndex={1} markerId="ten-arrow" color="#00ff00" /></div> : <div className="empty-plot"><Search size={18} /><p>Ten digit path will appear here.</p><span>Green arrows follow the middle digit.</span></div>}
              </div>
            </div>
            <div className="plot-footer"><span>Rows: <strong>{visibleRows.length}</strong></span><span>Ten path: <strong className="green-text">{visibleRows.length > 1 ? `${visibleRows.length - 1} connections` : "—"}</strong></span><span>Channel: <strong className="green-text">TENS / GREEN</strong></span></div>
          </div>
        </div>
        <CombinedCycleTable rows={visibleRows} />
        <ColorCycleTable rows={visibleRows} />
        <footer className="page-footer"><span>Built for pattern reading</span><span>Graphite field · Signal channels · v1.0</span></footer>
      </section>
    </main>
  );
}
