/**
 * Design direction: Instrument Panel / Midnight Graphite.
 * Keep the plotting field dominant, use amber/mint/red as semantic channels,
 * and preserve monospaced rhythm for all plotted numeric data.
 */
import { useMemo, useRef, useState } from "react";
import { ArrowRight, ClipboardPaste, Eraser, Info, Play, RotateCcw, Search } from "lucide-react";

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
const GAP_RULES = [
  { gap: 1, color: "#ffff00", name: "Yellow", pairs: ["02","13","24","35","46","57","68","79"] },
  { gap: 2, color: "#00ff00", name: "Green", pairs: ["03","14","25","36","47","58","69"] },
  { gap: 3, color: "#ff0000", name: "Red", pairs: ["04","15","26","37","48"] },
  { gap: 4, color: "#0080ff", name: "Blue", pairs: ["05","16","27","38","49"] },
  { gap: 5, color: "#ff00ff", name: "Pink", pairs: ["06","17","28","39"] },
  { gap: 6, color: "#8a2be2", name: "Royal Purple", pairs: ["07","18","29"] },
  { gap: 7, color: "#a0522d", name: "Brown", pairs: ["08","19"] },
  { gap: 8, color: "#2ee7ef", name: "Cyan / Turquoise", pairs: ["09"] },
] as const;

/*
 * End-zero pairs are intentionally separate from start-zero pairs.
 * The same pair 05 has two meanings:
 *   Gap 3: 5 -> END 0, fill 6,7,8,9 in red.
 *   Gap 4: START 0 -> 5, fill 1,2,3,4 in blue.
 * Other end-zero paths follow the user's explicit gap table.
 */
const END_ZERO_GAP_RULES = [
  { gap: 1, pair: "08", color: "#ffff00", name: "Yellow", digits: [9] },
  { gap: 2, pair: "07", color: "#00ff00", name: "Green", digits: [8,9] },
  { gap: 3, pair: "05", color: "#ff0000", name: "Red", digits: [6,7,8,9] },
  { gap: 5, pair: "04", color: "#ff00ff", name: "Pink", digits: [5,6,7,8,9] },
  { gap: 6, pair: "03", color: "#8a2be2", name: "Royal Purple", digits: [4,5,6,7,8,9] },
  { gap: 7, pair: "02", color: "#a0522d", name: "Brown", digits: [3,4,5,6,7,8,9] },
  { gap: 8, pair: "01", color: "#2ee7ef", name: "Cyan / Turquoise", digits: [2,3,4,5,6,7,8,9] },
] as const;

function getGapMarks(digits: number[]) {
  const marks = new Map<number, string[]>();

  if (digits.length !== 3) return marks;

  // A row qualifies whenever exactly two distinct digit values appear,
  // regardless of whether the repeated positions are H/T, H/U, or T/U.
  const distinctDigits = [...new Set(digits)].sort((a, b) => a - b);
  if (distinctDigits.length !== 2) return marks;

  const pair = distinctDigits.join("");
  const low = distinctDigits[0];
  const high = distinctDigits[1];

  const add = (digit: number, color: string) => {
    const colors = marks.get(digit) ?? [];
    if (!colors.includes(color)) marks.set(digit, [...colors, color]);
  };

  // START 0 and regular digit pairs: fill only digits strictly between endpoints.
  for (const rule of GAP_RULES) {
    if (!rule.pairs.includes(pair)) continue;
    for (let digit = low + 1; digit < high; digit++) add(digit, rule.color);
  }

  // END 0 has its own cycle path and may coexist with the START 0 path.
  for (const rule of END_ZERO_GAP_RULES) {
    if (rule.pair !== pair) continue;
    for (const digit of rule.digits) add(digit, rule.color);
  }

  return marks;
}

