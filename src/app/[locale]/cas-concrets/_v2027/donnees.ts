/**
 * Données des pages de cas concrets (refonte 2027), préparées côté SERVEUR à partir des seuls cas PUBLIÉS.
 * Le hub ne reçoit que des cartes (`CarteCas`) et des compteurs : jamais une fiche entière.
 */
import "server-only";

import {
  FACETTES_GAIN,
  FACETTES_TAILLE,
  FAMILLES_FONCTION,
  FAMILLES_SECTEUR,
} from "@/lib/cas-concrets/facettes";
import {
  adresseListe,
  filtrer,
  ordonnerSansVoisins,
  paginer,
  versCarte,
  type Filtres,
} from "@/lib/cas-concrets/liste";
import { enrichiParId } from "@/lib/cas-concrets/chargeur-enrichis";
import { prochesDuCas } from "@/lib/cas-concrets/proches";
import {
  casPublies,
  dateDernierePublication,
  datesDuCas,
  type EtatPublication,
} from "@/lib/cas-concrets/publication";
import { idsDesCas, insecables } from "@/lib/cas-concrets/situations";
import {
  etatSituations,
  situationsOuvertes,
  type EtatSituations,
} from "@/lib/cas-concrets/situations-publication";
import type { CasConcret, Gain } from "@/lib/cas-concrets/types";

import type { DonneesPageCas, LienSituation } from "./blocs";
import type { DonneesHub, GroupeFiltre } from "./Hub";
import { SITUATIONS_VISIBLES } from "./textes";

/** Toutes les situations ouvertes : d'abord quelques-unes, prises à intervalle régulier, puis les autres. */
function situationsDuHub(etat: EtatSituations): LienSituation[] {
  const ouvertes = situationsOuvertes(etat);
  const pas = Math.max(1, Math.floor(ouvertes.length / SITUATIONS_VISIBLES));
  const premieres = ouvertes.filter((_, i) => i % pas === 0).slice(0, SITUATIONS_VISIBLES);
  const autres = ouvertes.filter((s) => !premieres.includes(s));
  return [...premieres, ...autres].map((s) => ({
    slug: s.slug,
    titre: insecables(s.titre_question),
  }));
}

/** La première situation ouverte dont la page affiche ce cas. */
function situationDuCas(id: string, etat: EtatSituations): LienSituation | null {
  const s = situationsOuvertes(etat).find((x) => idsDesCas(x).includes(id));
  return s ? { slug: s.slug, titre: insecables(s.titre_question) } : null;
}

export function donneesPageCas(cas: CasConcret, etat: EtatPublication): DonneesPageCas {
  return {
    situation: situationDuCas(cas.id, etatSituations(etat)),
    cas,
    proches: prochesDuCas(cas, casPublies(etat)).map((c) => (c ? versCarte(c) : null)),
    dates: datesDuCas(cas.id, etat),
    enrichi: enrichiParId(cas.id),
  };
}

/** Noms des filtres posés, dans l'ordre de l'adresse. */
export function nomsDesFiltres(f: Filtres): string[] {
  return [
    FACETTES_GAIN.find((x) => x.cle === f.gain)?.nom,
    FAMILLES_SECTEUR.find((x) => x.cle === f.secteur)?.nom,
    FAMILLES_FONCTION.find((x) => x.cle === f.fonction)?.nom,
    FACETTES_TAILLE.find((x) => x.cle === f.taille)?.nom,
  ].filter((x): x is string => Boolean(x));
}

/** Une vue du hub (filtres, page). `null` : page hors bornes, la route répond 404. */
export function donneesHub(
  filtres: Filtres,
  page: number,
  etat: EtatPublication,
): DonneesHub | null {
  const publies = casPublies(etat);
  const vus = filtrer(publies, filtres);
  const decoupe = paginer(ordonnerSansVoisins(vus), page);
  if (!decoupe) return null;

  const groupe = <K extends GroupeFiltre["cle"]>(
    cle: K,
    liste: ReadonlyArray<{ cle: NonNullable<Filtres[K]>; nom: string }>,
  ): GroupeFiltre => ({
    cle,
    choix: liste.map((x) => {
      const actif = filtres[cle] === x.cle;
      const avec: Filtres = { ...filtres, [cle]: x.cle };
      const sans: Filtres = { ...filtres };
      delete sans[cle];
      return {
        nom: x.nom,
        actif,
        nombre: filtrer(publies, avec).length,
        href: `${adresseListe(actif ? sans : avec)}#resultats`,
      };
    }),
  });

  const parGain = Object.fromEntries(
    FACETTES_GAIN.map((g) => [g.cle, publies.filter((c) => c.gain_principal === g.cle).length]),
  ) as Record<Gain, number>;

  return {
    vue: { filtres, page, noms: nomsDesFiltres(filtres) },
    cartes: decoupe.elements.map((c) => (c ? versCarte(c) : null)),
    total: vus.length,
    pages: decoupe.pages,
    groupes: [
      groupe("gain", FACETTES_GAIN),
      groupe("secteur", FAMILLES_SECTEUR),
      groupe("fonction", FAMILLES_FONCTION),
      groupe("taille", FACETTES_TAILLE),
    ],
    parGain,
    situations: situationsDuHub(etatSituations(etat)),
    dateModification: dateDernierePublication(etat),
  };
}

/**
 * Vues construites d'avance : les pages de la liste entière et la première page de chaque facette seule.
 * Plancher du code : la construction se fait sans base.
 */
export function vuesStatiques(): string[][] {
  const publies = casPublies();
  if (publies.length === 0) return [];
  const segments = (f: Filtres, p = 1) =>
    adresseListe(f, p).replace("/cas-concrets/liste/", "").split("/");
  const vues: string[][] = [];
  const pages = paginer(ordonnerSansVoisins(publies), 1)?.pages ?? 1;
  for (let p = 2; p <= pages; p++) vues.push(segments({}, p));
  const facettes: Filtres[] = [
    ...FACETTES_GAIN.map((x) => ({ gain: x.cle })),
    ...FAMILLES_SECTEUR.map((x) => ({ secteur: x.cle })),
    ...FAMILLES_FONCTION.map((x) => ({ fonction: x.cle })),
    ...FACETTES_TAILLE.map((x) => ({ taille: x.cle })),
  ];
  for (const f of facettes) if (filtrer(publies, f).length > 0) vues.push(segments(f));
  return vues;
}
