import React from "react";
import { Badge, Empty, LayerCard, Loader } from "@cloudflare/kumo";
import { GitDiffIcon, TableIcon } from "@phosphor-icons/react";
import type { StepDto, TableChangeDto, TableRowDiffDto } from "../types";
import { RowDiffCard } from "./RowDiffCard";

interface DiffTabProps {
  diffMode: "step" | "cumulative";
  loading: boolean;
  selectedIdx: number;
  selectedStep: StepDto | null;
  tableChanges: TableChangeDto[];
  rowDiffs: TableRowDiffDto[];
}

export function DiffTab({
  diffMode,
  loading,
  selectedIdx,
  selectedStep,
  tableChanges,
  rowDiffs,
}: DiffTabProps) {
  if (diffMode === "cumulative" && loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-kumo-subtle">
        <Loader size="sm" />
        <span>Computing live SHOW CHANGES diff...</span>
      </div>
    );
  }

  if (tableChanges.length === 0 && rowDiffs.length === 0) {
    return (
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
    );
  }

  return (
    <>
      <LayerCard>
        <LayerCard.Secondary className="flex items-center justify-between">
          <span className="flex items-center gap-2 font-semibold text-kumo-default">
            <GitDiffIcon size={15} />
            {diffMode === "step"
              ? `Table & Schema Changes in #${selectedIdx}`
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
