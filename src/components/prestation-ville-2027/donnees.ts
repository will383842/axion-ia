/**
 * Données locales d'une page prestation × ville : ce qui est RÉEL et SOURCÉ pour cette ville, et rien d'autre.
 * Les nombres d'établissements viennent du tableau officiel de l'INSEE (`insee-etablissements.ts`), le reste de
 * `ville.economicData` (chaque entrée porte une `source` publique vérifiable : compétitivité.gouv.fr, sites officiels). La copie longue écrite à la main (`ville.copy.services`) n'est PLUS lue :
 * elle cite des entreprises, des sites et des promesses sans source (« nous intervenons régulièrement… »).
 * Sans donnée sourcée : aucun texte local, la page garde ses textes de famille.
 */
import type { Ville } from "@/content/villes";
import type { VilleServiceCopyLocale } from "@/content/villes/copy/types";
import {
  ANNEE_INSEE,
  etablissementsInsee,
  type SecteurInsee,
} from "@/content/villes/insee-etablissements";
import { aVille } from "@/content/villes/journee-ia-locale";

import type { FamillePrestation } from "./contenu";
import { texteSur } from "./contenu";

/**
 * Existence de la page pour ce couple (la copie longue décide quelles pages existent). Son TEXTE n'est jamais affiché :
 * il porte des affirmations sans source.
 */
export function copieDeLaFamille(
  ville: Ville,
  famille: FamillePrestation,
): VilleServiceCopyLocale | undefined {
  const s = ville.copy?.services;
  if (!s) return undefined;
  const bloc =
    famille === "un-a-un" ? s.unAUn : famille === "sites-web-augmentes" ? s.sitesWeb : s[famille];
  return bloc?.fr;
}

export interface FaitLocal {
  texte: string;
  /** URL publique de la source (celle du dépôt, jamais inventée). */
  source: string;
}

export interface LocalReel {
  /** Faits locaux sourcés, au plus 4, tous conformes au registre. */
  raisons: ReadonlyArray<FaitLocal>;
  /** Question propre à la ville, dont la réponse est tirée des mêmes faits sourcés. */
  faq: ReadonlyArray<{ q: string; r: string }>;
}

const TYPES_ZONE: Readonly<Record<string, string>> = {
  zac: "zone d’aménagement",
  parc_tech: "parc technologique",
  technopole: "technopôle",
  district_eco: "quartier d’affaires",
  autre: "zone d’activité",
};

const urlPublique = (s: string): boolean => /^https:\/\//.test(s);

/** Ponctuation du registre : les libellés du dépôt portent des tirets longs, la page n'en affiche aucun. */
const sansTiretLong = (s: string): string => s.replace(/\s+[—–]\s+/g, ", ").replace(/[—–]/g, "-");

/** Espace insécable devant « : », « ? » et « ! », y compris dans les libellés du dépôt : jamais un signe seul à la ligne. */
export const insecable = (s: string): string => s.replace(/ ([:?!])/g, "\u00a0$1");

/** Un fait qui cite un nombre de personnes (étudiants, salariés…) n'est jamais affiché. */
const NOMBRE_DE_PERSONNES =
  /\d[\s\u00a0\u202f]*(?:étudiants|élèves|salariés|personnes|employés|collaborateurs|chercheurs|emplois)/i;

/**
 * Secteurs montrés par prestation : aucun secteur n'est commun à deux prestations, les cinq pages d'une même ville
 * ne répètent donc aucun chiffre. `dans` reprend TOUT le périmètre du secteur, pour que la question et la réponse
 * parlent de la même chose. « Administration, enseignement, santé » n'est pas montré : le tableau exclut le secteur
 * public, le nombre serait mal compris.
 */
const SECTEURS_DE_LA_FAMILLE: Readonly<
  Record<FamillePrestation, { secteurs: ReadonlyArray<SecteurInsee>; dans: string }>
> = {
  audit: {
    secteurs: ["Commerce, transports, hébergement et restauration"],
    dans: "le commerce, les transports, l’hébergement et la restauration",
  },
  interventions: {
    secteurs: ["Services spécialisés, techniques et administratifs"],
    dans: "les services spécialisés, techniques et administratifs",
  },
  implementation: {
    secteurs: ["Industrie", "Construction"],
    dans: "l’industrie et la construction",
  },
  "un-a-un": {
    secteurs: ["Finance et assurance", "Immobilier"],
    dans: "la finance, l’assurance et l’immobilier",
  },
  "sites-web-augmentes": {
    secteurs: ["Information et communication"],
    dans: "l’information et la communication",
  },
};

/** Seule la liste des domaines est montrée : le commentaire entre parenthèses ou après un tiret long est retiré. */
const domaines = (s: string): string =>
  s.replace(/\s*(?:\(|[—–]).*$/s, "").replace(/\s*\/\s*/g, ", ");
const nombre = (n: number): string => n.toLocaleString("fr-FR");

export function localReel(ville: Ville, famille: FamillePrestation): LocalReel {
  const e = ville.economicData;
  const insee = etablissementsInsee(ville.slug);
  const faits: FaitLocal[] = [];
  const { secteurs, dans } = SECTEURS_DE_LA_FAMILLE[famille];
  if (insee) {
    for (const x of secteurs) {
      faits.push({
        texte: `${x} : ${nombre(insee.de(x))} établissements marchands actifs en ${ANNEE_INSEE} (INSEE).`,
        source: insee.source,
      });
    }
  }
  for (const p of (e?.polesCompetitivite ?? []).filter((x) => x.type === "siege").slice(0, 1)) {
    if (urlPublique(p.source))
      faits.push({
        texte: `Pôle de compétitivité\u00a0: ${p.nom.replace(/\s*\(.*$/s, "")} (${domaines(p.secteur)}), dont le siège est dans la ville.`,
        source: p.source,
      });
  }
  for (const z of (e?.zonesActivitesParcs ?? []).slice(0, 1)) {
    if (urlPublique(z.source))
      faits.push({
        texte: `${z.nom} : ${TYPES_ZONE[z.type] ?? TYPES_ZONE.autre}.`,
        source: z.source,
      });
  }
  for (const u of (e?.grandesEcolesEtUniversites ?? []).slice(0, 1)) {
    if (urlPublique(u.source))
      faits.push({ texte: `Enseignement supérieur : ${u.nom}.`, source: u.source });
  }
  const raisons = faits
    .map((f) => ({ ...f, texte: insecable(sansTiretLong(f.texte)) }))
    .filter((f) => texteSur(f.texte) && !NOMBRE_DE_PERSONNES.test(f.texte))
    .slice(0, 4);
  const faq = insee
    ? [
        {
          q: `Combien d’établissements marchands compte-t-on ${aVille(ville.nameFr)} dans ${dans} ?`,
          r: `Selon l’INSEE, en ${ANNEE_INSEE} : ${secteurs.map((x) => `${nombre(insee.de(x))} (${x.charAt(0).toLowerCase()}${x.slice(1)})`).join(" et ")}. La commune compte ${nombre(insee.total)} établissements marchands non agricoles actifs en tout.`,
        },
      ].map((x) => ({ q: insecable(x.q), r: insecable(x.r) }))
    : [];
  return { raisons, faq };
}

/** Vrai si la page porte un contenu local réel et sourcé (l'indexation, elle, suit la seule porte de qualité). */
export const aContenuLocal = (l: LocalReel): boolean => l.raisons.length > 0 && l.faq.length > 0;
