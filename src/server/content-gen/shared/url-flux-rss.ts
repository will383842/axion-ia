/**
 * Une adresse de flux RSS acceptable : http(s) seulement, et jamais une machine locale ou privée.
 *
 * 🔴 Le schéma n'avait que `z.string().url()` : `ftp://…` et `http://127.0.0.1:6381/` étaient
 * enregistrées comme sources, puis relancées à chaque passage du worker pour échouer. Le worker
 * lit via `ssrfSafeFetch` (c'est le filet) ; on refuse ici, à la saisie, pour que la console ne
 * garde pas de source morte et que la faute se voie tout de suite.
 */
export function estUrlFluxRssAcceptable(brut: string): boolean {
  let u: URL;
  try {
    u = new URL(brut);
  } catch {
    return false;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "" || h === "localhost" || h.endsWith(".localhost")) return false;
  if (h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".lan")) return false;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
  }
  if (h.includes(":")) {
    if (h === "::1" || h === "::" || /^f[cd]/.test(h) || /^fe[89ab]/.test(h)) return false;
  }
  return true;
}
