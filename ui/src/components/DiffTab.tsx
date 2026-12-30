import React from "react";
import { Badge, Empty, LayerCard, Loader } from "@cloudflare/kumo";
import { GitDiffIcon, TableIcon } from "@phosphor-icons/react";
import type { StepDto, TableChangeDto, TableRowDiffDto } from "../types";
import { RowDiffCard } from "./RowDiffCard";

interface DiffTabProps {
  diffMode: "step" | "cumulative" | "range";
  loading: boolean;
  selectedIdx: number;
  selectedStep: StepDto | null;
  steps: StepDto[];
  rangeFrom: string;
  rangeTo: string;
  onRangeFromChange: (mark: string) => void;
  onRangeToChange: (mark: string) => void;
  tableChanges: TableChangeDto[];
  rowDiffs: TableRowDiffDto[];
}

export function DiffTab({
  diffMode,
  loading,
  selectedIdx,
  selectedStep,
  steps,
  rangeFrom,
  rangeTo,
  onRangeFromChange,
  onRangeToChange,
  tableChanges,
  rowDiffs,
}: DiffTabProps) {
  const rangeBar = diffMode === "range" && (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-kumo-line bg-kumo-base px-3 py-2 text-xs">
      <span className="font-semibold text-kumo-subtle">Compare:</span>
      <select
        aria-label="Compare from mark"
        className="h-8 max-w-[240px] rounded-lg border border-kumo-line bg-kumo-control px-2 font-mono text-xs text-kumo-default outline-none focus:border-kumo-ring"
        value={rangeFrom}
        onChange={(e) => onRangeFromChange(e.target.value)}
      >
        {steps.map((s, idx) => (
          <option key={`from-${s.mark}-${idx}`} value={s.mark}>
            #{idx} {s.label} ({s.mark})
          </option>
        ))}
      </select>
      <span className="font-mono text-kumo-subtle">→</span>
      <select
        aria-label="Compare to mark"
        className="h-8 max-w-[240px] rounded-lg border border-kumo-line bg-kumo-control px-2 font-mono text-xs text-kumo-default outline-none focus:border-kumo-ring"
        value={rangeTo}
        onChange={(e) => onRangeToChange(e.target.value)}
      >
        <option value="now">Latest (now)</option>
        {steps.map((s, idx) => (
          <option key={`to-${s.mark}-${idx}`} value={s.mark}>
            #{idx} {s.label} ({s.mark})
          </option>
        ))}
      </select>
    </div>
  );

  if ((diffMode === "cumulative" || diffMode === "range") && loading) {
    return (
      <>
        {rangeBar}
        <div className="flex items-center justify-center gap-2 py-12 text-kumo-subtle">
          <Loader size="sm" />
          <span>
            {diffMode === "range"
              ? `Comparing ${rangeFrom} → ${rangeTo || "now"}...`
              : "Computing live SHOW CHANGES diff..."}
          </span>
        </div>
      </>
    );
  }

  if (tableChanges.length === 0 && rowDiffs.length === 0) {
    return (
      <>
        {rangeBar}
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
      </>
    );
  }

  return (
    <>
      {rangeBar}
      <LayerCard>
        <LayerCard.Secondary className="flex items-center justify-between">
          <span className="flex items-center gap-2 font-semibold text-kumo-default">
            <GitDiffIcon size={15} />
            {diffMode === "step"
              ? `Table & Schema Changes in #${selectedIdx}`
              : diffMode === "range"
              ? `Changes: ${rangeFrom} → ${rangeTo || "Latest"}`
              : `Cumulative Changes Since ${selectedStep?.mark} → Latest`}
          </span>
          <Badge variant="secondary">{tableChanges.length} object(s)</Badge>
        </LayerCard.Secondary>
        <LayerCard.Primary className="space-y-2.5">
          {tableChanges.map((tc, i) => (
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
                    <Badge variant="success">+{tc.added} added</Badge>
                  )}
                  {tc.changed > 0 && (
                    <Badge variant="warning">~{tc.changed} changed</Badge>
                  )}
                  {tc.removed > 0 && (
                    <Badge variant="error">-{tc.removed} removed</Badge>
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

      {rowDiffs.map((trd) => (
        <LayerCard key={trd.table_name}>
          <LayerCard.Secondary className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-mono text-xs font-semibold text-kumo-default">
              <TableIcon size={15} />
              {trd.table_name} — Row Diffs
            </span>
            <Badge variant="secondary">{trd.rows.length} row(s)</Badge>
          </LayerCard.Secondary>
          <LayerCard.Primary className="space-y-2.5">
            {trd.rows.map((r, ri) => (
              <RowDiffCard key={ri} row={r} />
            ))}
          </LayerCard.Primary>
        </LayerCard>
      ))}
    </>
  );
}
