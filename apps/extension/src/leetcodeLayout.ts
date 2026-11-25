export interface ProblemLayout {
  tabContainer: HTMLElement;
  submissionsButton: HTMLElement;
  leftContent: HTMLElement;
  overlayLayer: HTMLElement;
  availableWidth: number;
  barWidth: number;
}

export type LayoutInspection =
  | { ok: true; layout: ProblemLayout }
  | { ok: false; reason: string; details?: Record<string, string | number | boolean> };

const problemPath = /^\/problems\/[^/]+\/(?:description|editorial|solutions|submissions)?\/?$/;

// Only inspected layout metadata is used. No problem text, code, or submissions are read.
export function inspectProblemLayout(doc: Document, pathname: string): LayoutInspection {
  if (!problemPath.test(pathname)) return { ok: false, reason: 'not a supported problem route', details: { pathname } };

  const description = doc.getElementById('description_tab');
  const submissions = doc.getElementById('submissions_tab');
  const code = doc.getElementById('code_tab');
  if (!description || !submissions || !code) {
    return { ok: false, reason: 'required visible tab IDs are missing', details: { description: !!description, submissions: !!submissions, code: !!code } };
  }

  const submissionsButton = submissions.closest<HTMLElement>('.flexlayout__tab_button');
  const descriptionButton = description.closest<HTMLElement>('.flexlayout__tab_button');
  const tabContainer = submissionsButton?.parentElement;
  const leftTabset = submissions.closest<HTMLElement>('.flexlayout__tabset');
  const rightTabset = code.closest<HTMLElement>('.flexlayout__tabset');
  const leftContent = leftTabset?.querySelector<HTMLElement>(':scope > .flexlayout__tabset_content');
  const overlayLayer = leftTabset?.parentElement;
  if (!submissionsButton || !descriptionButton || !tabContainer || !leftContent || !rightTabset || !overlayLayer) {
    return { ok: false, reason: 'FlexLayout tab or pane boundary is missing', details: { submissionsButton: !!submissionsButton, descriptionButton: !!descriptionButton, tabContainer: !!tabContainer, leftContent: !!leftContent, rightTabset: !!rightTabset, overlayLayer: !!overlayLayer } };
  }
  if (!tabContainer.contains(descriptionButton) || leftTabset === rightTabset || overlayLayer !== rightTabset.parentElement || !overlayLayer.classList.contains('flexlayout__layout')) {
    return { ok: false, reason: 'left and right pane boundaries do not match the observed layout' };
  }
  if (doc.defaultView?.getComputedStyle(overlayLayer).position === 'static') {
    return { ok: false, reason: 'FlexLayout overlay layer is not positioned' };
  }

  const bar = tabContainer.parentElement;
  if (!bar) return { ok: false, reason: 'left tab bar is missing' };
  const barWidth = bar?.getBoundingClientRect().width ?? 0;
  const tabsWidth = tabContainer.getBoundingClientRect().width;
  const ourTabWidth = tabContainer.querySelector('#bigowl-extension-tab')?.getBoundingClientRect().width ?? 0;
  const leftRect = leftContent.getBoundingClientRect();
  const rightRect = rightTabset.getBoundingClientRect();
  if (leftRect.width < 280 || leftRect.height < 160) {
    return { ok: false, reason: 'left panel is too small or hidden', details: { width: Math.round(leftRect.width), height: Math.round(leftRect.height) } };
  }
  if (rightRect.left < leftRect.right - 2) {
    return { ok: false, reason: 'right editor is not beside the left panel', details: { leftRight: Math.round(leftRect.right), rightLeft: Math.round(rightRect.left) } };
  }
  if (barWidth <= 0) return { ok: false, reason: 'left tab bar is hidden' };

  return { ok: true, layout: { tabContainer, submissionsButton, leftContent, overlayLayer, barWidth, availableWidth: barWidth - tabsWidth + ourTabWidth } };
}

export function findProblemLayout(doc: Document, pathname: string): ProblemLayout | null {
  const inspection = inspectProblemLayout(doc, pathname);
  return inspection.ok ? inspection.layout : null;
}
