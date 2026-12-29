# API design playbook

Use before drafting the plan when a task defines or changes an HTTP or RPC surface.

## Rules

- Name the resource, method, success status, error status, and error shape before editing an endpoint. Keep one canonical contract document per surface.
- Preserve compatibility for existing clients, or name the version break and the migration path.
- Return machine-readable error codes with a stable shape. Do not expose stack traces, credentials, or internal identifiers.
- Enforce authentication and authorization at the boundary and validate every client field before use. See [security.md](../security.md) → "Preserve guards during replication".
- Bound request size, pagination, and rate. Define timeout and retry behavior, and follow the idempotency rule in [backend.md](backend.md) for non-safe methods.
- Update the documented contract in the same change when behavior changes. See root [AGENTS.md](../../AGENTS.md) for the changelog duty.

## Checks

- Run contract or schema validation on the changed endpoint and record the exact command.
- Cover one success case, one invalid-input case, one unauthorized case, and one timeout or retry case.
- For a breaking change, verify the old contract or its migration path against a real client call.

## Sources

- RFC 9110, *HTTP Semantics* (IETF, 2022), section 9 "Methods" and section 15 "Status Codes": method semantics and status codes; section 9.2.2 "Idempotent Methods" (https://www.rfc-editor.org/info/rfc9110/).
- RFC 9457, *Problem Details for HTTP APIs* (IETF, 2023): machine-readable error shape (https://www.rfc-editor.org/info/rfc9457/).
- Google API Improvement Proposals: AIP-180 "Backwards compatibility", AIP-184 "API version identifiers", AIP-185 "API Versioning", AIP-158 "Pagination" (https://google.aip.dev/general).
- OWASP, *API Security Top 10* (2023): API1:2023 Broken Object Level Authorization, API4:2023 Unrestricted Resource Consumption, API5:2023 Broken Function Level Authorization (https://owasp.org/projects/api-security-project).
- OpenAPI Specification 3.1: contract description.
