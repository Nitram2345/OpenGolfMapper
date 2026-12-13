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
  esriKeyHint: 'Der Schlüssel wird nur in diesem Browser gespeichert.',
};

export function t(key: keyof typeof de, vars?: Record<string, string | number>): string {
  return de[key].replace(/\{(\w+)\}/g, (m, name) => (vars && name in vars ? String(vars[name]) : m));
}
