import React from "react";
import { Badge } from "@cloudflare/kumo";
import type { RowDiffDto } from "../types";
import { formatVal, parseJsonObj } from "../utils";

export function RowDiffCard({ row }: { row: RowDiffDto }) {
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
