// SEO 2026-12-02 (#2694) — les pages croisées /secteurs/<secteur>/<prestation> (50 URLs) sont
// redirigées en 301 vers le pilier /secteurs/<secteur>.
//
// Cette table vit ICI, une seule fois : `next.config.ts` l'importe pour poser la règle, et le
// contrat des épingles (`src/server/epingles/chemin-page.ts`) l'importe pour calculer la page
// où une image s'affiche. Deux copies divergeraient en silence.
//
// Module PUR et sans dépendance : `next.config.ts` le charge avant tout le reste.

export const SECTEURS_REDIRIGES = [
  "comptabilite_finance",
  "btp_immobilier",
  "restauration_hotellerie",
  "sante_medecine",
  "juridique",
  "commerce_retail",
  "industrie_logistique",
  "artisanat_services",
  "rh_recrutement",
  "collectivites_public",
] as const;

export const PRESTATIONS_REDIRIGEES = [
  "audit",
  "implementation",
  "un-a-un",
  "sites-web-augmentes",
  "interventions-formations",
] as const;

/** La règle posée telle quelle dans `redirects()` de `next.config.ts`. */
export const REDIRECTION_SECTEURS_PRESTATIONS_VIDES = {
  source: `/:locale(fr|en)/secteurs/:secteur(${SECTEURS_REDIRIGES.join("|")})/:prestation(${PRESTATIONS_REDIRIGEES.join("|")})`,
  destination: "/:locale/secteurs/:secteur",
  statusCode: 301,
} as const;

const RE_CROISEE = new RegExp(
  `^(?:/(?:fr|en))?/secteurs/(${SECTEURS_REDIRIGES.join("|")})/(?:${PRESTATIONS_REDIRIGEES.join("|")})$`,
);

/**
 * Si `chemin` (sans paramètres) est une page croisée redirigée, rend la cible finale FR
 * (`/fr/secteurs/<secteur>`) ; sinon `null`. Même résultat que la règle ci-dessus après
 * aplatissement : `/en/…` et la forme sans langue vont droit au pilier FR.
 */
export function cibleSecteurPrestationVide(chemin: string): string | null {
  const m = RE_CROISEE.exec(chemin);
  return m ? `/fr/secteurs/${m[1]}` : null;
}
