/**
 * Cohérence de l'index des plans (P-sitemap-2) : détecteurs PURS (aucun réseau, base ni variable d'environnement).
 * Des chemins de plans publics et des nombres seulement.
 *
 * Quatre questions : (1) un plan listé répond-il, et n'est-il pas vide ? (2) un plan servi en 200 est-il
 * resté hors de l'index (orphelin) ? (3) Google connaît-il un plan que l'index ne liste plus ? (la suppression
 * dans la Search Console reste un geste humain) ; (4) l'index a-t-il perdu un plan depuis la veille ?
 */

export interface LecturePlan {
  /** Chemin du plan (`/sitemap-x.xml`). */
  readonly chemin: string;
  /** Statut HTTP, `null` si la requête n'a pas abouti. */
  readonly statut: number | null;
  /** Nombre d'`<url>` lues (0 si illisible). */
  readonly urls: number;
}

export type MotifIndex =
  "injoignable" | "erreur_http" | "vide" | "orphelin" | "inconnu_de_l_index_google" | "plan_perdu";

export interface AnomalieIndex {
  readonly motif: MotifIndex;
  readonly chemin: string;
}

/**
 * Plans connus du code, servis en 200 mais volontairement hors de l'index : « retirés voulus », sans alerte.
 * D-Q3 : le brouillon de refonte doit les supprimer ; rien ne les remet à l'index tant qu'il
 * n'est pas fusionné.
 */
export const PLANS_RETIRES_VOULUS: ReadonlyArray<string> = [
  "/sitemap-images-villes-t2.xml",
  "/sitemap-images-villes-t3-t4.xml",
];

/**
 * Toutes les routes de plans du code (`src/app/sitemap-*.xml/`, `src/app/sitemaps/*.xml/`), hors l'index
 * lui-même : candidates à « orphelin » dès qu'elles manquent à l'index. Liste fermée, tenue égale au disque par
 * `index-coherence.spec.ts`. Avant, la liste ne contenait que les deux « retirés voulus » : le détecteur (2) ne
 * pouvait jamais alerter. Un plan conditionnel hors index (vide, 404 voulu) n'est pas orphelin : `orphelins`
 * exige 200 et au moins une URL.
 */
export const PLANS_CANDIDATS_ORPHELINS: ReadonlyArray<string> = [
  "/sitemap-avis.xml",
  "/sitemap-blog.xml",
  "/sitemap-carrieres.xml",
  "/sitemap-cas-concrets.xml",
  "/sitemap-images-blog.xml",
  "/sitemap-images-services.xml",
  "/sitemap-images-villes-t1.xml",
  "/sitemap-images-villes-t2.xml",
  "/sitemap-images-villes-t3-t4.xml",
  "/sitemap-knowledge.xml",
  "/sitemap-news-evergreen.xml",
  "/sitemap-news.xml",
  "/sitemap-presse.xml",
  "/sitemap-recrutement.xml",
  "/sitemap-tour-france-ia.xml",
  "/sitemap-videos.xml",
  "/sitemaps/equipe.xml",
  "/sitemaps/images-en.xml",
  "/sitemaps/images-equipe.xml",
  "/sitemaps/images-fr.xml",
];

/**
 * Plans d'actualités : vides en creux d'actu, et alors retirés de l'index par la route (voulu). Servis en 200
 * sans aucune adresse, ils ne sont ni « perdus » ni « à retirer » de la Search Console.
 */
export const PLANS_VIDES_NORMAUX: ReadonlyArray<string> = [
  "/sitemap-news.xml",
  "/sitemap-news-evergreen.xml",
];

/** Les plans d'actualités lus aujourd'hui en 200 et vides. */
export function videsNormaux(lectures: ReadonlyArray<LecturePlan>): ReadonlySet<string> {
  return new Set(
    lectures
      .filter((l) => PLANS_VIDES_NORMAUX.includes(l.chemin) && l.statut === 200 && l.urls === 0)
      .map((l) => l.chemin),
  );
}

const INDEX_LUI_MEME = "/sitemap-index.xml";

/** Chemin d'une adresse de plan, ou l'adresse brute si elle n'en est pas une. */
export function cheminDePlan(adresse: string): string {
  try {
    return new URL(adresse).pathname;
  } catch {
    return adresse;
  }
}

/** (1) Plan listé à l'index : injoignable, en 4xx/5xx, ou vide. */
export function plansListesEnDefaut(lectures: ReadonlyArray<LecturePlan>): AnomalieIndex[] {
  const out: AnomalieIndex[] = [];
  for (const l of lectures) {
    if (l.statut === null) out.push({ motif: "injoignable", chemin: l.chemin });
    else if (l.statut >= 400) out.push({ motif: "erreur_http", chemin: l.chemin });
    else if (l.statut === 200 && l.urls === 0) out.push({ motif: "vide", chemin: l.chemin });
  }
  return out;
}

/** (2) Orphelins : servis en 200 avec au moins une URL, absents de l'index, non déclarés « retirés voulus ». */
export function orphelins(
  candidats: ReadonlyArray<LecturePlan>,
  dansIndex: ReadonlySet<string>,
  voulus: ReadonlyArray<string> = PLANS_RETIRES_VOULUS,
): { readonly orphelins: AnomalieIndex[]; readonly retiresVoulus: string[] } {
  const attendus = new Set(voulus);
  const out: AnomalieIndex[] = [];
  const retiresVoulus: string[] = [];
  for (const c of candidats) {
    if (dansIndex.has(c.chemin) || c.statut !== 200 || c.urls < 1) continue;
    if (attendus.has(c.chemin)) retiresVoulus.push(c.chemin);
    else out.push({ motif: "orphelin", chemin: c.chemin });
  }
  return { orphelins: out, retiresVoulus };
}

/** (3) Plans connus de la Search Console mais absents de l'index : proposition de suppression (geste de Will). */
export function connusDeGoogleAbsents(
  plansGoogle: ReadonlyArray<string>,
  dansIndex: ReadonlySet<string>,
): AnomalieIndex[] {
  const vus = new Set<string>();
  const out: AnomalieIndex[] = [];
  for (const brut of plansGoogle) {
    const chemin = cheminDePlan(brut);
    if (chemin === INDEX_LUI_MEME || dansIndex.has(chemin) || vus.has(chemin)) continue;
    vus.add(chemin);
    out.push({ motif: "inconnu_de_l_index_google", chemin });
  }
  return out;
}

/** (4) Plans listés la veille et absents aujourd'hui. */
export function plansPerdus(
  veille: ReadonlyArray<string> | null,
  aujourdhui: ReadonlySet<string>,
): AnomalieIndex[] {
  if (!veille) return [];
  return veille
    .filter((c) => !aujourdhui.has(c))
    .map((chemin) => ({ motif: "plan_perdu" as const, chemin }));
}

export function libelleMotif(m: MotifIndex): string {
  switch (m) {
    case "injoignable":
      return "plan listé mais injoignable";
    case "erreur_http":
      return "plan listé qui répond en erreur";
    case "vide":
      return "plan listé mais vide";
    case "orphelin":
      return "plan servi en 200 mais absent de l'index";
    case "inconnu_de_l_index_google":
      return "plan connu de la Search Console mais absent de l'index (à retirer à la main)";
    case "plan_perdu":
      return "plan perdu par l'index depuis la veille";
  }
}
