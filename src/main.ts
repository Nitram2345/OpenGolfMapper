import './styles.css';
import { createMap } from './map/createMap';
import { applyImagery } from './map/imagery';
import { t } from './i18n/de';
import { createShell } from './ui/shell';
import { loadSettings, openSettings } from './ui/settings';
import { createStore } from './state/store';
import { newProject, type Project } from './project/model';
import { createAutosave, loadLastProject } from './project/storage';
import { renderProject } from './map/projectLayers';
import { createDrawController } from './site/drawSite';
import { createEditTool } from './existing/editTool';
import { createSitePanel } from './ui/sitePanel';
import { createSiteTool } from './site/siteTool';
import { parseProjectFile, ProjectFileError, serializeProject } from './project/file';

document.title = t('appTitle');
let siteTool: ReturnType<typeof createSiteTool>;
let editTool: ReturnType<typeof createEditTool>;
const shell = createShell(document.getElementById('app')!, (id) => {
  shell.setActiveTool(id);
  siteTool?.exit();
  editTool?.exit();
  if (id === 'site') siteTool?.enter();
  if (id === 'existing') editTool?.enter();
});
shell.setActiveTool('pan');
const map = createMap(shell.mapEl);
let mapLoaded = false;
const render = () => mapLoaded && renderProject(map, store.get());
map.on('load', () => {
  applyImagery(map, loadSettings());
  mapLoaded = true;
  render();
});
shell.onSettings(() => openSettings((s) => applyImagery(map, s)));

const store = createStore<Project>(newProject());
shell.onUndo(() => store.undo());
shell.onRedo(() => store.redo());
const draw = createDrawController(map);
siteTool = createSiteTool(store, shell, draw, createSitePanel(store, shell));
editTool = createEditTool(store, shell, draw, map);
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
    download: `${store.get().name}.ogm.json`,
  });
  a.click();
  URL.revokeObjectURL(a.href);
});
shell.onImport(async (file) => {
  try {
    store.replace(parseProjectFile(await file.text()));
  } catch (e) {
    shell.toast(e instanceof ProjectFileError ? e.message : t('importInvalid'));
  }
});

// Load the last project before autosave starts, so it can't be overwritten by the blank one.
// If the read fails, autosave stays off (it would replace the saved project with a blank one).
loadLastProject().then(
  (p) => {
    store.replace(p ?? store.get());
    createAutosave(store, undefined, () => (shell.statusEl.textContent = t('autosaveUnavailable')));
  },
  () => (shell.statusEl.textContent = t('autosaveUnavailable')),
);
