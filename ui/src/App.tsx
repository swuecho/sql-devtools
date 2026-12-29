import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Database,
  GitCompare,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Table2,
} from "lucide-react";
import { DEMO_SCENARIOS, type DemoScenario } from "./demos";
import type {
  DiffResponse,
  HealthResponse,
  QueryAsOfResponse,
  QueryResultDto,
  RowDiffDto,
  StateResponse,
  StepDto,
  TableChangeDto,
  TableRowDiffDto,
  TimelineResponse,
} from "./types";

type InspectorTab = "diff" | "state" | "action";
type DiffMode = "step" | "cumulative";

function parseJsonObj(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function formatVal(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function summarizeStepCounts(step: StepDto) {
  let added = 0;
  let removed = 0;
  let changed = 0;
  let ddl = 0;
  for (const tc of step.table_changes) {
    added += tc.added;
    removed += tc.removed;
    changed += tc.changed;
    if (tc.structure.trim().length > 0 || tc.kind !== "table") {
      ddl += 1;
    }
  }
  return { added, removed, changed, ddl };
}

function RowDiffView({ row }: { row: RowDiffDto }) {
  const beforeObj = parseJsonObj(row.before);
  const afterObj = parseJsonObj(row.after);
  const kind = row.change.toLowerCase();

  if (!beforeObj && !afterObj) {
    return (
      <div className={`diff-row ${kind}`}>
        <div className="diff-row-head">{row.change}</div>
        <div className="diff-fields">
          {row.before && <div className="val-before">{row.before}</div>}
          {row.after && <div className="val-after">{row.after}</div>}
        </div>
      </div>
    );
  }

  const keys = Array.from(
    new Set([
      ...(beforeObj ? Object.keys(beforeObj) : []),
      ...(afterObj ? Object.keys(afterObj) : []),
    ])
  );

  return (
    <div className={`diff-row ${kind}`}>
      <div className="diff-row-head">{row.change}</div>
      <div className="diff-fields">
        {keys.map((k) => {
          const b = beforeObj ? beforeObj[k] : undefined;
          const a = afterObj ? afterObj[k] : undefined;
          const same = beforeObj && afterObj && JSON.stringify(b) === JSON.stringify(a);
          return (
            <div className="diff-field" key={k}>
              <span className="diff-key">{k}</span>
              {kind === "added" ? (
                <span className="val-after">{formatVal(a)}</span>
              ) : kind === "removed" ? (
                <span className="val-before">{formatVal(b)}</span>
              ) : same ? (
                <span className="val-same">{formatVal(a)}</span>
              ) : (
                <>
                  <span className="val-before">{formatVal(b)}</span>
                  <span style={{ color: "var(--muted)" }}>→</span>
                  <span className="val-after">{formatVal(a)}</span>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ResultGrid({ result }: { result: QueryResultDto }) {
  return (
    <div className="card">
      <div className="card-header">
        <span>{result.command_tag || "RESULT"}</span>
        <span style={{ color: "var(--muted)" }}>
          {result.rows.length > 0
            ? `${result.rows.length} row(s)`
            : `${result.rows_affected} affected`}
        </span>
      </div>
      {result.columns.length > 0 && (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                {result.columns.map((c, idx) => (
                  <th key={`${c}-${idx}`}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((cell, ci) => (
                    <td key={ci}>
                      {cell === null ? <span className="null-val">NULL</span> : cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [steps, setSteps] = useState<StepDto[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [tab, setTab] = useState<InspectorTab>("diff");
  const [diffMode, setDiffMode] = useState<DiffMode>("step");

  const [sql, setSql] = useState<string>(
    "UPDATE accounts SET balance = balance - 50 WHERE id = 1;\nUPDATE accounts SET balance = balance + 50 WHERE id = 2;"
  );
  const [label, setLabel] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  const [execError, setExecError] = useState<string>("");

  const [stateSnap, setStateSnap] = useState<StateResponse | null>(null);
  const [stateLoading, setStateLoading] = useState<boolean>(false);
  const [selectedTable, setSelectedTable] = useState<string>("");

  const [cumDiff, setCumDiff] = useState<DiffResponse | null>(null);
  const [cumDiffLoading, setCumDiffLoading] = useState<boolean>(false);

  const [asOfResult, setAsOfResult] = useState<QueryAsOfResponse | null>(null);

  const selectedStep = steps[selectedIdx] ?? null;
  const isHistorical = steps.length > 0 && selectedIdx < steps.length - 1;

  const loadTimeline = useCallback(async (jumpToLatest = false) => {
    try {
      const [hRes, tRes] = await Promise.all([
        fetch("/api/health"),
        fetch("/api/timeline"),
      ]);
      if (hRes.ok) {
        setHealth(await hRes.json());
      }
      if (tRes.ok) {
        const data: TimelineResponse = await tRes.json();
        setSteps(data.steps);
        if (jumpToLatest && data.steps.length > 0) {
          setSelectedIdx(data.steps.length - 1);
        } else {
          setSelectedIdx((prev) =>
            data.steps.length === 0 ? 0 : Math.min(prev, data.steps.length - 1)
          );
        }
      }
    } catch (err) {
      setExecError(`Cannot reach Blood backend: ${String(err)}`);
    }
  }, []);

  useEffect(() => {
    loadTimeline(true);
  }, [loadTimeline]);

  // Fetch database snapshot AS OF selected step when State tab is active
  useEffect(() => {
    if (!selectedStep?.mark || tab !== "state") return;
    let cancelled = false;
    setStateLoading(true);
    fetch(`/api/state/${encodeURIComponent(selectedStep.mark)}`)
      .then((r) => r.json())
      .then((data: StateResponse) => {
        if (cancelled) return;
        setStateSnap(data);
        if (data.tables.length > 0) {
          setSelectedTable((prev) =>
            data.tables.some((t) => t.name === prev) ? prev : data.tables[0].name
          );
        } else {
          setSelectedTable("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStateSnap({ mark: selectedStep.mark, tables: [], error: String(err) });
        }
      })
      .finally(() => {
        if (!cancelled) setStateLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedStep?.mark, tab, steps.length]);

  // Fetch cumulative diff when Diff tab is in cumulative mode
  useEffect(() => {
    if (!selectedStep?.mark || tab !== "diff" || diffMode !== "cumulative") return;
    let cancelled = false;
    setCumDiffLoading(true);
    fetch(`/api/diff/${encodeURIComponent(selectedStep.mark)}`)
      .then((r) => r.json())
      .then((data: DiffResponse) => {
        if (!cancelled) setCumDiff(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setCumDiff({
            mark: selectedStep.mark,
            table_changes: [],
            row_diffs: [],
            error: String(err),
          });
        }
      })
      .finally(() => {
        if (!cancelled) setCumDiffLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedStep?.mark, tab, diffMode, steps.length]);

  const handleExec = async () => {
    if (!sql.trim() || busy) return;
    setBusy(true);
    setExecError("");
    setAsOfResult(null);
    try {
      const res = await fetch("/api/exec", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sql, label }),
      });
      const data = await res.json();
      if (!res.ok) {
        setExecError(data.message || data.error || "Execution failed");
        return;
      }
      const step = data as StepDto;
      if (step.error) {
        setExecError(step.error);
        return;
      }
      setLabel("");
      setSteps((prev) => {
        const next = [...prev, step];
        setSelectedIdx(next.length - 1);
        return next;
      });
      setDiffMode("step");
      setTab(step.table_changes.length > 0 ? "diff" : "action");
    } catch (err) {
      setExecError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleQueryAsOf = async () => {
    if (!sql.trim() || !selectedStep?.mark || busy) return;
    setBusy(true);
    setExecError("");
    try {
      const res = await fetch("/api/query-as-of", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mark: selectedStep.mark, sql }),
      });
      const data: QueryAsOfResponse = await res.json();
      setAsOfResult(data);
      if (data.error) {
        setExecError(data.error);
      } else {
        setTab("action");
      }
    } catch (err) {
      setExecError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (busy) return;
    setBusy(true);
    setExecError("");
    setAsOfResult(null);
    try {
      const res = await fetch("/api/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ drop_tables: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setExecError(data.message || "Reset failed");
        return;
      }
      setSteps([data.step]);
      setSelectedIdx(0);
      setStateSnap(null);
      setCumDiff(null);
    } catch (err) {
      setExecError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const runDemo = async (scenario: DemoScenario) => {
    if (busy) return;
    setBusy(true);
    setExecError("");
    setAsOfResult(null);
    try {
      const resetRes = await fetch("/api/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ drop_tables: true }),
      });
      const resetData = await resetRes.json();
      if (!resetRes.ok) {
        setExecError(resetData.message || "Reset failed");
        return;
      }
      const nextSteps: StepDto[] = [resetData.step];
      setSteps(nextSteps);
      setSelectedIdx(0);

      for (const s of scenario.steps) {
        const res = await fetch("/api/exec", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sql: s.sql, label: s.label }),
        });
        const step: StepDto = await res.json();
        if (!res.ok || step.error) {
          setExecError(step.error || "Demo step failed");
          break;
        }
        nextSteps.push(step);
        setSteps([...nextSteps]);
        setSelectedIdx(nextSteps.length - 1);
      }
      setDiffMode("step");
      setTab("diff");
    } catch (err) {
      setExecError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const activeTableChanges: TableChangeDto[] = useMemo(() => {
    if (diffMode === "cumulative") return cumDiff?.table_changes ?? [];
    return selectedStep?.table_changes ?? [];
  }, [diffMode, cumDiff, selectedStep]);

  const activeRowDiffs: TableRowDiffDto[] = useMemo(() => {
    if (diffMode === "cumulative") return cumDiff?.row_diffs ?? [];
    return selectedStep?.row_diffs ?? [];
  }, [diffMode, cumDiff, selectedStep]);

  const activeTableSnapshot = useMemo(() => {
    if (!stateSnap) return null;
    return stateSnap.tables.find((t) => t.name === selectedTable) ?? stateSnap.tables[0] ?? null;
  }, [stateSnap, selectedTable]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Clock size={16} />
          </div>
          <div>
            <div className="brand-title">SQL Redux DevTools</div>
            <div className="brand-sub">blood-pg time-travel &amp; diff inspector</div>
          </div>
        </div>

        <div className="topbar-actions">
          <span className="status-pill">
            <span className={`dot ${health?.ok ? "" : "err"}`} />
            {health?.ok ? `blood-pg · ${steps.length} marks` : "disconnected"}
          </span>

          {DEMO_SCENARIOS.map((demo) => (
            <button
              key={demo.id}
              onClick={() => runDemo(demo)}
              disabled={busy}
              title={demo.description}
            >
              <Sparkles size={13} />
              Demo: {demo.name}
            </button>
          ))}

          <button className="danger" onClick={handleReset} disabled={busy}>
            <RotateCcw size={13} />
            Reset DB
          </button>
        </div>
      </header>

      <div className="workspace">
        {/* Left: Timeline */}
        <aside className="timeline-pane">
          <div className="pane-header">
            <span>Action Timeline</span>
            <span>{steps.length} steps</span>
          </div>

          <div className="scrubber">
            <div className="scrubber-controls">
              <div style={{ display: "flex", gap: 4 }}>
                <button
                  onClick={() => setSelectedIdx(0)}
                  disabled={selectedIdx <= 0}
                  title="Jump to start"
                >
                  <SkipBack size={12} />
                </button>
                <button
                  onClick={() => setSelectedIdx((i) => Math.max(0, i - 1))}
                  disabled={selectedIdx <= 0}
                  title="Previous step"
                >
                  <ChevronLeft size={12} />
                  Prev
                </button>
                <button
                  onClick={() => setSelectedIdx((i) => Math.min(steps.length - 1, i + 1))}
                  disabled={selectedIdx >= steps.length - 1}
                  title="Next step"
                >
                  Next
                  <ChevronRight size={12} />
                </button>
                <button
                  onClick={() => setSelectedIdx(Math.max(0, steps.length - 1))}
                  disabled={selectedIdx >= steps.length - 1}
                  title="Jump to latest"
                >
                  <SkipForward size={12} />
                </button>
              </div>
              <span className="scrubber-pos">
                {steps.length > 0 ? `${selectedIdx} / ${steps.length - 1}` : "0 / 0"}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(0, steps.length - 1)}
              value={selectedIdx}
              onChange={(e) => setSelectedIdx(Number(e.target.value))}
              disabled={steps.length <= 1}
            />
          </div>

          <div className="step-list">
            {steps.map((step, idx) => {
              const counts = summarizeStepCounts(step);
              const isActive = idx === selectedIdx;
              const isFuture = idx > selectedIdx;
              return (
                <button
                  key={`${step.mark}-${idx}`}
                  className={`step-item ${isActive ? "active" : ""} ${isFuture ? "future" : ""}`}
                  onClick={() => {
                    setSelectedIdx(idx);
                    setAsOfResult(null);
                  }}
                >
                  <div className="step-row-top">
                    <span className="step-label">
                      #{idx} {step.label}
                    </span>
                    <span className="step-meta">
                      {idx > 0 ? `${step.duration_ms}ms` : "init"}
                    </span>
                  </div>
                  <div className="step-badges">
                    <span className="badge mark">{step.mark}</span>
                    {counts.ddl > 0 && <span className="badge ddl">DDL</span>}
                    {counts.added > 0 && <span className="badge add">+{counts.added}</span>}
                    {counts.changed > 0 && <span className="badge chg">~{counts.changed}</span>}
                    {counts.removed > 0 && <span className="badge del">-{counts.removed}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right: SQL Editor + Inspector */}
        <main className="right-pane">
          <section className="editor-section">
            <div className="editor-toolbar">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input
                  className="label-input"
                  placeholder="Optional action label (e.g. Refund Bob)"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
                <span style={{ color: "var(--muted)", fontSize: 11 }}>
                  ⌘Enter to execute
                </span>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                {selectedStep?.mark && (
                  <button
                    onClick={handleQueryAsOf}
                    disabled={busy || !sql.trim()}
                    title={`Run read-only query against database as of ${selectedStep.mark}`}
                  >
                    <Clock size={13} />
                    Query As-Of {selectedStep.mark}
                  </button>
                )}
                <button
                  className="primary"
                  onClick={handleExec}
                  disabled={busy || !sql.trim()}
                >
                  <Play size={13} />
                  {busy ? "Running..." : "Run & Mark"}
                </button>
              </div>
            </div>

            <textarea
              className="sql-textarea"
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  handleExec();
                }
              }}
              placeholder="Write PostgreSQL statements here (DDL, INSERT, UPDATE, DELETE, SELECT)..."
            />

            {execError && <div className="error-banner">{execError}</div>}
          </section>

          <section className="inspector">
            <div className="tabs-bar">
              <div className="tabs">
                <button
                  className={`tab-btn ${tab === "diff" ? "active" : ""}`}
                  onClick={() => setTab("diff")}
                >
                  <GitCompare size={13} />
                  Diff
                </button>
                <button
                  className={`tab-btn ${tab === "state" ? "active" : ""}`}
                  onClick={() => setTab("state")}
                >
                  <Database size={13} />
                  State {selectedStep ? `@ ${selectedStep.mark}` : ""}
                </button>
                <button
                  className={`tab-btn ${tab === "action" ? "active" : ""}`}
                  onClick={() => setTab("action")}
                >
                  <Code2 size={13} />
                  Action &amp; Result
                </button>
              </div>

              {tab === "diff" && (
                <div className="mode-toggle">
                  <button
                    className={diffMode === "step" ? "active" : ""}
                    onClick={() => setDiffMode("step")}
                  >
                    This Step
                  </button>
                  <button
                    className={diffMode === "cumulative" ? "active" : ""}
                    onClick={() => setDiffMode("cumulative")}
                    title="Live SHOW CHANGES SINCE selected mark compared to latest"
                  >
                    Since {selectedStep?.mark ?? "mark"} → Latest
                  </button>
                </div>
              )}

              {isHistorical && (
                <span className="badge chg">
                  Time-Traveling @ #{selectedIdx} ({selectedStep?.mark})
                </span>
              )}
            </div>

            <div className="inspector-body">
              {tab === "diff" && (
                <>
                  {diffMode === "cumulative" && cumDiffLoading ? (
                    <div className="empty-state">Computing live SHOW CHANGES diff...</div>
                  ) : activeTableChanges.length === 0 && activeRowDiffs.length === 0 ? (
                    <div className="empty-state">
                      {selectedIdx === 0 && diffMode === "step"
                        ? "Initial baseline (@@INIT). Run SQL or click a Demo above to record actions."
                        : "No table or row changes in this range."}
                    </div>
                  ) : (
                    <>
                      {/* Schema & Table Summary */}
                      <div className="card">
                        <div className="card-header">
                          <span>
                            {diffMode === "step"
                              ? `Table & Schema Changes in #${selectedIdx}`
                              : `Cumulative Changes Since ${selectedStep?.mark} → Latest`}
                          </span>
                          <span style={{ color: "var(--muted)" }}>
                            {activeTableChanges.length} object(s)
                          </span>
                        </div>
                        <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                          {activeTableChanges.map((tc, i) => (
                            <div
                              key={`${tc.name}-${i}`}
                              style={{
                                border: "1px solid var(--border)",
                                borderRadius: 6,
                                padding: "8px 10px",
                                background: "#0d111a",
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  marginBottom: tc.structure ? 6 : 0,
                                }}
                              >
                                <span style={{ fontFamily: "var(--mono)", fontWeight: 600 }}>
                                  <span style={{ color: "var(--muted)", marginRight: 6 }}>
                                    {tc.kind}
                                  </span>
                                  {tc.name}
                                </span>
                                <div className="step-badges">
                                  {tc.added > 0 && <span className="badge add">+{tc.added} added</span>}
                                  {tc.changed > 0 && <span className="badge chg">~{tc.changed} changed</span>}
                                  {tc.removed > 0 && <span className="badge del">-{tc.removed} removed</span>}
                                </div>
                              </div>
                              {tc.structure.trim().length > 0 && (
                                <pre className="ddl-diff">
                                  {tc.structure.split("\n").map((line, li) => (
                                    <div
                                      key={li}
                                      className={`ddl-line ${
                                        line.startsWith("+")
                                          ? "plus"
                                          : line.startsWith("-")
                                          ? "minus"
                                          : ""
                                      }`}
                                    >
                                      {line}
                                    </div>
                                  ))}
                                </pre>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Row-level Before / After Diffs */}
                      {activeRowDiffs.map((trd) => (
                        <div className="card" key={trd.table_name}>
                          <div className="card-header">
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                              <Table2 size={13} />
                              {trd.table_name} — Row Diffs
                            </span>
                            <span style={{ color: "var(--muted)" }}>
                              {trd.rows.length} row(s)
                            </span>
                          </div>
                          <div className="card-body">
                            {trd.rows.map((r, ri) => (
                              <RowDiffView key={ri} row={r} />
                            ))}
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </>
              )}

              {tab === "state" && (
                <>
                  {stateLoading ? (
                    <div className="empty-state">
                      Loading snapshot AS OF {selectedStep?.mark}...
                    </div>
                  ) : stateSnap?.error ? (
                    <div className="error-banner">{stateSnap.error}</div>
                  ) : !stateSnap || stateSnap.tables.length === 0 ? (
                    <div className="empty-state">
                      No user tables existed at {selectedStep?.mark ?? "this step"}.
                    </div>
                  ) : (
                    <>
                      <div className="table-pills">
                        {stateSnap.tables.map((t) => (
                          <button
                            key={t.name}
                            className={`pill ${activeTableSnapshot?.name === t.name ? "active" : ""}`}
                            onClick={() => setSelectedTable(t.name)}
                          >
                            {t.name} ({t.row_count})
                          </button>
                        ))}
                      </div>

                      {activeTableSnapshot && (
                        <div className="card">
                          <div className="card-header">
                            <span>
                              {activeTableSnapshot.name} @ {stateSnap.mark}
                            </span>
                            <span style={{ color: "var(--muted)" }}>
                              {activeTableSnapshot.row_count} row(s)
                            </span>
                          </div>
                          <div className="data-table-wrap">
                            <table className="data-table">
                              <thead>
                                <tr>
                                  {activeTableSnapshot.columns.map((c, ci) => (
                                    <th key={`${c}-${ci}`}>{c}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {activeTableSnapshot.rows.length === 0 ? (
                                  <tr>
                                    <td
                                      colSpan={Math.max(1, activeTableSnapshot.columns.length)}
                                      style={{ color: "var(--muted)", textAlign: "center", padding: 16 }}
                                    >
                                      (0 rows)
                                    </td>
                                  </tr>
                                ) : (
                                  activeTableSnapshot.rows.map((r, ri) => (
                                    <tr key={ri}>
                                      {r.map((cell, ci) => (
                                        <td key={ci}>
                                          {cell === null ? (
                                            <span className="null-val">NULL</span>
                                          ) : (
                                            cell
                                          )}
                                        </td>
                                      ))}
                                    </tr>
                                  ))
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}

              {tab === "action" && (
                <>
                  {asOfResult && (
                    <div className="card">
                      <div className="card-header">
                        <span>As-Of Query Result @ {asOfResult.mark}</span>
                        <span style={{ color: "var(--muted)" }}>{asOfResult.duration_ms}ms</span>
                      </div>
                      <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        {asOfResult.results.map((r, i) => (
                          <ResultGrid key={i} result={r} />
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedStep && (
                    <>
                      <div className="card">
                        <div className="card-header">
                          <span>
                            Action #{selectedIdx}: {selectedStep.label}
                          </span>
                          <span style={{ color: "var(--muted)" }}>
                            {selectedStep.mark} · {selectedStep.duration_ms}ms
                          </span>
                        </div>
                        <div className="card-body">
                          <pre className="sql-pre">{selectedStep.sql}</pre>
                        </div>
                      </div>

                      {selectedStep.results.map((r, i) => (
                        <ResultGrid key={i} result={r} />
                      ))}
                    </>
                  )}
                </>
              )}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
