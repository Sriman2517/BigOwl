# ADR 0002: Isolated LeetCode practice surface

Status: accepted for Batch 1.1, 2026-11-25.

## Decision

Add a narrowly scoped WXT content script that attaches a BigOwl button beside the observed Submissions tab only when the left and right FlexLayout panes are identifiable and there is room. Show the existing review UI in an extension-origin iframe over the left pane. Keep the Chrome side panel as fallback and an extension options page for settings.

## Evidence and alternatives

On the public Group Anagrams workspace inspected on 2026-11-25, `submissions_tab` and `description_tab` were siblings within the left FlexLayout tab container. Its content rectangle was separate from the `code_tab` pane on the right. The active Description `.flexlayout__tab` was an absolutely positioned sibling of the tab sets inside `.flexlayout__layout`, while `.flexlayout__tabset_content` was empty. Mounting the iframe inside that empty node placed it beneath Description. The iframe now mounts last in the shared layout layer and uses the measured left content rectangle, with resize reconciliation. A native FlexLayout tab would require private application state and was rejected. An iframe provides CSS isolation without copying LeetCode UI. A floating launcher was reserved for a layout where the observed tab structure cannot be used; the current implementation fails closed and relies on the toolbar side panel instead.

## Risks

The host DOM is outside BigOwl's control and may re-render or change. The iframe is an extension resource exposed only to `https://leetcode.com/*`. BigOwl must never treat page content as analysis input. A real Chrome smoke test remains necessary before claiming the embedded layout works across accounts, themes, and viewport sizes.

## Toolbar routing amendment

The toolbar action now uses temporary `activeTab` access to identify a problem page. It sends a typed activation request to the content script and accepts only an explicit success acknowledgment; repeat clicks keep the embedded view open. Other sites open the Chrome side panel directly. Missing or failed acknowledgments invoke the side panel fallback. This uses no new UI or broad host permission. Chrome requires `sidePanel.open()` to follow a user action, so the callback fallback must be checked in real Chrome rather than inferred from unit tests. See the [side panel API](https://developer.chrome.com/docs/extensions/reference/api/sidePanel) and [activeTab permission](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab).