function ColorCycleTable({ rows }: { rows: ParsedRow[] }) {
  const cycle = [0,1,2,3,4,5,6,7,8,9,0];
  const positionColors = ["#ffff00", "#00ff00", "#ff0000"];
  const gapMarksByRow = rows.map((row) => getGapMarks(row.digits));

  return (
    <div className="plot-card color-cycle-card">
      <div className="plot-topline">
        <span>0 TO 0 COLOR CYCLE</span>
        <span className="axis-label">START 0 → 1 → ... → 9 → END 0</span>
        <span>11 POSITIONS PER ROW</span>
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
                const gapColors = gapMarksByRow[rowIndex].get(digit) ?? [];
                const isGapFill = channels.length === 0 && gapColors.length > 0;

                return (
                  <div
                    key={"color-cycle-cell-" + rowIndex + "-" + cycleIndex}
                    className={"color-cycle-cell" + (channels.length ? " has-cycle-color" : "") + (isGapFill ? " has-gap-fill" : "")}
                    style={isGapFill ? { backgroundColor: gapColors[0] } : undefined}
                    title={channels.length
                      ? "Cycle position: " + channels.length + " color ring(s)"
                      : isGapFill
                        ? "Full gap color"
                        : cycleIndex === 0
                          ? "Start 0"
                          : cycleIndex === 10
                            ? "End 0"
                            : "Cycle digit"}
                  >
                    {isGapFill ? null : (
                      <span className="color-cycle-digit-wrap">
                        {channels.length > 0 && (
                          <span className="color-cycle-rings" aria-hidden="true">
                            {channels.map((color, ringIndex) => {
                              const ringSize = 40 + ringIndex * 12;
                              return (
                                <i
                                  key={"ring-" + ringIndex}
                                  style={{
                                    borderColor: color,
                                    width: ringSize + "px",
                                    height: ringSize + "px",
                                  }}
                                />
                              );
                            })}
                          </span>
                        )}
                        <span className="color-cycle-digit">{digit}</span>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )) : (
            <div className="color-cycle-empty">
              Paste three-digit rows to show one complete 0-to-0 cycle on every row.
            </div>
          )}
        </div>
      </div>

      <div className="color-cycle-legend">
        <span><i style={{background:"#ffff00"}}/>H Yellow</span>
        <span><i style={{background:"#00ff00"}}/>T Green</span>
        <span><i style={{background:"#ff0000"}}/>U Red</span>
        {GAP_RULES.map((rule) => (
          <span key={rule.gap}><i style={{background:rule.color}}/>Gap {rule.gap} · {rule.name}</span>
        ))}
      </div>

      <div className="plot-footer">
        <span>Rows: <strong>{rows.length}</strong></span>
        <span>Cycle positions per row: <strong>11</strong></span>
        <span>Gap fill condition: <strong>H = U</strong></span>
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
              <div className="combined-axis-cells">{Array.from({ length: 10 }, (_, digit) => <span key={digit} className="plain-digit">{[0, 1, 2].map((position) => row.digits[position] === digit ? <b key={position} className={position === 0 ? "amber-text" : position === 1 ? "green-text" : "red-text"}>{row.digits[position]}</b> : null)}</span>)}</div>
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
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const parsed = useMemo(() => parseRows(input), [input]);
  const visibleRows = hasRendered ? parsed.rows : [];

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
          <div className="section-heading"><label id="sequence-label" htmlFor="sequence-input">Input sequence</label><span>{parsed.rows.length} rows</span></div>
          <div className="textarea-wrap">
            <ClipboardPaste size={15} aria-hidden="true" />
            <textarea ref={inputRef} id="sequence-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder="979\n063\n395" spellCheck={false} aria-describedby="input-help" />
          </div>
          <p id="input-help" className="helper-text">One three-digit value per line. Leading zeroes are preserved.</p>
          {parsed.invalid.length > 0 && <p className="validation-note"><Info size={13} /> Ignored: {parsed.invalid.slice(0, 3).join(", ")}{parsed.invalid.length > 3 ? "…" : ""}</p>}
          <button className="render-button" onClick={renderSequence}><Play size={15} fill="currentColor" /> Render sequence <ArrowRight size={15} /></button>
          <div className="secondary-actions"><button onClick={loadSample}><RotateCcw size={14} /> Load sample</button><button onClick={clearAll}><Eraser size={14} /> Refresh table</button></div>
        </section>

        <section className="legend" aria-label="Digit position legend">
          <div className="section-heading"><span>Colour channels</span><span className="legend-live">LIVE</span></div>
          {CHANNELS.map((channel) => <div className="legend-row" key={channel.key}><span className={`legend-dot ${channel.className}`} /><span>{channel.label}</span><kbd>{channel.short}</kbd></div>)}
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
