import React from "react";
import { Badge, LayerCard, Table } from "@cloudflare/kumo";
import type { QueryResultDto } from "../types";

export function ResultGrid({ result }: { result: QueryResultDto }) {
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
