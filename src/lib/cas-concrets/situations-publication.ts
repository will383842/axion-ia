/**
 * Ce qui est PUBLIC parmi les pages de situation : seul point d'entrée des pages et du plan. SERVEUR SEULEMENT.
 *
 * `situationsOuvertes` sert au hub, aux pages de cas et à `/llms.txt` ; `planSituations` au plan du site.
 */
import "server-only";

import { casConcretsAllumes } from "./cle";
import type { EntreePlan } from "./plan";
import { casPublies, datesDuCas, type EtatPublication } from "./publication";
import type { DatesPage } from "./seo";
import {
  estComplete,
  idsDesCas,
  motifRetenue,
  partiesAffichees,
  voisinesDe,
  type PartieAffichee,
  type Situation,
} from "./situations";
import { toutesLesSituations } from "./situations-chargeur";
import {
  SITUATIONS_ALLUMEES,
  SITUATIONS_DATE_OUVERTURE,
  SOURCE_SITUATIONS,
} from "./situations-config";
import { imageSituation, urlSituation } from "./situations-seo";
import type { CasConcret } from "./types";

export interface EtatSituations {
  /** Le réglage propre aux situations. */
  allumees: boolean;
  /** La clé « cas-concrets ». */
  casAllumes: boolean;
  /** Les cas publiés, tels que les pages les affichent. */
  publies: ReadonlyArray<CasConcret>;
  /** Date de publication d'un cas (AAAA-MM-JJ), venue de la configuration ou du contenu. */
  dateDuCas: (id: string) => string;
}

/** L'état des situations qui découle d'un état de publication des cas (plancher du code, ou effectif). */
export const etatSituations = (etat: EtatPublication): EtatSituations => ({
  allumees: SITUATIONS_ALLUMEES,
  casAllumes: etat.allume,
  publies: casPublies(etat),
  dateDuCas: (id) => datesDuCas(id, etat).publication,
});

/** Plancher du code seul (construction). */
const etatReel = (): EtatSituations => ({
  allumees: SITUATIONS_ALLUMEES,
  casAllumes: casConcretsAllumes(),
  publies: casPublies(),
  dateDuCas: (id) => datesDuCas(id).publication,
});

/** Les deux réglages sont allumés. */
export const situationsAllumees = (etat: EtatSituations = etatReel()): boolean =>
  etat.allumees && etat.casAllumes;

/** Situations publiques, dans l'ordre des fichiers. Tableau vide si l'un des réglages est éteint. */
export function situationsOuvertes(etat: EtatSituations = etatReel()): ReadonlyArray<Situation> {
  if (!situationsAllumees(etat)) return [];
  const ids = new Set(etat.publies.map((c) => c.id));
  return toutesLesSituations().filter(
    (s) => motifRetenue(s) === null && estComplete(s, (id) => ids.has(id)),
  );
}

const derniere = (...dates: string[]): string => dates.sort().at(-1)!;

/**
 * Publication = le jour où la page a pu ouvrir (réglage, puis vague qui la complète). Modification = la plus récente
 * entre cette date, la copie du contenu et le dernier cas ajouté à la page. Jamais l'heure de construction.
 */
export function datesSituation(s: Situation, etat: EtatSituations = etatReel()): DatesPage {
  const publies = new Set(etat.publies.map((c) => c.id));
  const datesCas = new Map(
    idsDesCas(s)
      .filter((id) => publies.has(id))
      .map((id) => [id, etat.dateDuCas(id)]),
  );
  const jours = [...new Set(datesCas.values())].sort();
  const complete = jours.find((j) => estComplete(s, (id) => (datesCas.get(id) ?? "9999") <= j));
  const publication = derniere(SITUATIONS_DATE_OUVERTURE, complete ?? "");
  return {
    publication,
    modification: derniere(publication, SOURCE_SITUATIONS.copieLe, jours.at(-1) ?? ""),
  };
}

export interface DonneesSituation {
  situation: Situation;
  parties: ReadonlyArray<PartieAffichee>;
  voisines: ReadonlyArray<Pick<Situation, "slug" | "titre_question">>;
  dates: DatesPage;
}

/** Tout ce qu'affiche la page de cette adresse, ou `null` (réglage éteint, inconnue, fermée) : la route répond 404. */
export function donneesSituation(
  slug: string,
  etat: EtatSituations = etatReel(),
): DonneesSituation | null {
  const ouvertes = situationsOuvertes(etat);
  const situation = ouvertes.find((s) => s.slug === slug);
  if (!situation) return null;
  const parId = new Map(etat.publies.map((c) => [c.id, c]));
  return {
    situation,
    parties: partiesAffichees(situation, (id) => parId.get(id)),
    voisines: voisinesDe(situation, ouvertes),
    dates: datesSituation(situation, etat),
  };
}

/** Entrées du plan du site pour les situations ouvertes (ajoutées à celles de `planCasConcrets`). */
export function planSituations(etat: EtatSituations = etatReel()): EntreePlan[] {
  return situationsOuvertes(etat).map((s) => ({
    loc: urlSituation(s.slug),
    lastmod: datesSituation(s, etat).modification,
    image: imageSituation(s).url,
  }));
}
