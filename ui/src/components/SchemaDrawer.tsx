import React, { useMemo, useState } from "react";
import { Badge, Banner, Button, Input, Loader } from "@cloudflare/kumo";
import {
  DatabaseIcon,
  KeyIcon,
  PlayIcon,
  TableIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import type { SchemaResponse } from "../types";

interface SchemaDrawerProps {
  loading: boolean;
  schema: SchemaResponse | null;
  onInsertToken: (token: string) => void;
  onPreviewTable: (tableName: string) => void;
}

export function SchemaDrawer({
  loading,
  schema,
  onInsertToken,
  onPreviewTable,
}: SchemaDrawerProps) {
  const [query, setQuery] = useState<string>("");

  const filteredTables = useMemo(() => {
    const tables = schema?.tables ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return tables;
    return tables.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.columns.some((c) => c.name.toLowerCase().includes(q))
    );
  }, [schema?.tables, query]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-kumo-line bg-kumo-canvas px-3 py-3 text-xs text-kumo-subtle">
        <Loader size="sm" />
        <span>Loading schema metadata...</span>
      </div>
    );
  }

  if (schema?.error) {
    return (
      <Banner
        variant="error"
        size="sm"
        icon={<WarningCircleIcon size={16} />}
        title="Schema Error"
        description={schema.error}
      />
    );
  }

  const totalTables = schema?.tables.length ?? 0;
  if (totalTables === 0) {
    return (
      <div className="rounded-lg border border-kumo-line bg-kumo-canvas px-3 py-3 text-xs text-kumo-subtle">
        No user tables in schema at {schema?.mark || "current step"}.
      </div>
    );
  }

  return (
    <div className="space-y-2.5 rounded-lg border border-kumo-line bg-kumo-canvas p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-kumo-default">
          <DatabaseIcon size={14} />
          Schema @ {schema?.mark || "now"}
          <Badge variant="secondary">{totalTables} tables</Badge>
        </span>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-kumo-subtle">
            Click any table or column to insert into SQL
          </span>
          <Input
            size="sm"
            aria-label="Filter tables or columns"
            className="w-48"
            placeholder="Filter tables/columns..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto md:grid-cols-2 xl:grid-cols-3">
        {filteredTables.map((t) => (
          <div
            key={t.name}
            className="flex flex-col gap-1.5 rounded-lg border border-kumo-line bg-kumo-base p-2.5"
          >
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => onInsertToken(t.name)}
                className="flex cursor-pointer items-center gap-1.5 truncate font-mono text-xs font-semibold text-kumo-default hover:text-kumo-brand"
                title={`Insert "${t.name}" into SQL editor`}
              >
                <TableIcon size={13} />
                <span className="truncate">{t.name}</span>
              </button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onPreviewTable(t.name)}
                title={`Load SELECT * FROM ${t.name} LIMIT 50`}
              >
                <PlayIcon size={12} />
                SELECT
              </Button>
            </div>

            <div className="flex flex-wrap gap-1">
              {t.columns.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => onInsertToken(c.name)}
                  title={`${c.name}: ${c.data_type}${c.nullable ? "" : " NOT NULL"}${c.default_val ? ` DEFAULT ${c.default_val}` : ""}`}
                  className="cursor-pointer rounded border border-kumo-line bg-kumo-canvas px-1.5 py-0.5 font-mono text-[11px] text-kumo-default transition hover:border-kumo-brand hover:text-kumo-brand"
                >
                  {c.name}{" "}
                  <span className="text-kumo-subtle">{c.data_type}</span>
                </button>
              ))}
            </div>

            {t.indexes.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                {t.indexes.map((ix) => (
                  <span
                    key={ix.name}
                    title={ix.definition}
                    className="inline-flex items-center gap-1 font-mono text-[10px] text-kumo-subtle"
                  >
                    <KeyIcon size={10} />
                    {ix.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
