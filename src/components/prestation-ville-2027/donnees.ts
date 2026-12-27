/**
 * Données locales d'une page prestation × ville : ce qui est RÉEL et SOURCÉ pour cette ville, et rien d'autre.
 * Elles viennent exclusivement de `ville.economicData` (chaque entrée porte une `source` publique vérifiable : INSEE,
 * compétitivité.gouv.fr, sites officiels). La copie longue écrite à la main (`ville.copy.services`) n'est PLUS lue :
 * elle cite des entreprises, des sites et des promesses sans source (« nous intervenons régulièrement… »).
 * Sans donnée sourcée : aucun texte local, la page garde ses textes de famille et reste en `noindex`.
 */
import type { Ville } from "@/content/villes";
import type { VilleServiceCopyLocale } from "@/content/villes/copy/types";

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

export function localReel(ville: Ville, _famille: FamillePrestation): LocalReel {
  const e = ville.economicData;
  if (!e) return { raisons: [], faq: [] };
  const faits: FaitLocal[] = [];
  const secteurs = (e.topSectorsNaf ?? []).filter(
    (x) => typeof x.etablissementsCount === "number" && urlPublique(x.source),
  );
  for (const x of secteurs.slice(0, 2)) {
    faits.push({
      texte: `${x.label} : ${(x.etablissementsCount as number).toLocaleString("fr-FR")} établissements (INSEE).`,
      source: x.source,
    });
  }
  for (const p of (e.polesCompetitivite ?? []).filter((x) => x.type === "siege").slice(0, 1)) {
    if (urlPublique(p.source))
      faits.push({
        texte: `Pôle de compétitivité ${p.nom} (${p.secteur}), dont le siège est dans la ville.`,
        source: p.source,
      });
  }
  for (const z of (e.zonesActivitesParcs ?? []).slice(0, 1)) {
    if (urlPublique(z.source))
      faits.push({
        texte: `${z.nom} : ${TYPES_ZONE[z.type] ?? TYPES_ZONE.autre}.`,
        source: z.source,
      });
  }
  for (const u of (e.grandesEcolesEtUniversites ?? []).slice(0, 1)) {
    if (urlPublique(u.source))
      faits.push({ texte: `Enseignement supérieur : ${u.nom}.`, source: u.source });
  }
  const raisons = faits
    .map((f) => ({ ...f, texte: insecable(sansTiretLong(f.texte)) }))
    .filter((f) => texteSur(f.texte) && !NOMBRE_DE_PERSONNES.test(f.texte))
    .slice(0, 4);
  const sect = raisons
    .filter((f) => f.texte.endsWith("(INSEE)."))
    .map((f) => f.texte.split("\u00a0: ")[0]);
  const faq =
    sect.length > 0 && texteSur(sect.join(" "))
      ? [
          {
            q: `Quels secteurs comptent le plus d’établissements à ${ville.nameFr}\u00a0?`,
            r: `Selon l’INSEE\u00a0: ${sect.join(" ; ")}. Nous adaptons les exemples à votre secteur.`,
          },
        ]
      : [];
  return { raisons, faq };
}

/** Vrai si la page porte un contenu local réel et sourcé (condition nécessaire pour être indexable). */
export const aContenuLocal = (l: LocalReel): boolean => l.raisons.length > 0 && l.faq.length > 0;
