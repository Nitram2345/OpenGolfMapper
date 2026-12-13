import './styles.css';
import { createMap } from './map/createMap';
import { applyImagery } from './map/imagery';
import { t } from './i18n/de';
import { createShell } from './ui/shell';
import { loadSettings, openSettings } from './ui/settings';

document.title = t('appTitle');
const shell = createShell(document.getElementById('app')!, (id) => shell.setActiveTool(id));
shell.setActiveTool('pan');
const map = createMap(shell.mapEl);
map.on('load', () => applyImagery(map, loadSettings()));
shell.onSettings(() => openSettings((s) => applyImagery(map, s)));
