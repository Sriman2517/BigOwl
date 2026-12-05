# Batch 2.2 static benchmark

Run `pnpm exec tsx apps/extension/scripts/runStatic.ts` from the repository root. The original labeled cases are in `benchmarks/staticCppCases.ts`. Labels and mathematical rationales were written independently of analyzer output and checked against the cited C++ container guarantees in [static analyzer design](static-analyzer.md). They have not been reviewed by an external expert and are not a held-out sample.

## Actual local run

One in-process run on Windows x64, Node v22.12.0, using packaged Tree-sitter runtime and C++ grammar WASM. Timing starts after WASM initialization, includes parsing and analysis, and excludes extension worker startup, UI rendering and Chrome messaging.

| Measure | Result |
|---|---:|
| Total cases | 51 |
| Cases labeled within supported rules | 34 |
| Correct time, auxiliary space and applicable worst-case estimates | 34 |
| Unknown time results | 17 |
| Incorrect attempted estimates | 0 |
| Accuracy among attempted estimates | 34/34 = 100% |
| Coverage across the full dataset | 34/51 = 66.7% |
| Analysis latency p50 / p95 | 0.893 ms / 2.906 ms |

The 17 Unknown cases remain in the dataset. Some have a known mathematical bound, such as a triangular dependent loop, but the current rules deliberately abstain. A perfect score on this small development fixture set is not a general accuracy claim. These are single-run warm-parser latency observations, not stable benchmarks or browser performance guarantees. No Gemini call or paid request was made.

## Exact manual Chrome smoke checks

Build with `pnpm build`, reload the unpacked extension from `apps/extension/.output/chrome-mv3` at `chrome://extensions`, then reload a LeetCode problem. Open BigOwl, select **Static only · offline**, paste each snippet as your own test input and click **Analyze locally**. The page title and problem statement are irrelevant; BigOwl must not read them. Expand **Derivation and assumptions** and **Static syntax evidence** to inspect variable definitions and source lines.

**Hash map insertion with a size alias** — expected time **O(n) expected**, worst-case **O(n²)**, auxiliary space **O(n)**; `n = nums.size()`.

```cpp
int count(vector<int>& nums) {
  unordered_map<int, int> freq;
  int n = nums.size();
  for (int i = 0; i < n; i++) freq[nums[i]]++;
  return freq.size();
}
```

**Hash set count and insert** — expected time **O(n) expected**, worst-case **O(n²)**, auxiliary space **O(n)**.

```cpp
int count(vector<int>& nums) {
  unordered_set<int> seen;
  int n = nums.size();
  for (int i = 0; i < n; i++) {
    if (!seen.count(nums[i])) seen.insert(nums[i]);
  }
  return seen.size();
}
```

**Ordered map** — time **O(n log n)**, auxiliary space **O(n)**.

```cpp
int count(vector<int>& nums) {
  map<int, int> freq;
  int n = nums.size();
  for (int i = 0; i < n; i++) freq[nums[i]]++;
  return freq.size();
}
```

**Factorial-style recursion** — time **O(count)**, stack space **O(count)** under the displayed nonnegative-input assumption.

```cpp
int product(int count) {
  if (count <= 1) return 1;
  return count * product(count - 1);
}
```

**Unsupported variable-size keys** — time and auxiliary space **Unknown**.

```cpp
int count(vector<string>& words) {
  unordered_set<string> seen;
  int n = words.size();
  for (int i = 0; i < n; i++) seen.insert(words[i]);
  return seen.size();
}
```

Also confirm that native Description/Editorial/Solutions/Submissions still dismiss the embedded view, the right editor remains usable, and the toolbar still activates the embedded view or fallback side panel. This smoke test was not performed as part of the automated run.
