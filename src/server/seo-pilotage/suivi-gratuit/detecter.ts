/**
 * Détection des constats du suivi gratuit (fiche R22). Module PUR : aucune entrée-sortie,
 * aucun appel externe. Reçoit des listes typées, rend une liste de constats.
 */

export type TypeConstat =
  "position_en_baisse" | "lien_casse" | "pagespeed_lent" | "page_non_indexee";

export type Gravite = "haute" | "moyenne" | "basse";

export interface Constat {
  readonly type: TypeConstat;
  readonly url: string;
  readonly gravite: Gravite;
  readonly action_proposee: string;
}

export interface PositionAvantApres {
  readonly url: string;
  readonly requete: string;
  readonly avant: number;
  readonly apres: number;
}

export interface LienCasse {
  readonly urlSource: string;
  readonly urlCible: string;
  readonly codeHttp: number;
}

export interface PagePageSpeed {
  readonly url: string;
  /** Score mobile, 0 à 100. */
  readonly scoreMobile: number;
}

export interface PageNonIndexee {
  readonly url: string;
  readonly motif?: string;
}

export interface EntreesSuivi {
  readonly positions?: ReadonlyArray<PositionAvantApres>;
  readonly liensCasses?: ReadonlyArray<LienCasse>;
  readonly pagesLentes?: ReadonlyArray<PagePageSpeed>;
  readonly pagesNonIndexees?: ReadonlyArray<PageNonIndexee>;
}

/** Une baisse STRICTEMENT supérieure à ce nombre de rangs est signalée. */
export const SEUIL_BAISSE_RANGS = 3;
/** Un score mobile STRICTEMENT inférieur à ce seuil est signalé. */
export const SEUIL_SCORE_MOBILE = 50;

const ORDRE: Record<Gravite, number> = { haute: 0, moyenne: 1, basse: 2 };

export function detecterConstats(entrees: EntreesSuivi): ReadonlyArray<Constat> {
  const out: Constat[] = [];

  for (const p of entrees.positions ?? []) {
    const baisse = p.apres - p.avant; // position plus grande = plus bas dans la page de résultats
    if (!Number.isFinite(baisse) || baisse <= SEUIL_BAISSE_RANGS) continue;
    out.push({
      type: "position_en_baisse",
      url: p.url,
      gravite: baisse > 10 ? "haute" : "moyenne",
      action_proposee: `La requête « ${p.requete} » passe du rang ${p.avant} au rang ${p.apres} : relire le contenu de la page et ses liens internes.`,
    });
  }

  for (const l of entrees.liensCasses ?? []) {
    // Un code illisible (NaN) ou inférieur à 400 n'est pas une erreur de lecture.
    if (!Number.isFinite(l.codeHttp) || l.codeHttp < 400) continue;
    out.push({
      type: "lien_casse",
      url: l.urlCible,
      gravite: l.codeHttp >= 500 ? "haute" : "moyenne",
      action_proposee: `Le lien depuis ${l.urlSource} mène à une page en erreur ${l.codeHttp} : rétablir la page ou poser une redirection 301.`,
    });
  }

  for (const s of entrees.pagesLentes ?? []) {
    if (!Number.isFinite(s.scoreMobile) || s.scoreMobile >= SEUIL_SCORE_MOBILE) continue;
    out.push({
      type: "pagespeed_lent",
      url: s.url,
      gravite: s.scoreMobile < 30 ? "haute" : "moyenne",
      action_proposee: `Score mobile PageSpeed ${s.scoreMobile} (sous ${SEUIL_SCORE_MOBILE}) : alléger images et scripts de la page.`,
    });
  }

  for (const n of entrees.pagesNonIndexees ?? []) {
    out.push({
      type: "page_non_indexee",
      url: n.url,
      gravite: "moyenne",
      action_proposee: `Page non indexée${n.motif ? ` (${n.motif})` : ""} : vérifier canonique, sitemap et maillage interne.`,
    });
  }

  return out.sort((a, b) => ORDRE[a.gravite] - ORDRE[b.gravite]);
}
