import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Badge,
  Banner,
  Button,
  Empty,
  Input,
  LayerCard,
  LayerDialog,
  Loader,
  Surface,
  Table,
  Tabs,
} from "@cloudflare/kumo";
import {
  ArrowCounterClockwiseIcon,
  ArrowDownIcon,
  ArrowsClockwiseIcon,
  ArrowUpIcon,
  BookmarkSimpleIcon,
  BroadcastIcon,
  CaretLeftIcon,
  CaretRightIcon,
  ClockCounterClockwiseIcon,
  CodeIcon,
  CopySimpleIcon,
  DatabaseIcon,
  GitBranchIcon,
  GitDiffIcon,
  MoonIcon,
  PlayIcon,
  PlugsConnectedIcon,
  SkipBackIcon,
  SkipForwardIcon,
  SparkleIcon,
  SunIcon,
  TableIcon,
  TrashIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { DEMO_SCENARIOS, type DemoScenario } from "./demos";
import type {
  ConnectResponse,
  CreateMarkResponse,
  DiffResponse,
  HealthResponse,
  QueryAsOfResponse,
  QueryResultDto,
  RestoreResponse,
  RowDiffDto,
  StateResponse,
  StepDto,
  TableChangeDto,
  TableRowDiffDto,
  TimelineResponse,
} from "./types";

type InspectorTab = "diff" | "state" | "action";
type DiffMode = "step" | "cumulative";
type TimelineFilter = "all" | "marks";

interface SavedConnection {
  id: string;
  name: string;
  pg_url: string;
  is_external: boolean;
}

const SAVED_CONNS_KEY = "sql-devtools-connections";
const TIMELINE_PAGE_SIZE = 25;
const TABLE_PAGE_SIZE = 50;

function redactUrlDisplay(url: string): string {
  return url.replace(/(postgres(?:ql)?:\/\/[^:/@]+):([^@]+)@/i, "$1:****@");
}

function loadSavedConnections(): SavedConnection[] {
  try {
    const raw = localStorage.getItem(SAVED_CONNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (c): c is SavedConnection =>
          Boolean(c && typeof c.pg_url === "string" && typeof c.name === "string")
      );
    }
  } catch {
    // ignore corrupted storage
  }
  return [];
}

