# C++ static analyzer: Batch 2.2

The worker loads local Tree-sitter runtime and C++ grammar WASM, then calls `analyzeCpp`. It does not compile, execute, type-check or read code from LeetCode. Only code pasted by the user reaches this path.

```mermaid
flowchart LR
  P[Tree-sitter parse] --> S[Scoped symbols and size aliases]
  S --> L[Validated loop and recurrence rules]
  S --> O[STL operation registry]
  L --> A[Symbolic cost algebra]
  O --> A
  O --> G[Bounded container growth]
  A --> E[Estimate, evidence and assumptions]
  G --> E
```

| Responsibility | Implementation |
|---|---|
| Parse and bounded traversal | `staticWorker.ts` and `staticAnalyzer.ts`; traversal stops at depth 160 and input is capped at 32 KiB by the request schema. |
| Scoped types and aliases | `staticSymbols.ts`; function, class and block scopes; parameters and local `int`, `size_t` or `auto` aliases to a known `.size()`; writes invalidate aliases. |
| Loop and recurrence rules | `staticAnalyzer.ts`; validates init, condition, direction, progress and stable bounds; recognizes narrow binary search, two pointers, monotone sliding windows and one-branch decreasing recursion. |
| STL costs | `staticOperationCosts.ts`; keyed by resolved container type and method, with expected, amortized or deterministic basis. |
| Bound composition | `complexityAlgebra.ts`; independent nested costs multiply, sequential costs add and provably dominated monomials simplify. |
| Space and evidence | `staticAnalyzer.ts`; insertion sites give upper bounds on local container growth; unsupported allocation or element costs make auxiliary space Unknown. Source-line observations are deduplicated by operation kind. |

## Supported cost rules

- Fixed-size vector/string/deque indexing and size queries: O(1), subject to valid indices. `vector` and `string` end append: amortized O(1) per operation and linear aggregate growth for a bounded pass. Deque end operations and stack/queue push, pop and access are constant under fixed-size elements.
- Integer-like fixed-size keys in `unordered_map` and `unordered_set`: expected O(1), collision worst case O(h), where h is the current or bounded container size. A single pass inserting at most n keys gives expected O(n), worst O(n²), auxiliary O(n). No worst-case claim is attached to an amortized vector/string append sequence merely by multiplying a single-operation reallocation bound.
- `map` and `set` lookup/insertion/erase: O(log(h+1)) with constant-time comparison. `priority_queue` push/pop: O(log(h+1)); top is O(1). Bounded insertion provides an upper bound for h and auxiliary growth.
- Whole-range `sort(container.begin(), container.end())` on known vector/deque with constant-time element comparison: O(n log n). Auxiliary space is Unknown because implementation choices vary.
- Independent linear/geometric `for` loops, supported sequential/nested compositions, simple linear recursion, and narrow binary search, two-pointer and sliding-window progress patterns. Size symbols are defined in result details.

These rules rely on standard container complexity guarantees for the particular operation. See the [C++ draft's unordered container requirements](https://eel.is/c++draft/unord.req.general), [vector overview](https://eel.is/c++draft/vector.overview), [ordered associative requirements](https://eel.is/c++draft/associative.reqmts.general), and [priority queue specification](https://eel.is/c++draft/priority.queue).

## Abstention and limits

Unknown is returned for dependent or changing loop bounds, unsupported while loops, unresolved member types, unknown calls, custom hash/comparator costs, variable-size key or element copies, arbitrary recursion and unsupported constructors. Tree-sitter supplies syntax, not full C++ overload resolution, alias analysis, iterator validity, control flow, or semantic correctness. A recognized shape is an upper-bound estimate under displayed assumptions, not proof that the code compiles or passes tests. Supported sliding-window forms require a monotonically advancing left pointer at the end of the inner body. The initial 32 KiB cap and worker timeout are practical limits, not a performance guarantee.

The original Batch 2.1 hash fixtures used direct `nums.size()` and assignment-style map insertion. Browser-shaped code used `int n = nums.size()`, which the old parameter-only resolver rejected; the loop became Unknown and its insertion growth became Unknown. `freq[key]++` also lacked a growth observation because it is an AST `update_expression`, not `assignment_expression`. The shipped and test WASM files have matching bytes. These were rule and fixture gaps, not a production grammar difference.
