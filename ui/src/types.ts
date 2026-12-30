export interface QueryResultDto {
  columns: string[];
  rows: (string | null)[][];
  rows_affected: number;
  command_tag: string;
}

export interface TableChangeDto {
  kind: string;
  name: string;
  added: number;
  removed: number;
  changed: number;
  structure: string;
}

export interface RowDiffDto {
  change: string;
  before: string | null;
  after: string | null;
}

export interface TableRowDiffDto {
  table_name: string;
  rows: RowDiffDto[];
}

export interface StepDto {
  id: number;
  mark: string;
  is_mark?: boolean;
  label: string;
  sql: string;
  timestamp: string;
  duration_ms: number;
  error: string;
  results: QueryResultDto[];
  table_changes: TableChangeDto[];
  row_diffs: TableRowDiffDto[];
}

export interface HistoryEntryDto {
  time: string;
  event: string;
  mark: string;
}

export interface TableMetaDto {
  name: string;
  row_count: number;
}

export interface TableSnapshotDto {
  name: string;
  columns: string[];
  rows: (string | null)[][];
  row_count: number;
  total_rows: number;
  limit: number;
  offset: number;
}

export interface TimelineResponse {
  steps: StepDto[];
  history: HistoryEntryDto[];
  pg_url: string;
  is_external: boolean;
}

export interface StateResponse {
  mark: string;
  tables: TableMetaDto[];
  active_table: TableSnapshotDto | null;
  error: string;
}

export interface DiffResponse {
  mark: string;
  table_changes: TableChangeDto[];
  row_diffs: TableRowDiffDto[];
  error: string;
}

export interface QueryAsOfResponse {
  mark: string;
  results: QueryResultDto[];
  duration_ms: number;
  error: string;
}

export interface HealthResponse {
  ok: boolean;
  pg_url: string;
  steps_count: number;
  is_external: boolean;
}

export interface ConnectResponse {
  ok: boolean;
  pg_url: string;
  is_external: boolean;
  steps: StepDto[];
  history: HistoryEntryDto[];
  error: string;
}

export interface CreateMarkResponse {
  ok: boolean;
  step: StepDto;
  error: string;
}

export interface RestoreResponse {
  ok: boolean;
  file: string;
  time: string;
  error: string;
}

export interface DiffRangeResponse {
  from_mark: string;
  to_mark: string;
  table_changes: TableChangeDto[];
  row_diffs: TableRowDiffDto[];
  error: string;
}

export interface ColumnSchemaDto {
  name: string;
  data_type: string;
  nullable: boolean;
  default_val: string;
}

export interface IndexSchemaDto {
  name: string;
  definition: string;
}

export interface TableSchemaDto {
  name: string;
  columns: ColumnSchemaDto[];
  indexes: IndexSchemaDto[];
}

export interface SchemaResponse {
  mark: string;
  tables: TableSchemaDto[];
  error: string;
}