function defaultConnName(url: string, isExternal: boolean): string {
  try {
    const u = new URL(url);
    const hostPort = u.port ? `${u.hostname}:${u.port}` : u.hostname;
    const db = u.pathname.replace(/^\//, "");
    if (!isExternal && u.port === "5433") return "Local Playground (:5433)";
    return db ? `${hostPort}/${db}` : hostPort;
  } catch {
    return url.slice(0, 32);
  }
}

function formatStepTime(ts: string): string {
  if (!ts) return "";
  const m = ts.match(/\b(\d{2}:\d{2}:\d{2})/);
  return m ? m[1] : ts.slice(0, 19);
}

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

function isStepMark(step: StepDto): boolean {
  if (typeof step.is_mark === "boolean") return step.is_mark;
  return step.mark.length > 0 && !step.mark.startsWith("at:");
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

function RowDiffCard({ row }: { row: RowDiffDto }) {
  const beforeObj = parseJsonObj(row.before);
  const afterObj = parseJsonObj(row.after);
  const kind = row.change.toLowerCase();

  const badgeVariant: "success" | "error" | "warning" | "secondary" =
    kind === "added"
      ? "success"
      : kind === "removed"
      ? "error"
      : kind === "changed"
      ? "warning"
      : "secondary";

  if (!beforeObj && !afterObj) {
    return (
      <div className="rounded-lg border border-kumo-line bg-kumo-canvas p-3 font-mono text-xs">
        <div className="mb-2">
          <Badge variant={badgeVariant}>{row.change.toUpperCase()}</Badge>
        </div>
        {row.before && (
          <div className="text-rose-400 line-through">{row.before}</div>
        )}
        {row.after && <div className="text-emerald-400">{row.after}</div>}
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
    <div className="overflow-hidden rounded-lg border border-kumo-line bg-kumo-canvas font-mono text-xs">
      <div className="flex items-center justify-between border-b border-kumo-line bg-kumo-elevated px-3 py-1.5">
        <Badge variant={badgeVariant}>{row.change.toUpperCase()}</Badge>
        <span className="text-[11px] text-kumo-subtle">
          {keys.length} column{keys.length === 1 ? "" : "s"}
        </span>
      </div>
      <div className="divide-y divide-kumo-line/50 px-3 py-1.5">
        {keys.map((k) => {
          const b = beforeObj ? beforeObj[k] : undefined;
          const a = afterObj ? afterObj[k] : undefined;
          const same =
            beforeObj && afterObj && JSON.stringify(b) === JSON.stringify(a);
          return (
            <div key={k} className="flex flex-wrap items-baseline gap-2 py-1">
              <span className="min-w-[110px] text-kumo-subtle">{k}</span>
              {kind === "added" ? (
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-500 dark:text-emerald-400">
                  {formatVal(a)}
                </span>
              ) : kind === "removed" ? (
                <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-500 line-through dark:text-rose-400">
                  {formatVal(b)}
                </span>
              ) : same ? (
                <span className="text-kumo-default">{formatVal(a)}</span>
              ) : (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-500 line-through dark:text-rose-400">
                    {formatVal(b)}
                  </span>
                  <span className="text-kumo-subtle">→</span>
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-500 dark:text-emerald-400">
                    {formatVal(a)}
                  </span>
                </span>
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
    <LayerCard>
      <LayerCard.Secondary className="flex items-center justify-between gap-2 font-mono text-xs">
        <span className="font-semibold text-kumo-default">
          {result.command_tag || "RESULT"}
        </span>
        <Badge variant="secondary">
          {result.rows.length > 0
            ? `${result.rows.length} row(s)`
            : `${result.rows_affected} affected`}
        </Badge>
      </LayerCard.Secondary>
      {result.columns.length > 0 && (
        <LayerCard.Primary className="overflow-x-auto p-0">
          <Table>
            <Table.Header>
              <Table.Row>
                {result.columns.map((c, idx) => (
                  <Table.Head key={`${c}-${idx}`} className="font-mono text-xs">
                    {c}
                  </Table.Head>
                ))}
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {result.rows.map((r, ri) => (
                <Table.Row key={ri}>
                  {r.map((cell, ci) => (
                    <Table.Cell
                      key={ci}
                      className="font-mono text-xs whitespace-nowrap"
                    >
                      {cell === null ? (
                        <span className="italic text-kumo-subtle">NULL</span>
                      ) : (
                        cell
                      )}
                    </Table.Cell>
                  ))}
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </LayerCard.Primary>
      )}
    </LayerCard>
  );
}

export function App() {
  const [mode, setMode] = useState<"light" | "dark">(() => {
    const attr = document.documentElement.getAttribute("data-mode");
    return attr === "light" ? "light" : "dark";
  });

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [steps, setSteps] = useState<StepDto[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [tab, setTab] = useState<InspectorTab>("diff");
  const [diffMode, setDiffMode] = useState<DiffMode>("step");
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>("marks");
  const [timelinePage, setTimelinePage] = useState<number>(1);

  const [sql, setSql] = useState<string>(
    "UPDATE accounts SET balance = balance - 50 WHERE id = 1;\nUPDATE accounts SET balance = balance + 50 WHERE id = 2;"
  );
  const [label, setLabel] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  const [execError, setExecError] = useState<string>("");

  // Lazy per-table State + pagination + sort
  const [stateSnap, setStateSnap] = useState<StateResponse | null>(null);
  const [stateLoading, setStateLoading] = useState<boolean>(false);
  const [selectedTable, setSelectedTable] = useState<string>("");
  const [tableOffset, setTableOffset] = useState<number>(0);
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  // Cumulative Diff
  const [cumDiff, setCumDiff] = useState<DiffResponse | null>(null);
  const [cumDiffLoading, setCumDiffLoading] = useState<boolean>(false);

  // Query As-Of
  const [asOfResult, setAsOfResult] = useState<QueryAsOfResponse | null>(null);

  // Saved Connections & Connect Dialog
  const [connectOpen, setConnectOpen] = useState<boolean>(false);
  const [connectName, setConnectName] = useState<string>("");
  const [connectUrl, setConnectUrl] = useState<string>(
    "postgres://postgres@127.0.0.1:5433/postgres?sslmode=disable"
  );
  const [connectExternal, setConnectExternal] = useState<boolean>(true);
  const [connectError, setConnectError] = useState<string>("");
  const [savedConnections, setSavedConnections] = useState<SavedConnection[]>(
    () => loadSavedConnections()
  );

  // Sync & Live Watch
  const [syncing, setSyncing] = useState<boolean>(false);
  const [liveWatch, setLiveWatch] = useState<boolean>(false);

  // + Mark Dialog
  const [markOpen, setMarkOpen] = useState<boolean>(false);
  const [markNameInput, setMarkNameInput] = useState<string>("");
  const [markError, setMarkError] = useState<string>("");

  // Fork / Restore Dialog
  const [forkOpen, setForkOpen] = useState<boolean>(false);
  const [forkFilename, setForkFilename] = useState<string>("");
  const [forkResult, setForkResult] = useState<RestoreResponse | null>(null);

  const isExternal = health?.is_external ?? false;
  const selectedStep = steps[selectedIdx] ?? null;
  const isHistorical = steps.length > 0 && selectedIdx < steps.length - 1;

  const upsertSavedConnection = useCallback(
    (pgUrl: string, external: boolean, customName?: string) => {
      setSavedConnections((prev) => {
        const trimmedUrl = pgUrl.trim();
        const existing = prev.find((c) => c.pg_url === trimmedUrl);
        const name =
          customName?.trim() ||
          existing?.name ||
          defaultConnName(trimmedUrl, external);
        const next: SavedConnection[] = existing
          ? prev.map((c) =>
              c.pg_url === trimmedUrl
                ? { ...c, name, is_external: external }
                : c
            )
          : [
              ...prev,
              {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                name,
                pg_url: trimmedUrl,
                is_external: external,
              },
            ];
        try {
          localStorage.setItem(SAVED_CONNS_KEY, JSON.stringify(next));
        } catch {
          // ignore quota errors
        }
        return next;
      });
    },
    []
  );

  const removeSavedConnection = useCallback((id: string) => {
    setSavedConnections((prev) => {
      const next = prev.filter((c) => c.id !== id);
      try {
        localStorage.setItem(SAVED_CONNS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Filtered + descending timeline steps
  const filteredDescSteps = useMemo(() => {
    const mapped = steps.map((step, idx) => ({ step, idx }));
    const filtered =
      timelineFilter === "marks"
        ? mapped.filter(({ step }) => isStepMark(step))
        : mapped;
    return filtered.reverse();
  }, [steps, timelineFilter]);

  const marksCount = useMemo(
    () => steps.filter((s) => isStepMark(s)).length,
    [steps]
  );

  const totalTimelinePages = Math.max(
    1,
    Math.ceil(filteredDescSteps.length / TIMELINE_PAGE_SIZE)
  );

  const pagedSteps = useMemo(() => {
    const safePage = Math.min(timelinePage, totalTimelinePages);
    const start = (safePage - 1) * TIMELINE_PAGE_SIZE;
    return filteredDescSteps.slice(start, start + TIMELINE_PAGE_SIZE);
  }, [filteredDescSteps, timelinePage, totalTimelinePages]);

  // Keep selected step visible on its timeline page when scrubbing
  useEffect(() => {
    const pos = filteredDescSteps.findIndex((item) => item.idx === selectedIdx);
    if (pos === -1) return;
    const targetPage = Math.floor(pos / TIMELINE_PAGE_SIZE) + 1;
    setTimelinePage(Math.min(Math.max(1, targetPage), totalTimelinePages));
  }, [selectedIdx, filteredDescSteps, totalTimelinePages]);

  // Keyboard scrubbing: [ / ] or Alt+ArrowUp / Alt+ArrowDown
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.altKey && e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(Math.max(0, steps.length - 1), i + 1));
        return;
      }
      if (e.altKey && e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(0, i - 1));
        return;
      }
      if (isEditing || connectOpen || markOpen || forkOpen) return;
      if (e.key === "[") {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "]") {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(Math.max(0, steps.length - 1), i + 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [steps.length, connectOpen, markOpen, forkOpen]);

  const toggleTheme = () => {
    const next = mode === "dark" ? "light" : "dark";
    setMode(next);
    localStorage.setItem("kumo-theme", next);
    document.documentElement.setAttribute("data-mode", next);
  };

  const loadTimeline = useCallback(
    async (jumpToLatest = false) => {
      try {
        const [hRes, tRes] = await Promise.all([
          fetch("/api/health"),
          fetch("/api/timeline"),
        ]);
        if (hRes.ok) {
          const h: HealthResponse = await hRes.json();
          setHealth(h);
          if (h.pg_url) {
            setConnectUrl(h.pg_url);
            upsertSavedConnection(h.pg_url, h.is_external);
          }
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
    },
    [upsertSavedConnection]
  );

  useEffect(() => {
    loadTimeline(true);
  }, [loadTimeline]);

  const syncHistory = useCallback(async (silent = false) => {
    if (!silent) setSyncing(true);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      if (!res.ok) {
        if (!silent) setExecError("Failed to sync history from blood-pg");
        return;
      }
      const data: TimelineResponse = await res.json();
      setSteps((prev) => {
        const wasAtLatest = prev.length === 0 || selectedIdx >= prev.length - 1;
        if (wasAtLatest && data.steps.length > prev.length) {
          setSelectedIdx(data.steps.length - 1);
        }
        return data.steps;
      });
      setHealth({
        ok: true,
        pg_url: data.pg_url,
        steps_count: data.steps.length,
        is_external: data.is_external,
      });
    } catch (err) {
      if (!silent) setExecError(String(err));
    } finally {
      if (!silent) setSyncing(false);
    }
  }, [selectedIdx]);

  // Live Watch auto-sync polling every 2s
  useEffect(() => {
    if (!liveWatch) return;
    const id = window.setInterval(() => {
      syncHistory(true);
    }, 2000);
    return () => window.clearInterval(id);
  }, [liveWatch, syncHistory]);

  // Reset table pagination/sort when switching step or table
  useEffect(() => {
    setTableOffset(0);
    setSortCol(null);
  }, [selectedStep?.mark, selectedTable]);

  // Lazy fetch database snapshot AS OF selected step for ONLY selectedTable + page
  useEffect(() => {
    if (!selectedStep?.mark || tab !== "state") return;
    let cancelled = false;
    setStateLoading(true);
    fetch("/api/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mark: selectedStep.mark,
        table: selectedTable,
        limit: TABLE_PAGE_SIZE,
        offset: tableOffset,
      }),
    })
      .then((r) => r.json())
      .then((data: StateResponse) => {
        if (cancelled) return;
        setStateSnap(data);
        if (data.active_table && data.active_table.name !== selectedTable) {
          setSelectedTable(data.active_table.name);
        } else if (!data.active_table && data.tables.length === 0) {
          setSelectedTable("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStateSnap({
            mark: selectedStep.mark,
            tables: [],
            active_table: null,
            error: String(err),
          });
        }
      })
      .finally(() => {
        if (!cancelled) setStateLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedStep?.mark, tab, selectedTable, tableOffset, steps.length]);

  // Fetch cumulative diff when Diff tab is in cumulative mode
  useEffect(() => {
    if (!selectedStep?.mark || tab !== "diff" || diffMode !== "cumulative") return;
    let cancelled = false;
    setCumDiffLoading(true);
    fetch("/api/diff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mark: selectedStep.mark }),
    })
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

  const connectToDatabase = async (
    targetUrl: string,
    external: boolean,
    customName?: string
  ) => {
    const trimmed = targetUrl.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setConnectError("");
    setExecError("");
    setAsOfResult(null);
    try {
      const res = await fetch("/api/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pg_url: trimmed,
          is_external: external,
        }),
      });
      const data: ConnectResponse = await res.json();
      if (!res.ok || !data.ok) {
        const msg = data.error || "Could not connect to database";
        setConnectError(msg);
        setExecError(msg);
        return;
      }
      upsertSavedConnection(trimmed, data.is_external, customName);
      setHealth({
        ok: true,
        pg_url: data.pg_url,
        steps_count: data.steps.length,
        is_external: data.is_external,
      });
      setConnectUrl(trimmed);
      setConnectName("");
      setSteps(data.steps);
      setSelectedIdx(Math.max(0, data.steps.length - 1));
      setSelectedTable("");
      setTableOffset(0);
      setStateSnap(null);
      setCumDiff(null);
      setTab(data.is_external ? "state" : "diff");
      setDiffMode(data.is_external ? "cumulative" : "step");
      setConnectOpen(false);
    } catch (err) {
      const msg = String(err);
      setConnectError(msg);
      setExecError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateMark = async () => {
    if (!markNameInput.trim() || busy) return;
    setBusy(true);
    setMarkError("");
    try {
      const res = await fetch("/api/mark", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: markNameInput.trim() }),
      });
      const data: CreateMarkResponse = await res.json();
      if (!res.ok || !data.ok) {
        setMarkError(data.error || "Failed to create mark");
        return;
      }
      setSteps((prev) => {
        const next = [...prev, data.step];
        setSelectedIdx(next.length - 1);
        return next;
      });
      setMarkNameInput("");
      setMarkOpen(false);
    } catch (err) {
      setMarkError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForkRestore = async () => {
    if (!selectedStep?.mark || busy) return;
    setBusy(true);
    setForkResult(null);
    try {
      const res = await fetch("/api/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mark: selectedStep.mark,
          filename: forkFilename.trim(),
        }),
      });
      const data: RestoreResponse = await res.json();
      setForkResult(data);
    } catch (err) {
      setForkResult({ ok: false, file: "", time: "", error: String(err) });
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
      setSelectedTable("");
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

  const sortedActiveRows = useMemo(() => {
    const rows = stateSnap?.active_table?.rows ?? [];
    if (sortCol === null) return rows;
    const copy = [...rows];
    copy.sort((a, b) => {
      const va = a[sortCol] ?? "";
      const vb = b[sortCol] ?? "";
      const na = Number(va);
      const nb = Number(vb);
      let cmp = 0;
      if (va !== "" && vb !== "" && !Number.isNaN(na) && !Number.isNaN(nb)) {
        cmp = na - nb;
      } else {
        cmp = va.localeCompare(vb);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [stateSnap?.active_table?.rows, sortCol, sortDir]);

  const inspectorTabs = useMemo(
    () => [
      { value: "diff", label: "Diff" },
      { value: "state", label: "State" },
      { value: "action", label: "Action & Result" },
    ],
    []
  );

  const diffModeTabs = useMemo(
    () => [
      { value: "step", label: "This Step" },
      {
        value: "cumulative",
        label: `Since ${selectedStep?.mark ?? "mark"} → Latest`,
      },
    ],
    [selectedStep?.mark]
  );

  const timelineFilterTabs = useMemo(
    () => [
      { value: "all", label: `All (${steps.length})` },
      { value: "marks", label: `Marks (${marksCount})` },
    ],
    [steps.length, marksCount]
  );

  const activeConnKey = useMemo(() => {
    if (!health?.pg_url) return "";
    const match = savedConnections.find(
      (c) => redactUrlDisplay(c.pg_url) === health.pg_url || c.pg_url === health.pg_url
    );
    return match?.pg_url ?? "";
  }, [health?.pg_url, savedConnections]);

  const activeSnap = stateSnap?.active_table ?? null;
  const tableTotalPages = activeSnap
    ? Math.max(1, Math.ceil(activeSnap.total_rows / TABLE_PAGE_SIZE))
    : 1;
  const tableCurrentPage = Math.floor(tableOffset / TABLE_PAGE_SIZE) + 1;

  return (
    <div className="flex h-screen flex-col bg-kumo-canvas text-kumo-default">
      {/* Top Bar */}
      <Surface className="flex flex-wrap items-center justify-between gap-3 rounded-none border-x-0 border-t-0 border-b border-kumo-line px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-kumo-brand text-white">
            <ClockCounterClockwiseIcon size={18} weight="bold" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-kumo-default">
              SQL Redux DevTools
            </div>
            <div className="font-mono text-[11px] text-kumo-subtle">
              blood-pg time-travel &amp; diff inspector
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={health?.ok ? (isExternal ? "info" : "success") : "error"}>
            {health?.ok
              ? `${isExternal ? "external" : "local"} · ${steps.length} pts`
              : "disconnected"}
          </Badge>

          {savedConnections.length > 0 && (
            <select
              aria-label="Switch saved database connection"
              className="h-8 max-w-[200px] truncate rounded-lg border border-kumo-line bg-kumo-control px-2.5 font-mono text-xs text-kumo-default outline-none focus:border-kumo-ring"
              disabled={busy}
              value={activeConnKey}
              onChange={(e) => {
                const chosen = savedConnections.find(
                  (c) => c.pg_url === e.target.value
                );
                if (chosen && chosen.pg_url !== activeConnKey) {
                  connectToDatabase(chosen.pg_url, chosen.is_external, chosen.name);
                }
              }}
            >
              {savedConnections.map((c) => (
                <option key={c.id} value={c.pg_url}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setConnectError("");
              setConnectName("");
              setConnectOpen(true);
            }}
            title={health?.pg_url || "Connect to an external blood-pg database"}
          >
            <PlugsConnectedIcon size={14} />
            Connect DB
          </Button>

          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => {
              setMarkError("");
              setMarkNameInput("");
              setMarkOpen(true);
            }}
            title="Create a named MARK at the current database state"
          >
            <BookmarkSimpleIcon size={14} />
            + Mark
          </Button>

          <Button
            variant="secondary"
            size="sm"
            disabled={syncing || busy}
            onClick={() => syncHistory(false)}
            title="Pull new external commits & marks from SHOW HISTORY ALL"
          >
            <ArrowsClockwiseIcon
              size={14}
              className={syncing ? "animate-spin" : ""}
            />
            Sync
          </Button>

          <Button
            variant={liveWatch ? "primary" : "secondary"}
            size="sm"
            onClick={() => setLiveWatch((v) => !v)}
            title="Auto-sync external commits every 2 seconds"
          >
            <BroadcastIcon
              size={14}
              className={liveWatch ? "animate-pulse" : ""}
            />
            Live
          </Button>

          {!isExternal &&
            DEMO_SCENARIOS.map((demo) => (
              <Button
                key={demo.id}
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => runDemo(demo)}
                title={demo.description}
              >
                <SparkleIcon size={14} />
                {demo.name}
              </Button>
            ))}

          {!isExternal && (
            <Button
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={handleReset}
            >
              <ArrowCounterClockwiseIcon size={14} />
              Reset DB
            </Button>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={toggleTheme}
            title="Toggle light/dark mode"
          >
            {mode === "dark" ? <SunIcon size={15} /> : <MoonIcon size={15} />}
          </Button>
        </div>
      </Surface>

      {/* Main Split */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[350px_1fr]">
        {/* Left: Action Timeline */}
        <aside className="flex min-h-0 flex-col border-b border-kumo-line bg-kumo-base lg:border-r lg:border-b-0">
          <div className="flex items-center justify-between gap-2 border-b border-kumo-line px-3 py-2">
            <span className="text-[11px] font-semibold tracking-wider text-kumo-subtle uppercase">
              Timeline ↓
            </span>
            <Tabs
              variant="segmented"
              size="sm"
              tabs={timelineFilterTabs}
              value={timelineFilter}
              onValueChange={(v) => {
                setTimelineFilter(v as TimelineFilter);
                setTimelinePage(1);
              }}
            />
          </div>

          {/* Scrubber */}
          <div className="space-y-2 border-b border-kumo-line bg-kumo-canvas/60 px-3 py-2.5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={selectedIdx <= 0}
                  onClick={() => setSelectedIdx(0)}
                  title="Jump to oldest"
                >
                  <SkipBackIcon size={13} />
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={selectedIdx <= 0}
                  onClick={() => setSelectedIdx((i) => Math.max(0, i - 1))}
                  title="Previous step ([ or Alt+↓)"
                >
                  <CaretLeftIcon size={13} />
                  Prev
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={selectedIdx >= steps.length - 1}
                  onClick={() =>
                    setSelectedIdx((i) => Math.min(steps.length - 1, i + 1))
                  }
                  title="Next step (] or Alt+↑)"
                >
                  Next
                  <CaretRightIcon size={13} />
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={selectedIdx >= steps.length - 1}
                  onClick={() => setSelectedIdx(Math.max(0, steps.length - 1))}
                  title="Jump to latest"
                >
                  <SkipForwardIcon size={13} />
                </Button>
              </div>
              <span className="font-mono text-[11px] text-kumo-subtle tabular-nums">
                {steps.length > 0
                  ? `${selectedIdx} / ${steps.length - 1}`
                  : "0 / 0"}
              </span>
            </div>
            <input
              type="range"
              aria-label="Timeline scrubber"
              className="w-full cursor-pointer accent-orange-500"
              min={0}
              max={Math.max(0, steps.length - 1)}
              value={selectedIdx}
              onChange={(e) => setSelectedIdx(Number(e.target.value))}
              disabled={steps.length <= 1}
            />
          </div>

          {/* Step List (Descending Time, Paginated) */}
          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {pagedSteps.length === 0 ? (
              <div className="py-8 text-center text-xs text-kumo-subtle">
                No {timelineFilter === "marks" ? "marks" : "steps"} yet.
              </div>
            ) : (
              pagedSteps.map(({ step, idx }) => {
                const counts = summarizeStepCounts(step);
                const isActive = idx === selectedIdx;
                const isFuture = idx > selectedIdx;
                const shortTime = formatStepTime(step.timestamp);
                const markFlag = isStepMark(step);
                return (
                  <button
                    key={`${step.mark}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSelectedIdx(idx);
                      setAsOfResult(null);
                      if (
                        step.table_changes.length === 0 &&
                        step.sql.startsWith("-- ") &&
                        idx < steps.length - 1
                      ) {
                        setDiffMode("cumulative");
                      }
                    }}
                    className={`flex w-full cursor-pointer flex-col gap-1.5 rounded-lg border px-3 py-2 text-left transition ${
                      isActive
                        ? "border-kumo-brand bg-kumo-brand/10 ring-1 ring-kumo-brand/40"
                        : "border-transparent hover:bg-kumo-elevated"
                    } ${isFuture ? "opacity-50" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-xs font-semibold text-kumo-default">
                        #{idx} {step.label}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-kumo-subtle tabular-nums">
                        {shortTime ||
                          (idx > 0 ? `${step.duration_ms}ms` : "init")}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge variant={markFlag ? "info" : "secondary"}>
                        {step.mark}
                      </Badge>
                      {idx > 0 && step.duration_ms > 0 && (
                        <Badge variant="secondary">{step.duration_ms}ms</Badge>
                      )}
                      {counts.ddl > 0 && <Badge variant="purple">DDL</Badge>}
                      {counts.added > 0 && (
                        <Badge variant="success">+{counts.added}</Badge>
                      )}
                      {counts.changed > 0 && (
                        <Badge variant="warning">~{counts.changed}</Badge>
                      )}
                      {counts.removed > 0 && (
                        <Badge variant="error">-{counts.removed}</Badge>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Pagination Footer */}
          {totalTimelinePages > 1 && (
            <div className="flex items-center justify-between gap-2 border-t border-kumo-line bg-kumo-canvas/60 px-3 py-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={timelinePage <= 1}
                onClick={() => setTimelinePage((p) => Math.max(1, p - 1))}
              >
                <CaretLeftIcon size={13} />
                Prev
              </Button>
              <span className="font-mono text-[11px] text-kumo-subtle tabular-nums">
                Page {Math.min(timelinePage, totalTimelinePages)} /{" "}
                {totalTimelinePages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={timelinePage >= totalTimelinePages}
                onClick={() =>
                  setTimelinePage((p) => Math.min(totalTimelinePages, p + 1))
                }
              >
                Next
                <CaretRightIcon size={13} />
              </Button>
            </div>
          )}
        </aside>

        {/* Right: SQL Editor + Inspector */}
        <main className="flex min-h-0 min-w-0 flex-col">
          {/* SQL Editor */}
          <div className="space-y-2.5 border-b border-kumo-line bg-kumo-base/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Input
                  size="sm"
                  aria-label="Action label"
                  className="w-60"
                  placeholder="Optional action label (e.g. Refund Bob)"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
                <span className="text-xs text-kumo-subtle">
                  ⌘Enter run · [ / ] scrub
                </span>
              </div>

              <div className="flex items-center gap-2">
                {selectedStep?.mark && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy || !sql.trim()}
                    onClick={handleQueryAsOf}
                    title={`Run read-only query against database as of ${selectedStep.mark}`}
                  >
                    <ClockCounterClockwiseIcon size={14} />
                    Query As-Of
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  disabled={busy || !sql.trim()}
                  onClick={handleExec}
                >
                  <PlayIcon size={14} weight="fill" />
                  {busy ? "Running..." : "Run & Mark"}
                </Button>
              </div>
            </div>

            <textarea
              aria-label="SQL query editor"
              className="min-h-[84px] max-h-[220px] w-full resize-y rounded-lg border border-kumo-line bg-kumo-control px-3 py-2 font-mono text-xs leading-relaxed text-kumo-default outline-none focus:border-kumo-ring"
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

            {execError && (
              <Banner
                variant="error"
                size="sm"
                icon={<WarningCircleIcon size={16} />}
                title="SQL Error"
                description={execError}
              />
            )}
          </div>

          {/* Inspector Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-kumo-line bg-kumo-base px-4 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <Tabs
                variant="segmented"
                size="sm"
                tabs={inspectorTabs}
                value={tab}
                onValueChange={(v) => setTab(v as InspectorTab)}
              />
              {selectedStep && (
                <Badge variant={isHistorical ? "warning" : "secondary"}>
                  {isHistorical ? "Time-Traveling" : "Latest"} @ #{selectedIdx} (
                  {selectedStep.mark})
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tab === "diff" && (
                <Tabs
                  variant="segmented"
                  size="sm"
                  tabs={diffModeTabs}
                  value={diffMode}
                  onValueChange={(v) => setDiffMode(v as DiffMode)}
                />
              )}
              {selectedStep?.mark && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setForkResult(null);
                    setForkFilename("");
                    setForkOpen(true);
                  }}
                  title="Fork/Restore database at this step into a new .db file"
                >
                  <GitBranchIcon size={14} />
                  Fork DB
                </Button>
              )}
            </div>
          </div>

          {/* Inspector Body */}
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {tab === "diff" && (
              <>
                {diffMode === "cumulative" && cumDiffLoading ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-kumo-subtle">
                    <Loader size="sm" />
                    <span>Computing live SHOW CHANGES diff...</span>
                  </div>
                ) : activeTableChanges.length === 0 &&
                  activeRowDiffs.length === 0 ? (
                  <Empty
                    icon={<GitDiffIcon size={28} />}
                    title={
                      selectedIdx === 0 && diffMode === "step"
                        ? "Initial baseline (@@INIT)"
                        : "No changes in this range"
                    }
                    description={
                      selectedIdx === 0 && diffMode === "step"
                        ? "Run SQL above or click a Demo scenario to start recording time-travel diffs."
                        : "No table schemas or rows were modified."
                    }
                  />
                ) : (
                  <>
                    <LayerCard>
                      <LayerCard.Secondary className="flex items-center justify-between">
                        <span className="flex items-center gap-2 font-semibold text-kumo-default">
                          <GitDiffIcon size={15} />
                          {diffMode === "step"
                            ? `Table & Schema Changes in #${selectedIdx}`
                            : `Cumulative Changes Since ${selectedStep?.mark} → Latest`}
                        </span>
                        <Badge variant="secondary">
                          {activeTableChanges.length} object(s)
                        </Badge>
                      </LayerCard.Secondary>
                      <LayerCard.Primary className="space-y-2.5">
                        {activeTableChanges.map((tc, i) => (
                          <div
                            key={`${tc.name}-${i}`}
                            className="rounded-lg border border-kumo-line bg-kumo-canvas p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-xs font-semibold text-kumo-default">
                                <span className="mr-1.5 font-normal text-kumo-subtle">
                                  {tc.kind}
                                </span>
                                {tc.name}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {tc.added > 0 && (
                                  <Badge variant="success">
                                    +{tc.added} added
                                  </Badge>
                                )}
                                {tc.changed > 0 && (
                                  <Badge variant="warning">
                                    ~{tc.changed} changed
                                  </Badge>
                                )}
                                {tc.removed > 0 && (
                                  <Badge variant="error">
                                    -{tc.removed} removed
                                  </Badge>
                                )}
                              </div>
                            </div>
                            {tc.structure.trim().length > 0 && (
                              <pre className="mt-2 overflow-x-auto rounded bg-kumo-elevated/60 p-2 font-mono text-xs leading-relaxed">
                                {tc.structure.split("\n").map((line, li) => (
                                  <div
                                    key={li}
                                    className={
                                      line.startsWith("+")
                                        ? "text-emerald-500 dark:text-emerald-400"
                                        : line.startsWith("-")
                                        ? "text-rose-500 dark:text-rose-400"
                                        : "text-kumo-subtle"
                                    }
                                  >
                                    {line}
                                  </div>
                                ))}
                              </pre>
                            )}
                          </div>
                        ))}
                      </LayerCard.Primary>
                    </LayerCard>

                    {activeRowDiffs.map((trd) => (
                      <LayerCard key={trd.table_name}>
                        <LayerCard.Secondary className="flex items-center justify-between">
                          <span className="flex items-center gap-2 font-mono text-xs font-semibold text-kumo-default">
                            <TableIcon size={15} />
                            {trd.table_name} — Row Diffs
                          </span>
                          <Badge variant="secondary">
                            {trd.rows.length} row(s)
                          </Badge>
                        </LayerCard.Secondary>
                        <LayerCard.Primary className="space-y-2.5">
                          {trd.rows.map((r, ri) => (
                            <RowDiffCard key={ri} row={r} />
                          ))}
                        </LayerCard.Primary>
                      </LayerCard>
                    ))}
                  </>
                )}
              </>
            )}

            {tab === "state" && (
              <>
                {stateLoading ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-kumo-subtle">
                    <Loader size="sm" />
                    <span>Loading snapshot AS OF {selectedStep?.mark}...</span>
                  </div>
                ) : stateSnap?.error ? (
                  <Banner
                    variant="error"
                    icon={<WarningCircleIcon size={16} />}
                    title="Snapshot Error"
                    description={stateSnap.error}
                  />
                ) : !stateSnap || stateSnap.tables.length === 0 ? (
                  <Empty
                    icon={<DatabaseIcon size={28} />}
                    title="No tables at this point in time"
                    description={`No user tables existed at ${selectedStep?.mark ?? "this step"}.`}
                  />
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      {stateSnap.tables.map((t) => (
                        <Button
                          key={t.name}
                          size="sm"
                          variant={
                            activeSnap?.name === t.name
                              ? "primary"
                              : "secondary"
                          }
                          onClick={() => setSelectedTable(t.name)}
                        >
                          <TableIcon size={13} />
                          {t.name} ({t.row_count})
                        </Button>
                      ))}
                    </div>

                    {activeSnap && (
                      <LayerCard>
                        <LayerCard.Secondary className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                          <span className="font-semibold text-kumo-default">
                            {activeSnap.name} @ {stateSnap.mark}
                          </span>
                          <div className="flex items-center gap-2">
                            <Badge variant="info">
                              {activeSnap.total_rows === 0
                                ? "0 rows"
                                : `${activeSnap.offset + 1}–${Math.min(
                                    activeSnap.offset + activeSnap.row_count,
                                    activeSnap.total_rows
                                  )} of ${activeSnap.total_rows}`}
                            </Badge>
                            {tableTotalPages > 1 && (
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  disabled={tableCurrentPage <= 1}
                                  onClick={() =>
                                    setTableOffset((o) =>
                                      Math.max(0, o - TABLE_PAGE_SIZE)
                                    )
                                  }
                                >
                                  <CaretLeftIcon size={12} />
                                </Button>
                                <span className="px-1 text-[11px] text-kumo-subtle tabular-nums">
                                  {tableCurrentPage}/{tableTotalPages}
                                </span>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  disabled={tableCurrentPage >= tableTotalPages}
                                  onClick={() =>
                                    setTableOffset((o) => o + TABLE_PAGE_SIZE)
                                  }
                                >
                                  <CaretRightIcon size={12} />
                                </Button>
                              </div>
                            )}
                          </div>
                        </LayerCard.Secondary>
                        <LayerCard.Primary className="overflow-x-auto p-0">
                          <Table>
                            <Table.Header>
                              <Table.Row>
                                {activeSnap.columns.map((c, ci) => (
                                  <Table.Head
                                    key={`${c}-${ci}`}
                                    className="cursor-pointer select-none font-mono text-xs hover:text-kumo-default"
                                    onClick={() => {
                                      if (sortCol === ci) {
                                        setSortDir((d) =>
                                          d === "asc" ? "desc" : "asc"
                                        );
                                      } else {
                                        setSortCol(ci);
                                        setSortDir("asc");
                                      }
                                    }}
                                  >
                                    <span className="inline-flex items-center gap-1">
                                      {c}
                                      {sortCol === ci &&
                                        (sortDir === "asc" ? (
                                          <ArrowUpIcon size={11} />
                                        ) : (
                                          <ArrowDownIcon size={11} />
                                        ))}
                                    </span>
                                  </Table.Head>
                                ))}
                              </Table.Row>
                            </Table.Header>
                            <Table.Body>
                              {sortedActiveRows.length === 0 ? (
                                <Table.Row>
                                  <Table.Cell
                                    colSpan={Math.max(
                                      1,
                                      activeSnap.columns.length
                                    )}
                                    className="py-6 text-center text-kumo-subtle"
                                  >
                                    (0 rows)
                                  </Table.Cell>
                                </Table.Row>
                              ) : (
                                sortedActiveRows.map((r, ri) => (
                                  <Table.Row key={ri}>
                                    {r.map((cell, ci) => (
                                      <Table.Cell
                                        key={ci}
                                        className="font-mono text-xs whitespace-nowrap"
                                      >
                                        {cell === null ? (
                                          <span className="italic text-kumo-subtle">
                                            NULL
                                          </span>
                                        ) : (
                                          cell
                                        )}
                                      </Table.Cell>
                                    ))}
                                  </Table.Row>
                                ))
                              )}
                            </Table.Body>
                          </Table>
                        </LayerCard.Primary>
                      </LayerCard>
                    )}
                  </>
                )}
              </>
            )}

            {tab === "action" && (
              <>
                {asOfResult && (
                  <LayerCard>
                    <LayerCard.Secondary className="flex items-center justify-between font-mono text-xs">
                      <span className="font-semibold text-kumo-default">
                        As-Of Query Result @ {asOfResult.mark}
                      </span>
                      <Badge variant="info">{asOfResult.duration_ms}ms</Badge>
                    </LayerCard.Secondary>
                    <LayerCard.Primary className="space-y-3">
                      {asOfResult.results.map((r, i) => (
                        <ResultGrid key={i} result={r} />
                      ))}
                    </LayerCard.Primary>
                  </LayerCard>
                )}

                {selectedStep && (
                  <>
                    <LayerCard>
                      <LayerCard.Secondary className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
                        <span className="flex items-center gap-2 font-semibold text-kumo-default">
                          <CodeIcon size={15} />
                          Action #{selectedIdx}: {selectedStep.label}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSql(selectedStep.sql)}
                            title="Copy this step's SQL into the editor above"
                          >
                            <CopySimpleIcon size={13} />
                            Load into Editor
                          </Button>
                          <Badge variant="secondary">{selectedStep.mark}</Badge>
                          <Badge variant="secondary">
                            {selectedStep.duration_ms}ms
                          </Badge>
                        </div>
                      </LayerCard.Secondary>
                      <LayerCard.Primary>
                        <pre className="m-0 overflow-x-auto font-mono text-xs leading-relaxed whitespace-pre-wrap text-kumo-default">
                          {selectedStep.sql}
                        </pre>
                      </LayerCard.Primary>
                    </LayerCard>

                    {selectedStep.results.map((r, i) => (
                      <ResultGrid key={i} result={r} />
                    ))}
                  </>
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Connect External DB Dialog */}
      <LayerDialog.Root open={connectOpen} onOpenChange={setConnectOpen}>
        <LayerDialog.Content size="base">
          <LayerDialog.Title>
            <span className="flex items-center gap-2">
              <PlugsConnectedIcon size={18} />
              Connect to External blood-pg Database
            </span>
          </LayerDialog.Title>
          <LayerDialog.Description>
            Switch between saved blood-pg servers or add a new connection.
            Existing commits and MARKs are hydrated non-destructively from SHOW
            HISTORY ALL.
          </LayerDialog.Description>
          <LayerDialog.Body>
            <div className="space-y-4">
              {savedConnections.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold tracking-wider text-kumo-subtle uppercase">
                    Saved Connections
                  </div>
                  <div className="max-h-44 space-y-1.5 overflow-y-auto">
                    {savedConnections.map((conn) => {
                      const isCurrent = activeConnKey === conn.pg_url;
                      return (
                        <div
                          key={conn.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                            isCurrent
                              ? "border-kumo-brand bg-kumo-brand/10"
                              : "border-kumo-line bg-kumo-canvas"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-kumo-default">
                                {conn.name}
                              </span>
                              <Badge
                                variant={
                                  conn.is_external ? "info" : "success"
                                }
                              >
                                {conn.is_external ? "external" : "local"}
                              </Badge>
                              {isCurrent && (
                                <Badge variant="secondary">active</Badge>
                              )}
                            </div>
                            <div className="truncate font-mono text-[11px] text-kumo-subtle">
                              {redactUrlDisplay(conn.pg_url)}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {!isCurrent && (
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={busy}
                                onClick={() =>
                                  connectToDatabase(
                                    conn.pg_url,
                                    conn.is_external,
                                    conn.name
                                  )
                                }
                              >
                                Switch
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() => removeSavedConnection(conn.id)}
                              title="Remove saved connection"
                            >
                              <TrashIcon size={14} />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-3 border-t border-kumo-line pt-3">
                <div className="text-xs font-semibold tracking-wider text-kumo-subtle uppercase">
                  Add / Connect New Database
                </div>
                <Input
                  size="base"
                  label="Connection Name (optional)"
                  value={connectName}
                  onChange={(e) => setConnectName(e.target.value)}
                  placeholder="e.g. Northwind (:5434)"
                />
                <Input
                  size="base"
                  label="PostgreSQL Connection URL"
                  className="font-mono text-xs"
                  value={connectUrl}
                  onChange={(e) => setConnectUrl(e.target.value)}
                  placeholder="postgres://postgres@127.0.0.1:5434/postgres?sslmode=disable"
                />

                <label className="flex cursor-pointer items-center gap-2 text-xs text-kumo-default">
                  <input
                    type="checkbox"
                    checked={connectExternal}
                    onChange={(e) => setConnectExternal(e.target.checked)}
                    className="rounded border-kumo-line"
                  />
                  <span>
                    Safe external mode (hides Reset DB &amp; Demo buttons to
                    prevent accidental table drops)
                  </span>
                </label>
              </div>

              {connectError && (
                <Banner
                  variant="error"
                  size="sm"
                  icon={<WarningCircleIcon size={16} />}
                  title="Connection Failed"
                  description={connectError}
                />
              )}
            </div>
          </LayerDialog.Body>
          <LayerDialog.Actions dismissLabel="Cancel">
            <LayerDialog.Action
              loading={busy}
              disabled={busy || !connectUrl.trim()}
              onClick={() =>
                connectToDatabase(connectUrl, connectExternal, connectName)
              }
            >
              Connect &amp; Save
            </LayerDialog.Action>
          </LayerDialog.Actions>
        </LayerDialog.Content>
      </LayerDialog.Root>

      {/* + Mark Dialog */}
      <LayerDialog.Root open={markOpen} onOpenChange={setMarkOpen}>
        <LayerDialog.Content size="sm">
          <LayerDialog.Title>
            <span className="flex items-center gap-2">
              <BookmarkSimpleIcon size={18} />
              Create Named Mark
            </span>
          </LayerDialog.Title>
          <LayerDialog.Description>
            Record a named blood-pg MARK at the current database state so you
            can diff or restore to it later.
          </LayerDialog.Description>
          <LayerDialog.Body>
            <div className="space-y-3">
              <Input
                size="base"
                label="Mark Name"
                value={markNameInput}
                onChange={(e) => setMarkNameInput(e.target.value)}
                placeholder="e.g. before-price-migration"
              />
              {markError && (
                <Banner
                  variant="error"
                  size="sm"
                  icon={<WarningCircleIcon size={16} />}
                  title="Mark Failed"
                  description={markError}
                />
              )}
            </div>
          </LayerDialog.Body>
          <LayerDialog.Actions dismissLabel="Cancel">
            <LayerDialog.Action
              loading={busy}
              disabled={busy || !markNameInput.trim()}
              onClick={handleCreateMark}
            >
              Create Mark
            </LayerDialog.Action>
          </LayerDialog.Actions>
        </LayerDialog.Content>
      </LayerDialog.Root>

      {/* Fork / Restore DB Dialog */}
      <LayerDialog.Root open={forkOpen} onOpenChange={setForkOpen}>
        <LayerDialog.Content size="base">
          <LayerDialog.Title>
            <span className="flex items-center gap-2">
              <GitBranchIcon size={18} />
              Fork Database from #{selectedIdx}
            </span>
          </LayerDialog.Title>
          <LayerDialog.Description>
            Runs blood-pg RESTORE to materialize a new standalone .db file at{" "}
            {selectedStep?.mark ?? "this step"} without modifying the live
            database.
          </LayerDialog.Description>
          <LayerDialog.Body>
            <div className="space-y-3">
              <Input
                size="base"
                label="Target Filename (optional, placed next to live .db)"
                className="font-mono text-xs"
                value={forkFilename}
                onChange={(e) => setForkFilename(e.target.value)}
                placeholder="Leave blank for auto-timestamped filename, or e.g. branch-v1.db"
              />
              {forkResult &&
                (forkResult.ok ? (
                  <Banner
                    variant="default"
                    size="sm"
                    icon={<GitBranchIcon size={16} />}
                    title="Fork Created"
                    description={`Restored to ${forkResult.file} (state @ ${forkResult.time}). Start it with: pgd "${forkResult.file}" 5435`}
                  />
                ) : (
                  <Banner
                    variant="error"
                    size="sm"
                    icon={<WarningCircleIcon size={16} />}
                    title="Restore Failed"
                    description={forkResult.error}
                  />
                ))}
            </div>
          </LayerDialog.Body>
          <LayerDialog.Actions dismissLabel="Close">
            <LayerDialog.Action
              loading={busy}
              disabled={busy || !selectedStep?.mark}
              onClick={handleForkRestore}
            >
              Create Fork (.db)
            </LayerDialog.Action>
          </LayerDialog.Actions>
        </LayerDialog.Content>
      </LayerDialog.Root>
    </div>
  );
}
