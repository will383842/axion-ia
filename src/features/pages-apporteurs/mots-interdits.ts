/** Mots et tournures interdits (plan 13, B.8 et F). La liste des cas concrets est reprise, pas recopiée. */
import { TOURNURES_INTERDITES } from "@/lib/cas-concrets/mots-interdits";

import type { EntreeRegistre } from "./types";

/** La seule tournure où « témoignage » est permis : l'étiquette des situations types. */
export const ETIQUETTE_SITUATION = "exemple type, ce n'est pas un témoignage";

const PRENOMS =
  "Marie|Jean|Pierre|Sophie|Julie|Thomas|Nicolas|Camille|Léa|Lucas|Claire|Paul|Laurent|Isabelle|Nathalie|Christophe|Sandrine|Julien|Céline|Philippe|Émilie|Antoine|Sarah|Karim|Manon|Hugo|Chloé|Michel|Patrick|Valérie";

const SUPPLEMENT: ReadonlyArray<{ nom: string; motif: RegExp }> = [
  { nom: "garantie", motif: /\bgaranti/i },
  {
    nom: "revenu par mois ou par an",
    motif: /(?<!\bune fois )\bpar (mois|an)\b|revenus? (mensuels?|annuels?)/i,
  },
  {
    nom: "vente promise",
    motif: /facile à vendre|se vend(ent)? tou[st]e?s? seules?|se vend tout seul|vente assurée/i,
  },
  { nom: "sans limite", motif: /sans limites?|illimité/i },
  { nom: "jusqu'à un montant", motif: /jusqu['’]à\s+(\d|\{\{)/i },
  {
    nom: "argent facile",
    motif: /argent facile|travail à domicile|gagner de l['’]argent avec l['’]IA/i,
  },
  {
    // « vers », « versant », « verso », « version » et « inverse » restent permis.
    nom: "verser",
    motif:
      /(?<!\p{L})vers(e|es|er|é|ée|és|ées|ement|ements|ent|ons|ez|era|eras|erai|erons|erez|eront|erait|eraient)(?!\p{L})/iu,
  },
  // ©, ® et ™ sont des signes typographiques, pas des émojis.
  { nom: "émoji", motif: /(?![©®™])\p{Extended_Pictographic}/u },
  { nom: "TPE", motif: /(?<!\p{L})TPE(?!\p{L})/iu },
  { nom: "parrainage", motif: /parrain/i },
  { nom: "montant de prime", motif: /(prime|challenge)s?[^.?]{0,60}?(\{\{|\d[\d\s]*€|€)/i },
  // Contre-vendeur (Will, 27/12/2026) : ces règles restent dans le contrat, « à lire avant de signer ».
  {
    nom: "commission réduite ou annulée",
    motif:
      /(commissions?|forfait|prime)(?!\p{L})[^.?]{0,60}?(?<!\p{L})(rédui|annul|repri[st]|perdu|diminu|refus|proratis|baiss)|(?<!\p{L})(rédui|annul|diminu|baiss)[^.?]{0,30}(commission|forfait)/iu,
  },
  { nom: "avoir du client", motif: /(?<!\p{L})(un|d['’]|l['’])\s?avoir (total|partiel)/iu },
  {
    nom: "phrase contre-vendeuse",
    motif:
      /aucun (revenu|gain)|rien n['’]est dû|aucune rémunération|pas de (salaire )?fixe|ni fixe|aucun fixe|aucune prime|aucune commission|pas de commission/iu,
  },
  { nom: "classement", motif: /classement/i },
  { nom: "témoignage", motif: /témoignage/i },
  { nom: "cas client", motif: /cas clients?/i },
  { nom: "aucun gain garanti", motif: /aucun gain garanti/i },
  { nom: "point d'exclamation", motif: /!/ },
  { nom: "date de création", motif: /(créée?|fondée?) (en|depuis) \d{4}|depuis (19|20)\d{2}/i },
  {
    nom: "nombre de personnes",
    motif: /\d[\d\s]*(personnes|collaborateurs|apporteurs|clients)(?!\p{L})/iu,
  },
  { nom: "durée de rendez-vous", motif: /\d+\s*(minutes?|min)(?!\p{L})/iu },
  { nom: "délai de rapport", motif: /rapport[^.]{0,30}sous \d|sous \d+ jours/i },
  { nom: "appel téléphonique", motif: /appel téléphonique|par téléphone/i },
  { nom: "vidéo", motif: /vidéo/i },
  { nom: "mise en relation", motif: /mise en relation/i },
  { nom: "je travaille avec Axion-IA.com", motif: /je travaille avec axion/i },
  { nom: "texte de maquette", motif: /emplacement|à créer|affiché seulement si/i },
  { nom: "prénom", motif: new RegExp(`(?<!\\p{L}|-)(${PRENOMS})(?!\\p{L}|-)`, "u") },
];

/** Liste fermée : un simple mot à majuscule (« Bref, Grenoble, Nous… ») ne compte pas comme une ville. */
const AUTRES_VILLES = [
  "Paris|Boulogne-Billancourt|Saint-Denis|Versailles|Lyon|Saint-Étienne|Clermont-Ferrand|Annecy",
  "Marseille|Nice|Toulon|Avignon|Toulouse|Montpellier|Nîmes|Perpignan",
  "Bordeaux|Limoges|Poitiers|La Rochelle|Lille|Amiens|Dunkerque|Valenciennes",
  "Strasbourg|Reims|Metz|Nancy|Nantes|Angers|Le Mans|Cholet|Rennes|Brest|Quimper|Vannes",
  "Rouen|Caen|Le Havre|Cherbourg|Dijon|Besançon|Belfort|Chalon-sur-Saône",
  "Tours|Orléans|Blois|Chartres|Ajaccio|Bastia|Porto-Vecchio|Corte",
].join("|");

/** « Grenoble » entre deux autres villes d'une liste : « Lyon, Grenoble, Annecy ». */
const VILLE_DANS_UNE_LISTE = new RegExp(
  `(?<=(?<![\\p{L}-])(?:${AUTRES_VILLES}), )Grenoble(?=(?:, | et )(?:${AUTRES_VILLES})(?![\\p{L}-]))`,
  "gu",
);

/**
 * Noms des tournures interdites d'un texte (un paragraphe à la fois, jetons compris ou remplacés).
 * `entree` donne le contexte : « agent commercial » n'est permis que sur la page n° 13.
 */
export function tournuresInterditesApporteurs(texte: string, entree?: EntreeRegistre): string[] {
  const t = texte
    .split(ETIQUETTE_SITUATION)
    .join(" ")
    .replace(/[\u00a0\u202f]/g, " ");
  const noms = new Set<string>();
  // « Grenoble » est permis comme une ville parmi d'autres, dans une liste de villes (Will, 28/12/2026 : on y
  // intervient, sans insister). Seul ou mis en avant, le mot reste refusé.
  const sansListe = t.replace(VILLE_DANS_UNE_LISTE, "");
  // « sans patron » est le sujet même de la page 108 (demande de Will, 29/12/2026) : seule cette suite de mots, et
  // sur cette page seulement. « Patron » pour désigner un dirigeant client reste refusé partout.
  const sansSujet = entree?.numero === "108" ? t.replace(/\bsans patron\b/gi, "") : t;
  for (const { nom, motif } of [...TOURNURES_INTERDITES, ...SUPPLEMENT]) {
    const lu = nom === "Grenoble" ? sansListe : nom === "patron" ? sansSujet : t;
    if (motif.test(lu)) noms.add(nom);
  }
  if (entree?.numero !== "13" && /agents? commercia/i.test(t)) noms.add("agent commercial");
  return [...noms];
}
