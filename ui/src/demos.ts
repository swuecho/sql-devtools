export interface DemoStep {
  label: string;
  sql: string;
}

export interface DemoScenario {
  id: string;
  name: string;
  description: string;
  steps: DemoStep[];
}

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: "bank-trigger",
    name: "Bank Transfer + Trigger",
    description: "Create accounts & audit log, attach a trigger, run transfers, and inspect multi-table diffs",
    steps: [
      {
        label: "Create accounts & ledger",
        sql: `CREATE TABLE accounts (
  id INT PRIMARY KEY,
  owner TEXT NOT NULL,
  balance INT NOT NULL
);
CREATE TABLE ledger (
  id SERIAL PRIMARY KEY,
  account_id INT NOT NULL,
  delta INT NOT NULL,
  note TEXT
);
INSERT INTO accounts VALUES (1, 'Alice', 1000), (2, 'Bob', 500), (3, 'Carol', 250);`,
      },
      {
        label: "Transfer $200 Alice → Bob",
        sql: `UPDATE accounts SET balance = balance - 200 WHERE id = 1;
UPDATE accounts SET balance = balance + 200 WHERE id = 2;
INSERT INTO ledger (account_id, delta, note) VALUES (1, -200, 'to Bob'), (2, 200, 'from Alice');`,
      },
      {
        label: "Accidental double-charge bug",
        sql: `UPDATE accounts SET balance = balance - 150 WHERE id = 2;
UPDATE accounts SET balance = balance - 150 WHERE id = 2;
UPDATE accounts SET balance = balance + 150 WHERE id = 3;
INSERT INTO ledger (account_id, delta, note) VALUES (2, -300, 'oops double debit'), (3, 150, 'from Bob');`,
      },
      {
        label: "Refund Bob + close Carol",
        sql: `UPDATE accounts SET balance = balance + 150 WHERE id = 2;
DELETE FROM accounts WHERE id = 3;
INSERT INTO ledger (account_id, delta, note) VALUES (2, 150, 'refund double debit');`,
      },
    ],
  },
  {
    id: "schema-migration",
    name: "Schema Migration Diff",
    description: "Seed users, alter schema (add column & index), backfill values, and inspect DDL + row diffs",
    steps: [
      {
        label: "Create users table",
        sql: `CREATE TABLE users (
  id INT PRIMARY KEY,
  email TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free'
);
INSERT INTO users VALUES
  (1, 'ada@blood.dev', 'pro'),
  (2, 'linus@kernel.org', 'free'),
  (3, 'grace@navy.mil', 'pro');`,
      },
      {
        label: "Migrate: add seat_limit + index",
        sql: `ALTER TABLE users ADD COLUMN seat_limit INT NOT NULL DEFAULT 1;
CREATE INDEX idx_users_plan ON users (plan);`,
      },
      {
        label: "Backfill pro seat limits",
        sql: `UPDATE users SET seat_limit = 10 WHERE plan = 'pro';`,
      },
    ],
  },
];
