import React from "react";
import { Badge, Banner, Button, Input, LayerDialog } from "@cloudflare/kumo";
import {
  BookmarkSimpleIcon,
  GitBranchIcon,
  PlugsConnectedIcon,
  TrashIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import type { RestoreResponse, StepDto } from "../types";
import { redactUrlDisplay, type SavedConnection } from "../utils";

interface ConnectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  busy: boolean;
  savedConnections: SavedConnection[];
  activeConnKey: string;
  connectName: string;
  connectUrl: string;
  connectExternal: boolean;
  connectError: string;
  onNameChange: (v: string) => void;
  onUrlChange: (v: string) => void;
  onExternalChange: (v: boolean) => void;
  onConnect: (url: string, external: boolean, name?: string) => void;
  onRemove: (id: string) => void;
}

export function ConnectDialog({
  open,
  onOpenChange,
  busy,
  savedConnections,
  activeConnKey,
  connectName,
  connectUrl,
  connectExternal,
  connectError,
  onNameChange,
  onUrlChange,
  onExternalChange,
  onConnect,
  onRemove,
}: ConnectDialogProps) {
  return (
    <LayerDialog.Root open={open} onOpenChange={onOpenChange}>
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
                              variant={conn.is_external ? "info" : "success"}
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
                                onConnect(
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
                            onClick={() => onRemove(conn.id)}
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
                onChange={(e) => onNameChange(e.target.value)}
                placeholder="e.g. Northwind (:5434)"
              />
              <Input
                size="base"
                label="PostgreSQL Connection URL"
                className="font-mono text-xs"
                value={connectUrl}
                onChange={(e) => onUrlChange(e.target.value)}
                placeholder="postgres://postgres@127.0.0.1:5434/postgres?sslmode=disable"
              />

              <label className="flex cursor-pointer items-center gap-2 text-xs text-kumo-default">
                <input
                  type="checkbox"
                  checked={connectExternal}
                  onChange={(e) => onExternalChange(e.target.checked)}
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
            onClick={() => onConnect(connectUrl, connectExternal, connectName)}
          >
            Connect &amp; Save
          </LayerDialog.Action>
        </LayerDialog.Actions>
      </LayerDialog.Content>
    </LayerDialog.Root>
  );
}

interface MarkDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  busy: boolean;
  markName: string;
  markError: string;
  onNameChange: (v: string) => void;
  onCreate: () => void;
}

export function MarkDialog({
  open,
  onOpenChange,
  busy,
  markName,
  markError,
  onNameChange,
  onCreate,
}: MarkDialogProps) {
  return (
    <LayerDialog.Root open={open} onOpenChange={onOpenChange}>
      <LayerDialog.Content size="sm">
        <LayerDialog.Title>
          <span className="flex items-center gap-2">
            <BookmarkSimpleIcon size={18} />
            Create Named Mark
          </span>
        </LayerDialog.Title>
        <LayerDialog.Description>
          Record a named blood-pg MARK at the current database state so you can
          diff or restore to it later.
        </LayerDialog.Description>
        <LayerDialog.Body>
          <div className="space-y-3">
            <Input
              size="base"
              label="Mark Name"
              value={markName}
              onChange={(e) => onNameChange(e.target.value)}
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
            disabled={busy || !markName.trim()}
            onClick={onCreate}
          >
            Create Mark
          </LayerDialog.Action>
        </LayerDialog.Actions>
      </LayerDialog.Content>
    </LayerDialog.Root>
  );
}

interface ForkDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  busy: boolean;
  selectedIdx: number;
  selectedStep: StepDto | null;
  filename: string;
  result: RestoreResponse | null;
  onFilenameChange: (v: string) => void;
  onFork: () => void;
}

export function ForkDialog({
  open,
  onOpenChange,
  busy,
  selectedIdx,
  selectedStep,
  filename,
  result,
  onFilenameChange,
  onFork,
}: ForkDialogProps) {
  return (
    <LayerDialog.Root open={open} onOpenChange={onOpenChange}>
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
              value={filename}
              onChange={(e) => onFilenameChange(e.target.value)}
              placeholder="Leave blank for auto-timestamped filename, or e.g. branch-v1.db"
            />
            {result &&
              (result.ok ? (
                <Banner
                  variant="default"
                  size="sm"
                  icon={<GitBranchIcon size={16} />}
                  title="Fork Created"
                  description={`Restored to ${result.file} (state @ ${result.time}). Start it with: pgd "${result.file}" 5435`}
                />
              ) : (
                <Banner
                  variant="error"
                  size="sm"
                  icon={<WarningCircleIcon size={16} />}
                  title="Restore Failed"
                  description={result.error}
                />
              ))}
          </div>
        </LayerDialog.Body>
        <LayerDialog.Actions dismissLabel="Close">
          <LayerDialog.Action
            loading={busy}
            disabled={busy || !selectedStep?.mark}
            onClick={onFork}
          >
            Create Fork (.db)
          </LayerDialog.Action>
        </LayerDialog.Actions>
      </LayerDialog.Content>
    </LayerDialog.Root>
  );
}
