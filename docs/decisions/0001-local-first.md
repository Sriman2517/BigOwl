# ADR 0001: Local-first Batch 1 boundary

Status: accepted for Batch 1, 2026-11-25.

## Decision

The side panel accepts only user-pasted code and context. Batch 1 keeps the active draft and mock review in React memory. The only analyzer is a local fixture provider that recognizes one original C++ example and abstains on other input. It performs no network call and stores no credential. The toolbar opens Chrome's native side panel.

## Why

A runnable, honest vertical slice let us verify the extension UI, contracts and build before adding secrets, persistence or a billed provider. The initial real integration used a separate authenticated loopback gateway and explicit consent. The gateway was later superseded for public onboarding by [ADR 0006](0006-browser-byok-sandbox.md).

## Alternatives considered

- Hosted analysis service: adds a central trust boundary and account costs. Rejected for the local-first goal.
- Browser-stored provider keys: exposes long-lived credentials in the extension environment. Deferred pending provider security review.
- Persisting mock drafts immediately: would make temporary demo data look like supported history. Deferred until IndexedDB, deletion, and export are designed together.

## Consequences

History is visibly unavailable and drafts disappear when the panel closes. Current settings are session-only. Durable review history and attempt comparison are reserved for Batch 3; provider security is a separate future milestone. No claim of production credential handling is made here.
