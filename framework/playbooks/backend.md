# Backend design playbook

Use before drafting the plan when a task touches backend services, workers, queues, or server-side code.

## Rules

- Name the service boundary and the owner of each piece of state before editing server-side code.
- Validate input at the boundary before it reaches domain logic. Follow the parameterization rule in [security.md](../security.md) → "Preserve guards during replication".
- Give every external call a timeout and an explicit branch for failure, timeout, empty result, and error result. See [security.md](../security.md) → "Handle failure explicitly".
- Make writes idempotent when a caller can retry. Name the idempotency key and its scope.
- Name the transaction boundary for multi-write operations. Transaction isolation and index rules live in [database.md](database.md), and HTTP contract rules live in [api-design.md](api-design.md).
- Give background jobs a retry limit, a dead-letter or failure state, and a way to replay safely.

## Checks

- Name the build, test, and static check commands for the changed path and run them on the current revision.
- For a changed external call, verify the timeout and the failure branch with a test or a dry run against a stub.
- For a changed queue or worker, verify the failure state and the replay path once in a disposable environment.

## Sources

- OWASP, *Application Security Verification Standard* 4.0.3, V5 "Validation, Sanitization and Encoding": positive allow lists and strong data typing for input validation (https://github.com/OWASP/ASVS/blob/v4.0.3/4.0/en/0x13-V5-Validation-Sanitization-Encoding.md).
- RFC 9110, *HTTP Semantics* (IETF, 2022), section 9.2.2 "Idempotent Methods": the definition behind the idempotency rule (https://www.rfc-editor.org/info/rfc9110/).
- Google, *Site Reliability Engineering* (O'Reilly, 2016), chapter 21 "Handling Overload" (per-customer limits, client-side throttling, overload errors) and chapter 22 "Addressing Cascading Failures" (queue management, retries): timeouts and failure paths (https://sre.google/sre-book/table-of-contents/).
- Jeffrey Dean and Luiz Andre Barroso, "The Tail at Scale", *Communications of the ACM* 56(2), 2013: latency variability and tail-tolerant timeouts (https://cacm.acm.org/research/the-tail-at-scale/).
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017), chapter 7 "Transactions": consistency boundaries and retries.
