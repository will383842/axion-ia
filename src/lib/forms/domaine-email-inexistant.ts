// Avertissement à la saisie : le domaine de cette adresse existe-t-il ? (client, ~0,4 Ko)
//
// Ne rend `true` que si le serveur PROUVE l'absence du domaine. Réseau coupé, délai de 4 s,
// réponse illisible : `false` — jamais de blocage, jamais d'erreur affichée. Aucune dépendance :
// pas d'alourdissement du bundle des formulaires.
export async function domaineEmailInexistant(email: string): Promise<boolean> {
  const domaine = email.trim().toLowerCase().split("@")[1] ?? "";
  if (!domaine.includes(".")) return false;
  const ctrl = new AbortController();
  const minuteur = setTimeout(() => ctrl.abort(), 4_000);
  try {
    const r = await fetch(`/api/verifier-domaine-email?d=${encodeURIComponent(domaine)}`, {
      signal: ctrl.signal,
    });
    if (!r.ok) return false;
    const j = (await r.json()) as { verdict?: unknown };
    return j.verdict === "non";
  } catch {
    return false;
  } finally {
    clearTimeout(minuteur);
  }
}

/** Les deux adresses ont-elles le même domaine ? (écarte une réponse arrivée après une nouvelle frappe) */
export function memeDomaineEmail(a: string, b: string): boolean {
  const d = (x: string) => x.trim().toLowerCase().split("@")[1] ?? "";
  return d(a) === d(b);
}
