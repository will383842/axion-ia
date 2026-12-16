// Anciens écrans de la console devenus des onglets de « Visibilité » (lot C3).
// Module PUR, sans import : compatible runtime edge (src/proxy.ts).
//
// Pourquoi dans le proxy et pas seulement dans les pages : les `loading.tsx` de `[adminPrefix]/` et de
// `content-gen/` posent une frontière Suspense AU-DESSUS de ces pages. Le shell part avant la page, le
// statut est déjà envoyé : `permanentRedirect` y rend un 200 portant une redirection côté navigateur,
// pas un 308. Seule une réponse émise avant le rendu est un vrai 308 (prouvé par
// `tests/e2e/visibilite-redirections-308.spec.ts`). Les pages gardent leur `permanentRedirect`
// (repli pour toute entrée qui contournerait le proxy).

const ECHAPPE = /[.*+?^${}()|[\]\\]/g;

/** Chemin (sans langue ni préfixe) → onglet de l'écran « Visibilité » qui le remplace. */
const ANCIENS_ECRANS: Readonly<Record<string, string>> = {
  analytics: "prospects",
  "content-gen/keyword-tracking": "google",
  "content-gen/keyword-strategy": "google",
};

/**
 * Destination (chemin + requête) d'un ancien écran, ou `null` si le chemin n'en est pas un.
 * @param pathname chemin reçu, ex. `/fr/<préfixe>/analytics`
 * @param adminSegment préfixe de la console (variable `ADMIN_URL_PREFIX`)
 */
export function cheminVisibilite(pathname: string, adminSegment: string): string | null {
  const m = new RegExp(`^/(fr|en)/${adminSegment.replace(ECHAPPE, "\\$&")}/(.+?)/?$`).exec(
    pathname,
  );
  const cle = m?.[2];
  const onglet =
    cle !== undefined && Object.prototype.hasOwnProperty.call(ANCIENS_ECRANS, cle)
      ? ANCIENS_ECRANS[cle]
      : undefined;
  if (!m || !onglet) return null;
  return `/${m[1]}/${adminSegment}/content-gen/pilotage?onglet=${onglet}`;
}
