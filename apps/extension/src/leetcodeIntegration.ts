import { inspectProblemLayout, type ProblemLayout } from './leetcodeLayout';
import { OPEN_SETTINGS, type OpenSettingsRequest } from './settingsMessage';

const TAB_ID = 'bigowl-extension-tab';
const PANEL_ID = 'bigowl-extension-panel';

interface Mount {
  layout: ProblemLayout;
  path: string;
  tabHost: HTMLElement;
  panelHost: HTMLElement;
  iframe: HTMLIFrameElement;
  frameReady: boolean;
  button: HTMLButtonElement;
  resizeObserver?: ResizeObserver;
  onResize: () => void;
  onPointerDown: (event: PointerEvent) => void;
  onMouseDown: (event: MouseEvent) => void;
  onWindowClick: (event: MouseEvent) => void;
  onNativeClick: (event: MouseEvent) => void;
  onNativePointerDown: (event: PointerEvent) => void;
  onFrameLoad: () => void;
  onFrameError: () => void;
  onFrameMessage: (event: MessageEvent) => void;
  overflow?: {
    maxWidth: string;
    overflowX: string;
    overflowY: string;
    scrollbarWidth: string;
    flexShrink: Array<[HTMLElement, string]>;
  };
}

export function startLeetCodeIntegration(doc: Document, embeddedUrl: string): () => void {
  if (!doc.defaultView || !doc.body) {
    console.warn('[BigOwl] content script did not start: document or body is unavailable');
    return () => {};
  }
  const view = doc.defaultView;
  const frameUrl = new URL(embeddedUrl);
  const frameOrigin = `${frameUrl.protocol}//${frameUrl.host}`;
  let mounted: Mount | null = null;
  let scheduled = false;
  let stopped = false;
  let lastDiagnostic = '';
  let openRequested = false;
  let currentPath = view.location.pathname;
  let lastPointerActivation = Number.NEGATIVE_INFINITY;

  function diagnostic(reason: string, details?: Record<string, string | number | boolean>) {
    const signature = `${reason}:${JSON.stringify(details ?? {})}`;
    if (signature === lastDiagnostic) return;
    lastDiagnostic = signature;
    console.info('[BigOwl] integration:', reason, details ?? {});
  }

  function dark() { return doc.documentElement.classList.contains('dark'); }
  function sendTheme() {
    if (!mounted) return;
    mounted.tabHost.dataset.theme = dark() ? 'dark' : 'light';
    mounted.panelHost.style.background = dark() ? '#1a1a1a' : '#fff';
    if (mounted.frameReady) mounted.iframe.contentWindow?.postMessage({ type: 'bigowl:theme', dark: dark() }, frameOrigin);
  }
  function positionOverlay(layout: ProblemLayout, panel: HTMLElement) {
    const content = layout.leftContent.getBoundingClientRect();
    const layer = layout.overlayLayer.getBoundingClientRect();
    panel.style.left = `${content.left - layer.left}px`;
    panel.style.top = `${content.top - layer.top}px`;
    panel.style.width = `${content.width}px`;
    panel.style.height = `${content.height}px`;
  }
  function close() {
    const wasOpen = openRequested;
    openRequested = false;
    if (!mounted) return;
    mounted.panelHost.hidden = true;
    mounted.panelHost.style.display = 'none';
    mounted.button.setAttribute('aria-pressed', 'false');
    if (wasOpen) console.info('[BigOwl] overlay hidden after native tab activation');
  }
  function remove(reason = 'teardown') {
    if (!mounted) return;
    const current = mounted;
    mounted = null;
    console.info('[BigOwl] removing embedded mount', { reason, path: current.path });
    current.layout.tabContainer.removeEventListener('click', current.onNativeClick, true);
    current.layout.tabContainer.removeEventListener('pointerdown', current.onNativePointerDown, true);
    view.removeEventListener('pointerdown', current.onPointerDown, true);
    view.removeEventListener('mousedown', current.onMouseDown, true);
    view.removeEventListener('click', current.onWindowClick, true);
    view.removeEventListener('resize', current.onResize);
    current.resizeObserver?.disconnect();
    current.iframe.removeEventListener('load', current.onFrameLoad);
    current.iframe.removeEventListener('error', current.onFrameError);
    view.removeEventListener('message', current.onFrameMessage);
    current.tabHost.remove();
    current.panelHost.remove();
    if (current.overflow) {
      const style = current.layout.tabContainer.style;
      style.maxWidth = current.overflow.maxWidth;
      style.overflowX = current.overflow.overflowX;
      style.overflowY = current.overflow.overflowY;
      style.scrollbarWidth = current.overflow.scrollbarWidth;
      for (const [element, previous] of current.overflow.flexShrink) element.style.flexShrink = previous;
    }
  }
  function attach(layout: ProblemLayout, path: string) {
    // Another copy of this content script may still be shutting down.
    if (doc.getElementById(TAB_ID) || doc.getElementById(PANEL_ID)) {
      diagnostic('an existing BigOwl mount prevented a duplicate');
      return;
    }

    const compact = layout.availableWidth < 80;
    const tabWidth = compact ? 36 : 76;
    const needsOverflow = layout.availableWidth < tabWidth;

    const tabHost = doc.createElement('bigowl-tab');
    tabHost.id = TAB_ID;
    tabHost.dataset.theme = dark() ? 'dark' : 'light';
    tabHost.dataset.compact = String(compact);
    tabHost.style.cssText = `display:block;flex:none;width:${tabWidth}px;height:28px;`;
    const shadow = tabHost.attachShadow({ mode: 'open' });
    const style = doc.createElement('style');
    style.textContent = `:host{display:block;font:13px system-ui,sans-serif;color:#345bbd} :host([data-theme="dark"]){color:#9bb7ff} button{box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:4px;width:100%;height:28px;border:0;border-radius:4px;background:transparent;color:inherit;font:600 11px system-ui,sans-serif;cursor:pointer} button:hover,button[aria-pressed="true"]{background:rgba(87,115,186,.13)} button:focus-visible{outline:2px solid #587aee;outline-offset:-2px} span{display:inline-grid;place-items:center;width:16px;height:16px;border-radius:4px;background:#345bbd;color:white;font-size:10px} :host([data-compact="true"]) b{display:none}`;
    const button = doc.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', 'Open BigOwl independent extension');
    button.setAttribute('aria-pressed', 'false');
    button.title = 'BigOwl is an independent extension, not affiliated with LeetCode';
    const mark = doc.createElement('span');
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = 'B';
    const label = doc.createElement('b');
    label.textContent = 'BigOwl';
    button.append(mark, label);
    shadow.append(style, button);

    const panelHost = doc.createElement('div');
    panelHost.id = PANEL_ID;
    panelHost.hidden = !openRequested;
    panelHost.style.cssText = `position:absolute;z-index:10;background:#fff;display:${openRequested ? 'block' : 'none'};overflow:hidden;`;
    button.setAttribute('aria-pressed', String(openRequested));
    const iframe = doc.createElement('iframe');
    iframe.title = 'BigOwl independent practice review';
    iframe.src = embeddedUrl;
    iframe.style.cssText = 'display:block;width:100%;height:100%;border:0;';
    panelHost.append(iframe);

    positionOverlay(layout, panelHost);
    let overflow: Mount['overflow'];
    if (needsOverflow) {
      const tabStyle = layout.tabContainer.style;
      overflow = {
        maxWidth: tabStyle.maxWidth,
        overflowX: tabStyle.overflowX,
        overflowY: tabStyle.overflowY,
        scrollbarWidth: tabStyle.scrollbarWidth,
        flexShrink: Array.from(layout.tabContainer.children).map((element) => [element as HTMLElement, (element as HTMLElement).style.flexShrink]),
      };
      tabStyle.maxWidth = `${Math.floor(layout.barWidth)}px`;
      tabStyle.overflowX = 'auto';
      tabStyle.overflowY = 'hidden';
      tabStyle.scrollbarWidth = 'none';
      for (const [element] of overflow.flexShrink) element.style.flexShrink = '0';
    }
    layout.submissionsButton.after(tabHost);
    // FlexLayout paints the active .flexlayout__tab as a later sibling of the
    // tabset. Mount above that sibling, using the left content rectangle only.
    layout.overlayLayer.append(panelHost);
    if (needsOverflow) layout.tabContainer.scrollLeft = layout.tabContainer.scrollWidth;

    const onNativeActivation = (event: Event) => {
      if (event.composedPath().includes(tabHost)) return;
      if (event.target instanceof Element && event.target.closest('.flexlayout__tab_button')) close();
    };
    const onNativeClick = (event: MouseEvent) => onNativeActivation(event);
    const onNativePointerDown = (event: PointerEvent) => onNativeActivation(event);
    const onFrameLoad = () => {
      console.info('[BigOwl] embedded iframe load event', { connected: iframe.isConnected, src: iframe.src });
    };
    const onFrameError = () => console.error('[BigOwl] embedded iframe failed to load', { src: iframe.src });
    const onFrameMessage = (event: MessageEvent) => {
      if (event.source !== iframe.contentWindow || event.origin !== frameOrigin) return;
      if (event.data?.type === 'bigowl:ready') {
        if (!mounted) return;
        mounted.frameReady = true;
        console.info('[BigOwl] embedded React review initialized');
        sendTheme();
      }
      if (event.data?.type === OPEN_SETTINGS) {
        void browser.runtime.sendMessage<OpenSettingsRequest, { opened: boolean }>({ type: OPEN_SETTINGS })
          .then(({ opened }) => {
            if (!opened) console.error('[BigOwl] settings page could not be opened');
          })
          .catch((error) => console.error('[BigOwl] settings request failed', error));
      }
    };
    const onResize = () => schedule();
    const toggle = () => {
      if (!mounted) {
        console.warn('[BigOwl] activation ignored: mount was already removed');
        return;
      }
      openRequested = !openRequested;
      if (openRequested) positionOverlay(mounted.layout, mounted.panelHost);
      mounted.panelHost.hidden = !openRequested;
      mounted.panelHost.style.display = openRequested ? 'block' : 'none';
      mounted.button.setAttribute('aria-pressed', String(openRequested));
      if (openRequested) { sendTheme(); mounted.iframe.focus(); }
      const rect = mounted.panelHost.getBoundingClientRect();
      console.info('[BigOwl] overlay toggled', { open: openRequested, hidden: mounted.panelHost.hidden, display: view.getComputedStyle(mounted.panelHost).display, width: Math.round(rect.width), height: Math.round(rect.height), iframeConnected: mounted.iframe.isConnected, layer: mounted.panelHost.parentElement?.className });
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || !event.composedPath().includes(tabHost)) return;
      console.info('[BigOwl] in-page tab pointer received', { tabConnected: tabHost.isConnected });
      lastPointerActivation = view.performance.now();
      event.stopPropagation();
      toggle();
    };
    const onMouseDown = (event: MouseEvent) => {
      if (event.button === 0 && event.composedPath().includes(tabHost)) event.stopPropagation();
    };
    const onWindowClick = (event: MouseEvent) => {
      if (!event.composedPath().includes(tabHost)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.detail > 0 && view.performance.now() - lastPointerActivation < 1000) return;
      console.info('[BigOwl] in-page tab click received', { tabConnected: tabHost.isConnected, panelConnected: panelHost.isConnected });
      toggle();
    };
    const resizeObserver = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(onResize);
    resizeObserver?.observe(layout.leftContent);
    resizeObserver?.observe(layout.overlayLayer);
    layout.tabContainer.addEventListener('click', onNativeClick, true);
    layout.tabContainer.addEventListener('pointerdown', onNativePointerDown, true);
    view.addEventListener('pointerdown', onPointerDown, true);
    view.addEventListener('mousedown', onMouseDown, true);
    view.addEventListener('click', onWindowClick, true);
    view.addEventListener('resize', onResize);
    iframe.addEventListener('load', onFrameLoad);
    iframe.addEventListener('error', onFrameError);
    view.addEventListener('message', onFrameMessage);
    mounted = { layout, path, tabHost, panelHost, iframe, frameReady: false, button, resizeObserver, onResize, onPointerDown, onMouseDown, onWindowClick, onNativeClick, onNativePointerDown, onFrameLoad, onFrameError, onFrameMessage, overflow };
    diagnostic('mounted beside Submissions', { compact, overflow: needsOverflow, availableWidth: Math.round(layout.availableWidth), tabWidth });
  }
  function reconcile() {
    scheduled = false;
    if (stopped) return;
    const path = view.location.pathname;
    if (path !== currentPath) {
      openRequested = false;
      currentPath = path;
    }
    const inspection = inspectProblemLayout(doc, path);
    if (!inspection.ok) {
      diagnostic(inspection.reason, inspection.details);
      remove(`layout unavailable: ${inspection.reason}`);
      return;
    }
    const layout = inspection.layout;
    if (mounted && mounted.path === path && mounted.layout.tabContainer === layout.tabContainer && mounted.layout.leftContent === layout.leftContent && mounted.layout.overlayLayer === layout.overlayLayer && mounted.tabHost.isConnected && mounted.panelHost.isConnected) {
      positionOverlay(layout, mounted.panelHost);
      sendTheme();
      return;
    }
    remove('SPA layout changed or injected nodes were detached');
    try { attach(layout, path); }
    catch (error) {
      console.error('[BigOwl] mounting failed', error);
      doc.getElementById(TAB_ID)?.remove();
      doc.getElementById(PANEL_ID)?.remove();
    }
  }
  function schedule() {
    if (scheduled || stopped) return;
    scheduled = true;
    queueMicrotask(reconcile);
  }

  const pageObserver = new MutationObserver(schedule);
  pageObserver.observe(doc.body, { childList: true, subtree: true });
  const themeObserver = new MutationObserver(sendTheme);
  themeObserver.observe(doc.documentElement, { attributes: true, attributeFilter: ['class'] });
  view.addEventListener('popstate', schedule);
  view.addEventListener('wxt:locationchange', schedule);
  diagnostic('content script started', { pathname: view.location.pathname });
  reconcile();

  return () => {
    stopped = true;
    pageObserver.disconnect();
    themeObserver.disconnect();
    view.removeEventListener('popstate', schedule);
    view.removeEventListener('wxt:locationchange', schedule);
    remove('content script invalidated');
    diagnostic('content script stopped');
  };
}

export function activateEmbeddedReview(doc: Document): boolean {
  const host = doc.getElementById(TAB_ID);
  const panel = doc.getElementById(PANEL_ID);
  const button = host?.shadowRoot?.querySelector<HTMLButtonElement>('button');
  if (!host?.isConnected || !panel?.isConnected || !button?.isConnected) return false;
  if (panel.hidden) button.click();
  const rect = panel.getBoundingClientRect();
  return !panel.hidden && doc.defaultView?.getComputedStyle(panel).display !== 'none' && rect.width > 0 && rect.height > 0;
}
