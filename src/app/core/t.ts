import es from '../../i18n/es.json';

/** Texto visible por clave `área.pantalla.elemento`; `{nombre}` se sustituye con `params`. */
export function t(key: string, params: Record<string, string | number> = {}): string {
  let node: unknown = es;
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
  if (typeof node !== 'string') return key;
  return node.replace(/\{(\w+)\}/g, (all, name: string) => String(params[name] ?? all));
}
