import React, { useEffect, useMemo, useState } from "react";
import { Badge, Button, Tabs } from "@cloudflare/kumo";
import {
  CaretLeftIcon,
  CaretRightIcon,
  SkipBackIcon,
  SkipForwardIcon,
} from "@phosphor-icons/react";
import type { StepDto } from "../types";
import {
  formatStepTime,
  isStepMark,
  summarizeStepCounts,
  TIMELINE_PAGE_SIZE,
} from "../utils";

export type TimelineFilter = "all" | "marks";

interface TimelinePaneProps {
  steps: StepDto[];
  selectedIdx: number;
  onSelect: (idx: number, step: StepDto) => void;
  onScrub: (idx: number) => void;
}

export function TimelinePane({
  steps,
  selectedIdx,
  onSelect,
  onScrub,
}: TimelinePaneProps) {
  const [filter, setFilter] = useState<TimelineFilter>("marks");
  const [page, setPage] = useState<number>(1);

  const marksCount = useMemo(
    () => steps.filter((s) => isStepMark(s)).length,
    [steps]
  );

  const filteredDescSteps = useMemo(() => {
    const mapped = steps.map((step, idx) => ({ step, idx }));
    const filtered =
      filter === "marks"
        ? mapped.filter(({ step }) => isStepMark(step))
        : mapped;
    return filtered.reverse();
  }, [steps, filter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredDescSteps.length / TIMELINE_PAGE_SIZE)
  );

  const pagedSteps = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * TIMELINE_PAGE_SIZE;
    return filteredDescSteps.slice(start, start + TIMELINE_PAGE_SIZE);
  }, [filteredDescSteps, page, totalPages]);

  useEffect(() => {
    const pos = filteredDescSteps.findIndex((item) => item.idx === selectedIdx);
    if (pos === -1) return;
    const targetPage = Math.floor(pos / TIMELINE_PAGE_SIZE) + 1;
    setPage(Math.min(Math.max(1, targetPage), totalPages));
  }, [selectedIdx, filteredDescSteps, totalPages]);

  const filterTabs = useMemo(
    () => [
      { value: "all", label: `All (${steps.length})` },
      { value: "marks", label: `Marks (${marksCount})` },
    ],
    [steps.length, marksCount]
  );

  return (
    <aside className="flex min-h-0 flex-col border-b border-kumo-line bg-kumo-base lg:border-r lg:border-b-0">
      <div className="flex items-center justify-between gap-2 border-b border-kumo-line px-3 py-2">
        <span className="text-[11px] font-semibold tracking-wider text-kumo-subtle uppercase">
          Timeline ↓
        </span>
        <Tabs
          variant="segmented"
          size="sm"
          tabs={filterTabs}
          value={filter}
          onValueChange={(v) => {
            setFilter(v as TimelineFilter);
            setPage(1);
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
              onClick={() => onScrub(0)}
              title="Jump to oldest"
            >
              <SkipBackIcon size={13} />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={selectedIdx <= 0}
              onClick={() => onScrub(Math.max(0, selectedIdx - 1))}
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
                onScrub(Math.min(steps.length - 1, selectedIdx + 1))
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
              onClick={() => onScrub(Math.max(0, steps.length - 1))}
              title="Jump to latest"
            >
              <SkipForwardIcon size={13} />
            </Button>
          </div>
          <span className="font-mono text-[11px] text-kumo-subtle tabular-nums">
            {steps.length > 0 ? `${selectedIdx} / ${steps.length - 1}` : "0 / 0"}
          </span>
        </div>
        <input
          type="range"
          aria-label="Timeline scrubber"
          className="w-full cursor-pointer accent-orange-500"
          min={0}
          max={Math.max(0, steps.length - 1)}
          value={selectedIdx}
          onChange={(e) => onScrub(Number(e.target.value))}
          disabled={steps.length <= 1}
        />
      </div>

      {/* Step List */}
      <div className="flex-1 space-y-1 overflow-y-auto p-2">
        {pagedSteps.length === 0 ? (
          <div className="py-8 text-center text-xs text-kumo-subtle">
            No {filter === "marks" ? "marks" : "steps"} yet.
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
                onClick={() => onSelect(idx, step)}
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
                    {shortTime || (idx > 0 ? `${step.duration_ms}ms` : "init")}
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
      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-2 border-t border-kumo-line bg-kumo-canvas/60 px-3 py-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <CaretLeftIcon size={13} />
            Prev
          </Button>
          <span className="font-mono text-[11px] text-kumo-subtle tabular-nums">
            Page {Math.min(page, totalPages)} / {totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
            <CaretRightIcon size={13} />
          </Button>
        </div>
      )}
    </aside>
  );
}
