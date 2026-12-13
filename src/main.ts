import './styles.css';
import { createMap } from './map/createMap';
import { t } from './i18n/de';

document.title = t('appTitle');
createMap(document.getElementById('map')!);
