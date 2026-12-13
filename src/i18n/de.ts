export const de = {
  appTitle: 'OpenGolfMapper',
  statusHoles: 'Löcher {n}/{target}',
};

export function t(key: keyof typeof de, vars?: Record<string, string | number>): string {
  return de[key].replace(/\{(\w+)\}/g, (m, name) => (vars && name in vars ? String(vars[name]) : m));
}
