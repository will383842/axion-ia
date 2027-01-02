/**
 * Consignes de l'unique relance du collecteur de faits : pages à ouvrir, pages à ne plus demander, motifs
 * d'écart. Module pur : il décrit au modèle ce que le CODE a constaté, il n'admet ni n'écarte aucun fait.
 *
 * La relance est une NOUVELLE conversation : `web_fetch` n'ouvre que des adresses déjà apparues dans la
 * conversation (sinon `url_not_in_prior_context`). Les adresses à ouvrir sont donc écrites telles quelles
 * dans le message ; les listes d'adresses à ouvrir ne reprennent que celles que l'outil de recherche a
 * RENVOYÉES. Cela ne filtre pas tout le message : un énoncé refusé, ou une lecture refusée par l'outil,
 * peut recopier une adresse écrite par le modèle.
 */

import { estAdressePdf, estHoteBloque } from "./adresses-pdf";
import { encadrerDonnees, extraitBorne, type LectureRatee } from "./commun";
import { choisirExemples, couper, type EcartFait } from "./resume-collecte";
import { cleUrl } from "./sortie-structuree";

export const MAX_ADRESSES_CITEES = 8;
export const MAX_ADRESSES_TROUVEES = 6;
export const MAX_ADRESSES_INACCESSIBLES = 8;
/** Au-delà, `web_fetch` refuse l'adresse (`url_too_long`). */
export const LONGUEUR_ADRESSE_MAX = 250;
const ENONCE_MAX = 160;

/** Échecs passagers ou propres à la passe : la page reste ouvrable à la relance. */
const ECHECS_NON_DEFINITIFS: ReadonlySet<string> = new Set([
  "url_not_in_prior_context",
  "max_uses_exceeded",
  "too_many_requests",
  "unavailable",
]);

/** Page rendue par les outils ; `texte` absent = trouvée par la recherche, jamais ouverte. */
export interface PageConnue {
  readonly url: string;
  readonly texte: string | undefined;
}

export interface EtatPremierePasse {
  readonly pages: ReadonlyArray<PageConnue>;
  readonly ecartes: ReadonlyArray<EcartFait>;
  readonly ratees: ReadonlyArray<LectureRatee>;
  readonly hotesRetenus: ReadonlySet<string>;
  readonly hotesExiges: number;
  /** Site qui compte comme une source distincte (même règle que le contrôle du dossier). */
  readonly hoteDe: (url: string) => string;
}

/** Adresse copiable sans risque : une ligne, longueur admise par l'outil, aucun secret apparent. */
const estCopiable = (url: string): boolean =>
  url.length <= LONGUEUR_ADRESSE_MAX && !/\s/.test(url) && extraitBorne(url) === url;

const liste = (urls: ReadonlyArray<string>): string => urls.map((u) => `- ${u}`).join("\n");

