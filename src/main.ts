import './styles.css';
import { createMap } from './map/createMap';
import { applyImagery, imagerySource } from './map/imagery';
import { t } from './i18n/de';
import { createShell } from './ui/shell';
import { buildSettingsForm, loadSettings, openSettings, saveSettings } from './ui/settings';
import { createStore } from './state/store';
import { newProject, type Project } from './project/model';
import { createAutosave, loadLastProject } from './project/storage';
import { renderProject } from './map/projectLayers';
import { createDrawController } from './site/drawSite';
import { createEditTool, EXISTING_CFG, FACILITIES_CFG } from './existing/editTool';
import { createSitePanel } from './ui/sitePanel';
import { createMeasureTool } from './measure/measureTool';
import { createHoleTool } from './holes/holeTool';
import type { ToolId } from './ui/shell';
import { createSiteTool } from './site/siteTool';
import { createFindingsUi } from './rules/findingsUi';
import { createScoreUi } from './score/scoreUi';
import { createScorecardUi } from './holes/scorecardUi';
import { createRulesDialog } from './rules/rulesSettings';
import { parseProjectFile, ProjectFileError, serializeProject } from './project/file';

document.title = t('appTitle');
let siteTool: ReturnType<typeof createSiteTool>;
let editTool: ReturnType<typeof createEditTool>;
let facTool: ReturnType<typeof createEditTool>;
let holeTool: ReturnType<typeof createHoleTool>;
let measureTool: ReturnType<typeof createMeasureTool>;
let score: ReturnType<typeof createScoreUi>;
let scorecard: ReturnType<typeof createScorecardUi>;
const wideMq = matchMedia('(min-width: 1024px)');
const selectTool = (id: ToolId): void => {
  if (id === 'score' && !wideMq.matches) { score.openDialog(); return; } // Layout B: dialog only, active tool stays
  if (id === 'scorecard' && !wideMq.matches) { scorecard.openDialog(); return; }
  shell.setActiveTool(id);
  siteTool?.exit();
  editTool?.exit();
  facTool?.exit();
  holeTool?.exit();
  measureTool?.exit();
  score?.setPanelActive(false); scorecard?.setPanelActive(false); findings?.setPanelActive(false); setSettingsPanel(false); // both share panelEl: clear first, then activate the chosen one
  score?.setPanelActive(id === 'score');
  scorecard?.setPanelActive(id === 'scorecard');
  findings?.setPanelActive(id === 'findings');
  setSettingsPanel(id === 'pan' && wideMq.matches);
  if (id === 'site') siteTool?.enter();
  if (id === 'existing') editTool?.enter();
  if (id === 'facilities') facTool?.enter();
  if (id === 'hole') holeTool?.enter();
  if (id === 'measure') measureTool?.enter();
  findings?.setMarkersHidden(id === 'hole'); // markers would cover the hole handles
};
const shell = createShell(document.getElementById('app')!, selectTool);
shell.setActiveTool('pan');
const map = createMap(shell.mapEl);
let mapLoaded = false;
let findings: ReturnType<typeof createFindingsUi> | undefined;
const render = () => mapLoaded && renderProject(map, store.get());
map.on('load', () => {
  applyImagery(map, loadSettings());
  syncImagery();
  mapLoaded = true;
  render();
  findings?.refresh();
});
const lastErr = new Map<string, number>();
map.on('error', (e) => {
  const src = (e as { sourceId?: string }).sourceId;
  if (!src) return;
  const now = Date.now();
  if (now - (lastErr.get(src) ?? 0) < 30_000) return;
  lastErr.set(src, now);
  shell.toast(t('mapSourceError', { src }));
});
const setOpacity = (v: number) => map.getLayer('imagery') && map.setPaintProperty('imagery', 'raster-opacity', v);
const syncImagery = () => {
  const s = loadSettings();
  shell.setImagery(s.imageryOn && !!imagerySource(s), s.imageryOpacity);
};
const onSet = (s: ReturnType<typeof loadSettings>) => (applyImagery(map, s), syncImagery());
const onOp = (v: number) => (setOpacity(v), syncImagery());
const openSettingsDlg = () => openSettings(onSet, onOp);
// Settings form in the right panel while the pan tool is active (Layout A); only clears what it owns.
let settingsPanelOn = false;
function setSettingsPanel(on: boolean): void {
  const was = settingsPanelOn;
  settingsPanelOn = on;
  if (on) shell.panelEl.replaceChildren(buildSettingsForm(onSet, onOp));
  else if (was) shell.panelEl.replaceChildren();
}
setSettingsPanel(wideMq.matches);
shell.onSettings(() => (wideMq.matches ? selectTool('pan') : openSettingsDlg()));
shell.onImageryOpacity((v) => (saveSettings({ ...loadSettings(), imageryOpacity: v }), setOpacity(v), settingsPanelOn && setSettingsPanel(true)));
shell.onImageryToggle(() => {
  const s = loadSettings();
  if (!imagerySource(s)) return openSettingsDlg();
  const next = { ...s, imageryOn: !s.imageryOn };
  saveSettings(next);
  applyImagery(map, next);
  syncImagery();
});

const store = createStore<Project>(newProject());
// a drag preview must not reach the undo/redo stacks
shell.onUndo(() => !holeTool?.isGestureActive() && store.undo());
shell.onRedo(() => !holeTool?.isGestureActive() && store.redo());
const draw = createDrawController(map);
siteTool = createSiteTool(store, shell, draw, createSitePanel(store, shell));
editTool = createEditTool(store, shell, draw, map, EXISTING_CFG);
facTool = createEditTool(store, shell, draw, map, FACILITIES_CFG);
holeTool = createHoleTool(store, shell, map, () => selectTool('pan'));
measureTool = createMeasureTool(map, shell, () => selectTool('pan'));
findings = createFindingsUi(map, store, shell, () => mapLoaded, () => selectTool('findings'), () => selectTool('pan'));
score = createScoreUi(store, shell);
scorecard = createScorecardUi(store, shell);
shell.onRules(createRulesDialog(store, shell));
store.subscribe(render);
store.subscribe((p) => {
  shell.setUndoState(store.canUndo(), store.canRedo());
  shell.setProjectName(p.name);
});
shell.onRename((name) => store.set((p) => ({ ...p, name, updatedAt: new Date().toISOString() })));
shell.onNew(() => confirm(t('confirmNew')) && store.replace(newProject()));
shell.onExport(() => {
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([serializeProject(store.get())], { type: 'application/json' })),
    download: `${store.get().name.replace(/[^\w\- äöüÄÖÜß]/g, '_')}.ogm.json`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
});
shell.onImport(async (file) => {
  try {
    const p = parseProjectFile(await file.text());
    if (confirm(t('confirmImport'))) store.replace(p);
  } catch (e) {
    shell.toast(e instanceof ProjectFileError ? e.message : t('importInvalid'));
  }
});

// Load the last project before autosave starts, so it can't be overwritten by the blank one.
// If the read fails, autosave stays off (it would replace the saved project with a blank one).
loadLastProject().then(
  (p) => {
    store.replace(p ?? store.get());
    createAutosave(store, undefined, () => shell.setWarning(t('autosaveUnavailable')));
  },
  () => shell.setWarning(t('autosaveUnavailable')),
);
wideMq.addEventListener('change', () => { if (!wideMq.matches && (shell.activeTool() === 'score' || shell.activeTool() === 'scorecard')) selectTool('pan'); setSettingsPanel(wideMq.matches && shell.activeTool() === 'pan'); });

