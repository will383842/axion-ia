/**
 * Contrôle d'une adresse de flux RSS saisie en console : http(s) seulement, hôte public.
 * Contrôle syntaxique (sans DNS) ; le worker de collecte refait le contrôle réseau
 * via `ssrfSafeFetch` au moment de la requête.
 */

function ipv4Prive(h: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

function ipv6PriveOuMappee(h: string): boolean {
  const s = h.toLowerCase();
  if (s === "::" || s === "::1") return true;
  if (s.startsWith("::ffff:")) return true; // IPv4 mappée : refusée par prudence
  return /^f[cd][0-9a-f]{2}:/.test(s) || /^fe[89ab][0-9a-f]:/.test(s);
}

export function motifRefusUrlFluxRss(valeur: string): string | null {
  let u: URL;
  try {
    u = new URL(valeur.trim());
  } catch {
    return "Adresse invalide.";
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    return "Seules les adresses http:// et https:// sont acceptées.";
  }
  if (u.username || u.password) return "L'adresse ne doit pas contenir d'identifiants.";
  const hote = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!hote) return "Adresse invalide.";
  const interne =
    hote === "localhost" ||
    hote.endsWith(".localhost") ||
    hote.endsWith(".local") ||
    hote.endsWith(".internal") ||
    (!hote.includes(".") && !hote.includes(":"));
  if (interne || ipv4Prive(hote) || (hote.includes(":") && ipv6PriveOuMappee(hote))) {
    return "L'adresse doit pointer vers un site public (pas de réseau privé ni local).";
  }
  return null;
}

export function estUrlFluxRssPublique(valeur: string): boolean {
  return motifRefusUrlFluxRss(valeur) === null;
}
