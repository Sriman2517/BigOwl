import { vi } from 'vitest';

export function pageFixture() {
  document.body.innerHTML = `<div class="flexlayout__layout" id="layout" style="position:absolute">
    <div class="flexlayout__tabset" id="left-pane">
      <div class="flexlayout__tabset_tabbar_inner" id="left-bar"><div class="flexlayout__tabset_tabbar_inner_tab_container" id="left-tabs">
        <div class="flexlayout__tab_button flexlayout__tab_button--selected"><div id="description_tab">Description</div></div>
        <div class="flexlayout__tab_button"><div id="editorial_tab">Editorial</div></div>
        <div class="flexlayout__tab_button"><div id="solutions_tab">Solutions</div></div>
        <div class="flexlayout__tab_button"><div id="submissions_tab">Submissions</div></div>
      </div></div>
      <div class="flexlayout__tabset_content" id="left-content"></div>
    </div>
    <div class="flexlayout__tabset" id="right-pane"><div id="code_tab">Code</div><div class="flexlayout__tabset_content"></div></div>
    <div class="flexlayout__tab" id="native-description">Native content</div>
    <div class="flexlayout__tab" id="native-editor">Editor stays here</div>
  </div>`;
  const rect = (left: number, width: number, height = 600, top = 0) => ({ left, right: left + width, x: left, y: top, width, height, top, bottom: top + height, toJSON: () => ({}) });
  vi.spyOn(document.getElementById('layout')!, 'getBoundingClientRect').mockReturnValue(rect(10, 1260, 636));
  vi.spyOn(document.getElementById('left-bar')!, 'getBoundingClientRect').mockReturnValue(rect(10, 626));
  vi.spyOn(document.getElementById('left-tabs')!, 'getBoundingClientRect').mockReturnValue(rect(10, 418));
  vi.spyOn(document.getElementById('left-content')!, 'getBoundingClientRect').mockReturnValue(rect(10, 626, 600, 36));
  vi.spyOn(document.getElementById('right-pane')!, 'getBoundingClientRect').mockReturnValue(rect(644, 626));
}
