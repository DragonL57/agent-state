# Scaling and capacity playbook

Use before drafting the plan when a task names capacity, load, latency, availability, or growth.

## Rules

- Name the current baseline before optimizing: the measurement, the load, and the limit that triggered the work. Mark unmeasured claims `UNVERIFIED`. See [verification.md](../verification.md).
- Name the bottleneck each lever removes before choosing it: vertical scaling, read replicas, caching, or partitioning. Do not add a cache before measuring the read path.
- State the consistency cost of each replica or cache: name the staleness bound, the invalidation path, and the failure mode when it is down. Database fundamentals live in [database.md](database.md).
- Bound queues and set timeouts so overload sheds load explicitly instead of growing without limit. External-call failure branches live in [backend.md](backend.md).
- Name the capacity check and the load or benchmark command. Compare before and after in a tuning record. See [heuristics.md](../heuristics.md) → "Tuning record".
- Record a rollback path before changing capacity or topology.

## Checks

- Run the named baseline and changed measurement under the same load and record both results.
- Verify the overload path once in a disposable environment: what is shed, what is retried, and what the caller observes.
- Confirm that a replica or cache failure returns a defined error rather than a silent stale or empty result.

## Sources

- Google, *Site Reliability Engineering* (O'Reilly, 2016), chapter 4 "Service Level Objectives", chapter 18 "Software Engineering in SRE" ("Intent-Based Capacity Planning"), chapter 21 "Handling Overload" ("Per-Customer Limits", "Client-Side Throttling"), and chapter 22 "Addressing Cascading Failures" ("Load Shedding and Graceful Degradation", "Retries") (https://sre.google/sre-book/table-of-contents/).
- Jeffrey Dean and Luiz Andre Barroso, "The Tail at Scale", *Communications of the ACM* 56(2), 2013: latency variability and tail-tolerant design (https://cacm.acm.org/research/the-tail-at-scale/).
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017), chapter 5 "Replication" and chapter 6 "Partitioning": consistency and partitioning trade-offs.
- AWS Well-Architected Framework, Reliability and Performance Efficiency pillars: failure domains and scaling levers (https://docs.aws.amazon.com/wellarchitected/latest/framework/performance-efficiency.html).
- Owner starting point, judgment call: do not add a cache before measuring the read path.
