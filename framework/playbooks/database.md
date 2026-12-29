# Database fundamentals and design playbook

Use before drafting the plan when a task touches schema, migrations, queries, transactions, or storage.

## Rules

- Name the migration direction, the backfill, and the rollback path before changing a schema. Run a dry run against a disposable copy before a production write.
- Give every table an explicit primary key, column types, and nullability. State what each constraint enforces.
- Name the index that serves each hot query. Verify the engine's query plan before and after the change (`EXPLAIN` / `EXPLAIN ANALYZE` on PostgreSQL).
- Parameterize queries through [security.md](../security.md) → "Preserve guards during replication".
- Name the transaction boundary and isolation level for multi-row writes, and state how concurrent writes conflict.
- Distinguish `NULL`, a missing row, and zero rows in every read path. Do not convert "cannot determine" into "empty".
- Name the backup and recovery path before any destructive data operation. Stop for owner approval on unrecoverable deletes. See [security.md](../security.md) → "Stop at sensitive boundaries".
- Replication, partitioning, and capacity trade-offs live in [scaling.md](scaling.md).

## Checks

- Run the migration up and down on a disposable database and compare the resulting schema.
- Run the query plan on a representative dataset and record the before and after result.
- Run a constraint or conflict test for the named isolation level when concurrent writes are possible.

## Sources

- PostgreSQL Documentation: chapter 5 "Data Definition", section 5.5 "Constraints" (primary keys, not-null, check, unique, foreign keys); chapter 11 "Indexes"; chapter 13 "Concurrency Control", sections 13.1 "Introduction" (MVCC) and 13.2 "Transaction Isolation"; section 14.1 "Using EXPLAIN" (https://www.postgresql.org/docs/current/).
- OWASP, "SQL Injection Prevention Cheat Sheet" and *Application Security Verification Standard* 4.0.3, V5: parameterized queries and input handling (https://github.com/OWASP/ASVS/blob/v4.0.3/4.0/en/0x13-V5-Validation-Sanitization-Encoding.md).
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017), chapters 5 to 7: replication, partitioning, and transactions.
- AWS Well-Architected Framework, Reliability Pillar, "Back up data", REL09-BP01 to REL09-BP04: backup identification, automation, and periodic recovery tests (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/back-up-data.html).
- Owner practice, no external standard cited: the migration direction, backfill, rollback path, and disposable dry run before a production write. See [security.md](../security.md) → "Set backup and recovery policy" for the local recovery contract.
