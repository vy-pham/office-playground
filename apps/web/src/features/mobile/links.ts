/**
 * The in-app path for a link that opened the app: `officeplayground://r/team#k=…` or
 * `https://<site>/r/team#k=…` → `/r/team#k=…`. Only the courtyard and room paths are
 * accepted; anything else gives null.
 */
export function linkPath(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const path = u.protocol.startsWith('http') ? u.pathname : `/${u.host}${u.pathname}`;
  const clean = path.replace(/\/+$/, '') || '/';
  if (clean !== '/' && !/^\/r\/[^/]+$/.test(clean)) return null;
  return `${clean}${u.hash}`;
}
