import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Badge,
  Banner,
  Button,
  Input,
  LayerCard,
  Surface,
  Tabs,
} from "@cloudflare/kumo";
import {
  ArrowCounterClockwiseIcon,
  ArrowsClockwiseIcon,
  BookmarkSimpleIcon,
  BroadcastIcon,
  ClockCounterClockwiseIcon,
  CodeIcon,
  CopySimpleIcon,
  DatabaseIcon,
  GitBranchIcon,
  MoonIcon,
  PlayIcon,
  PlugsConnectedIcon,
  SparkleIcon,
  SunIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { DEMO_SCENARIOS, type DemoScenario } from "./demos";
import { ConnectDialog, ForkDialog, MarkDialog } from "./components/Dialogs";
import { DiffTab } from "./components/DiffTab";
import { ResultGrid } from "./components/ResultGrid";
import { SchemaDrawer } from "./components/SchemaDrawer";
import { StateTab } from "./components/StateTab";
import { TimelinePane } from "./components/TimelinePane";
import type {
  ConnectResponse,
  CreateMarkResponse,
  DiffRangeResponse,
  DiffResponse,
  HealthResponse,
  QueryAsOfResponse,
  RestoreResponse,
  SchemaResponse,
  StateResponse,
  StepDto,
  TableChangeDto,
  TableRowDiffDto,
  TimelineResponse,
} from "./types";
import {
  defaultConnName,
  isStepMark,
  loadSavedConnections,
  redactUrlDisplay,
  saveSavedConnections,
  TABLE_PAGE_SIZE,
  type SavedConnection,
} from "./utils";

type InspectorTab = "diff" | "state" | "action";
type DiffMode = "step" | "cumulative" | "range";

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

  const [sql, setSql] = useState<string>(
    "UPDATE accounts SET balance = balance - 50 WHERE id = 1;\nUPDATE accounts SET balance = balance + 50 WHERE id = 2;"
  );
  const [label, setLabel] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  const [execError, setExecError] = useState<string>("");

  // State tab
  const [stateSnap, setStateSnap] = useState<StateResponse | null>(null);
  const [stateLoading, setStateLoading] = useState<boolean>(false);
  const [selectedTable, setSelectedTable] = useState<string>("");
  const [tableOffset, setTableOffset] = useState<number>(0);

  // Diff & As-Of
  const [cumDiff, setCumDiff] = useState<DiffResponse | null>(null);
  const [cumDiffLoading, setCumDiffLoading] = useState<boolean>(false);
  const [rangeFrom, setRangeFrom] = useState<string>("");
  const [rangeTo, setRangeTo] = useState<string>("now");
  const [rangeDiff, setRangeDiff] = useState<DiffRangeResponse | null>(null);
  const [rangeDiffLoading, setRangeDiffLoading] = useState<boolean>(false);
  const [asOfResult, setAsOfResult] = useState<QueryAsOfResponse | null>(null);

  // Schema drawer
  const [schemaOpen, setSchemaOpen] = useState<boolean>(false);
  const [schemaData, setSchemaData] = useState<SchemaResponse | null>(null);
  const [schemaLoading, setSchemaLoading] = useState<boolean>(false);

  // Saved Connections & Dialogs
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

  const [syncing, setSyncing] = useState<boolean>(false);
  const [liveWatch, setLiveWatch] = useState<boolean>(false);

  const [markOpen, setMarkOpen] = useState<boolean>(false);
  const [markNameInput, setMarkNameInput] = useState<string>("");
  const [markError, setMarkError] = useState<string>("");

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
        saveSavedConnections(next);
        return next;
      });
    },
    []
  );

  const removeSavedConnection = useCallback((id: string) => {
    setSavedConnections((prev) => {
      const next = prev.filter((c) => c.id !== id);
      saveSavedConnections(next);
      return next;
    });
  }, []);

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

  const syncHistory = useCallback(
    async (silent = false) => {
      if (!silent) setSyncing(true);
      try {
        const res = await fetch("/api/sync", { method: "POST" });
        if (!res.ok) {
          if (!silent) setExecError("Failed to sync history from blood-pg");
          return;
        }
        const data: TimelineResponse = await res.json();
        setSteps((prev) => {
          const wasAtLatest =
            prev.length === 0 || selectedIdx >= prev.length - 1;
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
    },
    [selectedIdx]
  );

  useEffect(() => {
    if (!liveWatch) return;
    const id = window.setInterval(() => {
      syncHistory(true);
    }, 2000);
    return () => window.clearInterval(id);
  }, [liveWatch, syncHistory]);

  useEffect(() => {
    setTableOffset(0);
  }, [selectedStep?.mark, selectedTable]);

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

  useEffect(() => {
    if (!selectedStep?.mark || tab !== "diff" || diffMode !== "cumulative")
      return;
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

  useEffect(() => {
    if (!selectedStep?.mark || tab !== "diff" || diffMode !== "range") return;
    if (!rangeFrom) return;
    let cancelled = false;
    setRangeDiffLoading(true);
    fetch("/api/diff-range", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from_mark: rangeFrom, to_mark: rangeTo }),
    })
      .then((r) => r.json())
      .then((data: DiffRangeResponse) => {
        if (!cancelled) setRangeDiff(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setRangeDiff({
            from_mark: rangeFrom,
            to_mark: rangeTo,
            table_changes: [],
            row_diffs: [],
            error: String(err),
          });
        }
      })
      .finally(() => {
        if (!cancelled) setRangeDiffLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedStep?.mark, tab, diffMode, rangeFrom, rangeTo, steps.length]);

  useEffect(() => {
    if (!schemaOpen || !selectedStep?.mark) return;
    let cancelled = false;
    setSchemaLoading(true);
    fetch("/api/schema", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mark: selectedStep.mark }),
    })
      .then((r) => r.json())
      .then((data: SchemaResponse) => {
        if (!cancelled) setSchemaData(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setSchemaData({
            mark: selectedStep.mark,
            tables: [],
            error: String(err),
          });
        }
      })
      .finally(() => {
        if (!cancelled) setSchemaLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [schemaOpen, selectedStep?.mark, steps.length]);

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
        body: JSON.stringify({ pg_url: trimmed, is_external: external }),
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
      setForkResult(await res.json());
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
    if (diffMode === "range") return rangeDiff?.table_changes ?? [];
    if (diffMode === "cumulative") return cumDiff?.table_changes ?? [];
    return selectedStep?.table_changes ?? [];
  }, [diffMode, rangeDiff, cumDiff, selectedStep]);

  const activeRowDiffs: TableRowDiffDto[] = useMemo(() => {
    if (diffMode === "range") return rangeDiff?.row_diffs ?? [];
    if (diffMode === "cumulative") return cumDiff?.row_diffs ?? [];
    return selectedStep?.row_diffs ?? [];
  }, [diffMode, rangeDiff, cumDiff, selectedStep]);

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
      { value: "range", label: "Compare A → B" },
      {
        value: "cumulative",
        label: `Since ${selectedStep?.mark ?? "mark"} → Latest`,
      },
    ],
    [selectedStep?.mark]
  );

  const openRangeForStep = useCallback(
    (idx: number) => {
      if (steps.length === 0) return;
      let prevIdx = idx - 1;
      while (prevIdx > 0 && !isStepMark(steps[prevIdx])) {
        prevIdx -= 1;
      }
      const fromIdx = Math.max(0, prevIdx);
      setRangeFrom(steps[fromIdx]?.mark ?? "");
      setRangeTo(steps[idx]?.mark ?? "now");
    },
    [steps]
  );

  const activeConnKey = useMemo(() => {
    if (!health?.pg_url) return "";
    const match = savedConnections.find(
      (c) =>
        redactUrlDisplay(c.pg_url) === health.pg_url ||
        c.pg_url === health.pg_url
    );
    return match?.pg_url ?? "";
  }, [health?.pg_url, savedConnections]);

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
                  connectToDatabase(
                    chosen.pg_url,
                    chosen.is_external,
                    chosen.name
                  );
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
        <TimelinePane
          steps={steps}
          selectedIdx={selectedIdx}
          onScrub={setSelectedIdx}
          onSelect={(idx, step) => {
            setSelectedIdx(idx);
            setAsOfResult(null);
            if (step.table_changes.length === 0 && step.sql.startsWith("-- ")) {
              if (idx > 0) {
                openRangeForStep(idx);
                setDiffMode("range");
              } else if (idx < steps.length - 1) {
                setDiffMode("cumulative");
              }
            }
          }}
        />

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
                <Button
                  variant={schemaOpen ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => setSchemaOpen((v) => !v)}
                  title="Browse tables, columns, and indexes (click to insert into SQL)"
                >
                  <DatabaseIcon size={14} />
                  Schema
                </Button>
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

            {schemaOpen && (
              <SchemaDrawer
                loading={schemaLoading}
                schema={schemaData}
                onInsertToken={(token) =>
                  setSql((prev) =>
                    prev.length === 0 || /[\s,(]$/.test(prev)
                      ? `${prev}${token}`
                      : `${prev} ${token}`
                  )
                }
                onPreviewTable={(tableName) =>
                  setSql(`SELECT * FROM ${tableName} LIMIT 50;`)
                }
              />
            )}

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
                  onValueChange={(v) => {
                    const next = v as DiffMode;
                    if (next === "range" && (!rangeFrom || !rangeTo)) {
                      openRangeForStep(selectedIdx);
                    }
                    setDiffMode(next);
                  }}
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
              <DiffTab
                diffMode={diffMode}
                loading={
                  diffMode === "range" ? rangeDiffLoading : cumDiffLoading
                }
                selectedIdx={selectedIdx}
                selectedStep={selectedStep}
                steps={steps}
                rangeFrom={rangeFrom}
                rangeTo={rangeTo}
                onRangeFromChange={setRangeFrom}
                onRangeToChange={setRangeTo}
                tableChanges={activeTableChanges}
                rowDiffs={activeRowDiffs}
              />
            )}

            {tab === "state" && (
              <StateTab
                loading={stateLoading}
                selectedStep={selectedStep}
                stateSnap={stateSnap}
                tableOffset={tableOffset}
                onSelectTable={setSelectedTable}
                onOffsetChange={setTableOffset}
              />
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

      <ConnectDialog
        open={connectOpen}
        onOpenChange={setConnectOpen}
        busy={busy}
        savedConnections={savedConnections}
        activeConnKey={activeConnKey}
        connectName={connectName}
        connectUrl={connectUrl}
        connectExternal={connectExternal}
        connectError={connectError}
        onNameChange={setConnectName}
        onUrlChange={setConnectUrl}
        onExternalChange={setConnectExternal}
        onConnect={connectToDatabase}
        onRemove={removeSavedConnection}
      />

      <MarkDialog
        open={markOpen}
        onOpenChange={setMarkOpen}
        busy={busy}
        markName={markNameInput}
        markError={markError}
        onNameChange={setMarkNameInput}
        onCreate={handleCreateMark}
      />

      <ForkDialog
        open={forkOpen}
        onOpenChange={setForkOpen}
        busy={busy}
        selectedIdx={selectedIdx}
        selectedStep={selectedStep}
        filename={forkFilename}
        result={forkResult}
        onFilenameChange={setForkFilename}
        onFork={handleForkRestore}
      />
    </div>
  );
}
