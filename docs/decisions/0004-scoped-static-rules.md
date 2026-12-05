# ADR 0004: Scoped static rules and conservative STL costs

**Status:** accepted for Batch 2.2.

## Decision

Keep Tree-sitter as a syntax parser and add a small lexical symbol resolver, a centralized STL operation-cost registry and the existing symbolic algebra. Register only recognized container types and size aliases within function, class and block scopes. Infer loops and growth only when progress and bounds are justified. Return Unknown when type, key/element cost or mutation behavior is unresolved. Preserve the worker and UI boundaries.

## Why

The previous global container map and parameter-only size resolver passed direct-size fixtures but failed ordinary local aliases such as `int n = nums.size()`. Hash insertion within that loop therefore lost both its time bound and space-growth bound. A central registry makes expected, amortized and worst-case assumptions reviewable in one place. Scope resolution prevents an alias or type in another function or shadowed block from being reused.

## Alternatives considered

- A full C++ compiler or type checker would resolve more overloads but would add large dependencies and complexity beyond this product's two-day-inspired development scope.
- More regular expressions over complete source text would preserve the alias and scope bugs and make false confidence harder to detect.
- An LLM-only fallback would not satisfy offline static analysis or provide reproducible evidence.

## Consequences

Coverage is intentionally limited to named operations and proven patterns. The analyzer requires manually labeled positive and negative fixtures, and production Chrome behavior still needs a manual smoke test after Batch 2.2. The registry has no arbitrary-code hooks or provider requests.