export function consignesRelance(e: EtatPremierePasse): string[] {
  const parCle = new Map(e.pages.map((p) => [cleUrl(p.url), p]));
  const inaccessibles = new Map<string, string>();
  for (const { url, code } of e.ratees) {
    if (url === undefined || ECHECS_NON_DEFINITIFS.has(code) || !estCopiable(url)) continue;
    // Une page ouverte par une autre lecture reste une page lue.
    if (parCle.get(cleUrl(url))?.texte === undefined) inaccessibles.set(cleUrl(url), url);
  }
  const ouvrable = (p: PageConnue): boolean =>
    p.texte === undefined &&
    estCopiable(p.url) &&
    !inaccessibles.has(cleUrl(p.url)) &&
    // Jamais de PDF ni d'hôte bloqué parmi les pages à ouvrir.
    !estAdressePdf(p.url) &&
    !estHoteBloque(p.url);

  // Un hôte neuf d'abord, une page par hôte, puis le reste : c'est le nombre d'hôtes qui manque.
  const hotesVus = new Set(e.hotesRetenus);
  const parHoteNeuf = (pages: ReadonlyArray<PageConnue>, max: number): string[] => {
    const premieres = pages.filter((p) => {
      const hote = e.hoteDe(p.url);
      return !hotesVus.has(hote) && hotesVus.add(hote);
    });
    const suite = pages.filter((p) => !premieres.includes(p));
    return [...premieres, ...suite].slice(0, max).map((p) => p.url);
  };

  const cles = new Set(
    e.ecartes.flatMap((x) =>
      x.raison === "page_non_ouverte" && x.url !== undefined ? [cleUrl(x.url)] : [],
    ),
  );
  const citees = parHoteNeuf(
    [...cles].flatMap((c) => parCle.get(c) ?? []).filter(ouvrable),
    MAX_ADRESSES_CITEES,
  );
  const trouvees = parHoteNeuf(
    e.pages.filter((p) => ouvrable(p) && !cles.has(cleUrl(p.url))),
    MAX_ADRESSES_TROUVEES,
  );
  const autres = choisirExemples(e.ecartes.filter((x) => x.raison !== "page_non_ouverte"));

  const blocs: string[] = [];
  if (citees.length > 0) {
    blocs.push(
      encadrerDonnees("pages-citees-mais-non-ouvertes", liste(citees)),
      "Tu as cité ces pages sans les ouvrir : leurs faits ont été refusés. Ouvre-les EN PRIORITÉ avec web_fetch, l'adresse copiée telle quelle, puis redonne les faits que la page porte vraiment.",
    );
  }
  if (trouvees.length > 0) {
    blocs.push(
      encadrerDonnees("pages-trouvees-non-ouvertes", liste(trouvees)),
      "Ces pages ont été trouvées par la recherche et jamais ouvertes : ouvre celles qui répondent aux questions.",
    );
  }
  if (inaccessibles.size > 0) {
    blocs.push(
      encadrerDonnees(
        "pages-inaccessibles",
        liste([...inaccessibles.values()].slice(0, MAX_ADRESSES_INACCESSIBLES)),
      ),
      "Ces pages ne s'ouvrent pas : ne les redemande pas et ne les cite pas. Prends une page d'un autre site.",
    );
  }
  if (autres.length > 0) {
    blocs.push(
      encadrerDonnees(
        "autres-faits-refuses",
        autres.map((x) => `- ${x.raison} : « ${couper(x.enonce, ENONCE_MAX)} »`).join("\n"),
      ),
      "Ces faits ont été refusés pour le motif indiqué : corrige-les d'après la page ouverte, ou abandonne-les.",
    );
  }
  const manquants = Math.max(1, e.hotesExiges - e.hotesRetenus.size);
  blocs.push(
    `Avant de répondre, tu DOIS ouvrir avec web_fetch au moins ${manquants} page(s), une par hôte manquant, sur des hôtes différents de ceux des faits déjà retenus. Une recherche seule ne suffit pas : sans page ouverte, le fait sera refusé.`,
  );
  return blocs;
}

/** Règles de droit sorties du dossier : ce qu'il faut chercher, et où. Vide : rien à demander. */
export function consigneConfirmation(
  regles: ReadonlyArray<EcartFait>,
  aujourdHui: string,
): string[] {
  if (regles.length === 0) return [];
  return [
    encadrerDonnees(
      "regles-a-confirmer",
      choisirExemples(regles)
        .map((x) => `- ${couper(x.enonce, ENONCE_MAX)}`)
        .join("\n"),
    ),
    `Ces règles de droit n'ont pas de source officielle valable aujourd'hui. Pour chacune, ouvre la page officielle (service-public.fr, impots.gouv.fr, bofip.impots.gouv.fr, legifrance.gouv.fr, urssaf.fr, cnil.fr, cre.fr, energie-mediateur.fr) et réponds : cette règle a-t-elle changé au ${aujourdHui} ? Donne la règle en vigueur, avec enVigueur et portee ; sinon, pas de fait.`,
  ];
}
