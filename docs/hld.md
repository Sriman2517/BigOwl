# BigOwl UI architecture (Batch 1.1)

```mermaid
flowchart LR
  L[LeetCode visible problem layout] --> C[WXT isolated content script]
  C --> T[BigOwl Shadow DOM tab]
  C --> F[Extension-origin iframe over left content]
  F --> R[Shared React review UI]
  S[Chrome side panel fallback] --> R
  A[Toolbar action] --> B[Background router]
  B -->|activation message and acknowledgment| C
  B -->|unavailable or other site| S
  F -->|Settings request| C
  C -->|validated runtime message| B
  B -->|open options page| O
  O[Trusted extension options page] --> R
```

The content script runs only on `https://leetcode.com/problems/*`. It checks the observed public DOM IDs `description_tab`, `submissions_tab`, and `code_tab`, their FlexLayout parent boundaries, and available width. It never reads page text, submission content, or editor values. If the expected left and right panes are missing or too narrow, it adds nothing; the toolbar side panel remains usable.

On a supported layout, the script inserts one Shadow DOM button after Submissions and one extension-origin iframe positioned over the left content rectangle. LeetCode places its active `.flexlayout__tab` content as a sibling of the tab sets, so the overlay mounts as the final child of their shared `.flexlayout__layout` layer. This keeps it above Description while its measured bounds stay within the left pane. The iframe reuses `App` from the side panel. Both surfaces show only Review and History as primary tabs. Native LeetCode nodes remain mounted beneath it; clicking a native tab hides the frame. The right code editor stays outside the overlay bounds. The embedded body has no minimum width, and the light canvas is white; the dark canvas uses neutral charcoal colors. The frame accepts only a light/dark theme message from the content script. A header gear in the embedded frame sends a Settings request that the content script checks against the frame's origin and window, then forwards to the background service worker to open the trusted extension options page. The side panel gear opens that page directly. The settings page uses a centered 640 px maximum width; no credential UI is embedded in LeetCode. The independent-extension notice sits in the footer.

## Planned problem-specific History (Batch 3)

History will derive a problem key from the public problem URL's platform and slug when the active tab is a supported coding problem. Reviews for that key appear by default, with approach, time complexity, auxiliary space complexity and timestamp per attempt, a same-problem comparison action and an optional View all history link. A composite IndexedDB index on `[platform+problemSlug+createdAt]` will serve newest-first problem queries without scanning all reviews. An empty state will state that no analyses exist for the current problem. A non-problem page will show a neutral state and allow View all history. SPA route changes will update the key, cancel or supersede the previous query and discard responses whose key no longer matches. This uses no LeetCode internal API, private state or scraped problem database. IndexedDB history and comparison remain unimplemented until Batch 3.

Mutation observers, resize observation, and WXT location-change events reconcile SPA re-renders and panel resizing. A pointer press on BigOwl is handled in capture phase before FlexLayout can replace the injected node; the requested open state survives a same-route remount. A pointer press or click on any native tab in the left tab container closes the overlay, including a tab LeetCode already considers selected; the native event continues to LeetCode. Route changes reset the open state. The embedded React page sends a ready message before the content script sends theme updates, so the initial `about:blank` frame cannot receive an extension-targeted message. The script removes its button, frame, and listeners when its context is invalidated or the layout no longer matches. The selectors are intentionally fail-closed because LeetCode can change its DOM without notice. No browser integration smoke test is implied by the build; manual Chrome verification is required after each selector change.

The background action handler uses temporary `activeTab` access to route toolbar clicks by URL. On a supported LeetCode problem page it sends an activation message to the existing content script and requires a success acknowledgment before leaving the side panel closed. A missing script or failed acknowledgment triggers `sidePanel.open`; other sites open it directly in the action handler. Chrome requires a user gesture for `sidePanel.open`, so the asynchronous fallback path needs a real Chrome smoke test after each change to this routing. The extension does not request `tabs`, `scripting`, or broader host access for this behavior.
