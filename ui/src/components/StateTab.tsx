import React, { useMemo, useState } from "react";
import {
  Badge,
  Banner,
  Button,
  Empty,
  LayerCard,
  Loader,
  Table,
} from "@cloudflare/kumo";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CaretLeftIcon,
  CaretRightIcon,
  DatabaseIcon,
  TableIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import type { StateResponse, StepDto } from "../types";
import { TABLE_PAGE_SIZE } from "../utils";

interface StateTabProps {
  loading: boolean;
  selectedStep: StepDto | null;
  stateSnap: StateResponse | null;
  tableOffset: number;
  onSelectTable: (name: string) => void;
  onOffsetChange: (nextOffset: number) => void;
}

export function StateTab({
  loading,
  selectedStep,
  stateSnap,
  tableOffset,
  onSelectTable,
  onOffsetChange,
}: StateTabProps) {
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const activeSnap = stateSnap?.active_table ?? null;
  const totalPages = activeSnap
    ? Math.max(1, Math.ceil(activeSnap.total_rows / TABLE_PAGE_SIZE))
    : 1;
  const currentPage = Math.floor(tableOffset / TABLE_PAGE_SIZE) + 1;

  const sortedRows = useMemo(() => {
    const rows = activeSnap?.rows ?? [];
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
  }, [activeSnap?.rows, sortCol, sortDir]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-kumo-subtle">
        <Loader size="sm" />
        <span>Loading snapshot AS OF {selectedStep?.mark}...</span>
      </div>
    );
  }

  if (stateSnap?.error) {
    return (
      <Banner
        variant="error"
        icon={<WarningCircleIcon size={16} />}
        title="Snapshot Error"
        description={stateSnap.error}
      />
    );
  }

  if (!stateSnap || stateSnap.tables.length === 0) {
    return (
      <Empty
        icon={<DatabaseIcon size={28} />}
        title="No tables at this point in time"
        description={`No user tables existed at ${selectedStep?.mark ?? "this step"}.`}
      />
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {stateSnap.tables.map((t) => (
          <Button
            key={t.name}
            size="sm"
            variant={activeSnap?.name === t.name ? "primary" : "secondary"}
            onClick={() => {
              setSortCol(null);
              onSelectTable(t.name);
            }}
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
              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() =>
                      onOffsetChange(Math.max(0, tableOffset - TABLE_PAGE_SIZE))
                    }
                  >
                    <CaretLeftIcon size={12} />
                  </Button>
                  <span className="px-1 text-[11px] text-kumo-subtle tabular-nums">
                    {currentPage}/{totalPages}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={currentPage >= totalPages}
                    onClick={() => onOffsetChange(tableOffset + TABLE_PAGE_SIZE)}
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
                          setSortDir((d) => (d === "asc" ? "desc" : "asc"));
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
                {sortedRows.length === 0 ? (
                  <Table.Row>
                    <Table.Cell
                      colSpan={Math.max(1, activeSnap.columns.length)}
                      className="py-6 text-center text-kumo-subtle"
                    >
                      (0 rows)
                    </Table.Cell>
                  </Table.Row>
                ) : (
                  sortedRows.map((r, ri) => (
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
                  ))
                )}
              </Table.Body>
            </Table>
          </LayerCard.Primary>
        </LayerCard>
      )}
    </>
  );
}
