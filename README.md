# BigOwl

BigOwl is an independent Chrome Manifest V3 extension for reviewing your own practice solutions. On a supported LeetCode problem layout it adds a BigOwl tab beside Submissions and shows the review in the left panel; Chrome's side panel remains available. This is still a local mock preview: it has no AI integration, static parser, account, or saved history. It never reads the problem statement, submissions, or the site's editor, and sends no code anywhere.

## Requirements

- Node.js 22 LTS (tested with 22.12.0)
- pnpm 11.25.0
- Desktop Chrome with the Side Panel API

## Run

```sh
pnpm install --frozen-lockfile
pnpm dev
```

For a production build:

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select `apps/extension/.output/chrome-mv3`. On `https://leetcode.com/problems/group-anagrams/description/`, look for BigOwl after Submissions and click it. Paste your own code into the BigOwl editor; the LeetCode code editor is never read. Click a native tab to return to LeetCode. The BigOwl toolbar icon activates the embedded view on a supported problem page; if activation is unavailable it opens the native Chrome side panel. On other sites it opens the side panel directly. The WXT dev command can also launch a browser with the extension.

For a manual integration check, reload the extension and the problem page, switch between BigOwl and Description, then navigate to a different problem without a full reload. Confirm one BigOwl tab is present, the review stays within the left pane, the right editor works, and the header gear opens the separate `options.html` settings page. Review and History are the only primary tabs; the optional problem context expands on demand. Check that the settings form stays centered at a wide browser width. Click the toolbar icon before and after opening BigOwl; it should keep the embedded view active without opening the side panel. Check the side panel fallback on a non-LeetCode page and on a problem tab whose content script is unavailable after an extension reload. Repeat in LeetCode light and dark themes and at a narrow window width. If BigOwl does not appear because the layout changed or lacks room, use the toolbar side panel and record the page URL, viewport size, and a screenshot for selector maintenance.

Load the included original C++ example, click **Analyze mock**, inspect the derivation and reveal hints. Editing the source afterward marks the old review stale. Other source receives an explicit **Unknown** result. No submitted code is compiled or executed, and edge cases are suggestions, not passing tests.

## Workspace

- `apps/extension`: WXT React side panel, isolated LeetCode frame, and local mock flow.
- `packages/contracts`: versioned Zod schemas and inferred TypeScript types.
- `docs/decisions`: architecture decisions.

The first review is session-only. History, provider configuration, persistent cache, static AST analysis, and secure local gateway are future milestones. See [AGENTS.md](AGENTS.md) for the product specification. BigOwl is not affiliated with LeetCode. Never paste contest code or third-party content without authorization.
