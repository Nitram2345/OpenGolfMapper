export const de = {
  appTitle: 'OpenGolfMapper',
  statusHoles: 'Löcher {n}/{target}',
  toolPan: 'Karte',
  toolSite: 'Gelände',
  toolExisting: 'Bestand',
  undo: 'Zurück',
  redo: 'Wiederholen',
  settings: 'Einstellungen',
  panelToggle: 'Panel ein-/ausklappen',
  close: 'Schließen',
  imagerySource: 'Luftbildquelle',
  imageryNone: 'Kein Luftbild',
  imageryEsri: 'Esri World Imagery (Schlüssel nötig)',
  esriKey: 'Esri-Schlüssel',
  esriRegister: 'Esri-Schlüssel kostenlos registrieren',
  untitled: 'Unbenanntes Projekt',
  importInvalid: 'Die Datei ist kein gültiges OpenGolfMapper-Projekt.',
  importNewerSchema: 'Das Projekt stammt aus einer neueren Programmversion und kann nicht geöffnet werden.',
  autosaveUnavailable: 'Automatisches Speichern nicht möglich – bitte exportieren',
  menu: 'Menü',
  menuNew: 'Neu',
  menuExport: 'Exportieren',
  menuImport: 'Importieren',
  projectName: 'Projektname',
  confirmNew: 'Neues Projekt anlegen? Das aktuelle Projekt wird ersetzt (vorher exportieren, wenn nötig).',
  esriKeyHint: 'Der Schlüssel wird nur in diesem Browser gespeichert.',
};

export function t(key: keyof typeof de, vars?: Record<string, string | number>): string {
  return de[key].replace(/\{(\w+)\}/g, (m, name) => (vars && name in vars ? String(vars[name]) : m));
}
