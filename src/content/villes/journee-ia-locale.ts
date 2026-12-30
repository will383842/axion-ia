// La Journée IA, ville par ville et région par région : les textes et les métadonnées
// des pages `/fr/implantations/**`, construits à UN seul endroit et testés sur toutes
// les villes (`__tests__/journee-ia-locale.spec.ts`).
//
// Règles (audit SEO/GEO du 2026-11-11) :
//   - une seule offre : La Journée IA. Les textes communs viennent de
//     `@/content/journee-ia-commun` (prix = jeton `{{PRIX}}`, garantie mot pour mot) ;
//   - aucune fausse présence locale : nous n'avons pas de bureau dans chaque ville, nous
//     venons dans les locaux de l'entreprise. Les textes le disent ;
//   - le contexte local ne vient QUE des données déjà présentes (population INSEE,
//     département, région, secteurs vérifiés ou rédigés) : rien n'est inventé ;
//   - aucun code INSEE dans un texte visible ;
//   - title ≤ 60 caractères TELS QUE SERVIS (la marque est incluse, le gabarit du layout
//     ne rajoute donc rien), description ≤ 155, uniques par ville.
//
// Ce module n'importe PAS `@/content/villes` (29 Mo de contenu éditorial) : il ne
// consomme que des champs structurels, passés par l'appelant.

import { DEPARTEMENTS } from "@/lib/commercial-application/model";
import { SIEGE } from "@/lib/equipe/siege";
import { VILLES_CORE } from "./core";
import { SURCHARGES_META } from "./surcharges-meta";
import { aPageDeReference, aVille } from "./page-de-reference";
import {
  CHEMIN_JOURNEE_IA,
  CONDITION_GARANTIE,
  GARANTIE_PHRASE,
  lienDiagnostic,
  RAPPORT_COMPLET,
  remplacerJetons,
} from "@/content/journee-ia-commun";

/**
 * Les cinq départements et régions d'outre-mer. Décision du dirigeant du 17/12/2026 (D1 a) :
 * aucun prix sur ces pages ; le tarif outre-mer ne s'écrit que dans les CGV (art. 47.5).
 */
export const REGIONS_OUTRE_MER: ReadonlySet<string> = new Set([
  "guadeloupe",
  "martinique",
  "guyane",
  "la-reunion",
  "mayotte",
]);

/** Vrai pour une région (ou une ville de cette région) d'outre-mer. */
export function estOutreMer(regionSlug: string): boolean {
  return REGIONS_OUTRE_MER.has(regionSlug);
}

/** Ce que les pages d'outre-mer disent à la place du prix. */
export const FORMULE_TARIF_OUTRE_MER = "Tarif adapté à votre territoire, sur demande.";

/** La phrase de prix d'une page : le jeton en métropole, la formule « sur demande » outre-mer. */
function phrasePrix(outreMer: boolean): string {
  return outreMer ? FORMULE_TARIF_OUTRE_MER : "{{PRIX}}.";
}

/** Longueur maximale d'un `<title>` servi. */
export const TITRE_MAX = 60;
/** Longueur maximale d'une meta description. */
export const DESCRIPTION_MAX = 155;

/** Chemin (sans locale) de la landing La Journée IA : source unique dans journee-ia-commun. */
export { CHEMIN_JOURNEE_IA };

/** Dernière mise à jour des pages implantations : affichée sur la page et dans `WebPage.dateModified`. */
export const DATE_MAJ_IMPLANTATIONS = "2026-12-27";

const MARQUE = " · Axion-IA.com";

/** Les champs d'une ville dont ce module a besoin. */
export interface VilleLocale {
  readonly slug: string;
  readonly nameFr: string;
  readonly region: string;
  readonly departement: string;
  readonly departementLabel?: string;
  readonly population: number;
}

/** Les champs d'une région dont ce module a besoin. */
export interface RegionLocale {
  readonly slug: string;
  readonly nameFr: string;
}

// ─── Lieux : prépositions et départements ───────────────────────────────────

const NOMS_DEPARTEMENTS = new Map(DEPARTEMENTS.map((d) => [d.code, d.nom] as const));

/** Code du département (« 29 », « 2A »), jamais le code INSEE de la commune. */
export function codeDepartement(v: Pick<VilleLocale, "departement" | "departementLabel">): string {
  return v.departementLabel ?? v.departement;
}

/** Nom du département (« Finistère ») ; le code s'il est inconnu. */
export function nomDepartement(v: Pick<VilleLocale, "departement" | "departementLabel">): string {
  const code = codeDepartement(v);
  return NOMS_DEPARTEMENTS.get(code) ?? code;
}

/** « Finistère (29) » — ou « 29 » seul si le nom est inconnu. */
export function libelleDepartement(
  v: Pick<VilleLocale, "departement" | "departementLabel">,
): string {
  const code = codeDepartement(v);
  const nom = NOMS_DEPARTEMENTS.get(code);
  return nom ? `${nom} (${code})` : code;
}

export { aVille };

const PREPOSITIONS_REGION: Readonly<Record<string, string>> = {
  "hauts-de-france": "dans les",
  "pays-de-la-loire": "dans les",
  "grand-est": "dans le",
  "la-reunion": "à",
  mayotte: "à",
};

/** « en Bretagne », « dans les Hauts-de-France », « dans le Grand Est », « à La Réunion ». */
export function enRegion(r: RegionLocale): string {
  return `${PREPOSITIONS_REGION[r.slug] ?? "en"} ${r.nameFr}`;
}

// ─── Titles et descriptions ─────────────────────────────────────────────────

function premierQuiTient(candidats: ReadonlyArray<string>, max: number): string {
  for (const c of candidats) if (c.length <= max) return c;
  // Dernier recours : le plus court, coupé proprement (jamais atteint sur les données).
  const court = [...candidats].sort((a, b) => a.length - b.length)[0] ?? "";
  return court.slice(0, max);
}

/** Noms portés par plusieurs communes (Valence, Saint-Gilles…), calculés sur les données. */
export const NOMS_HOMONYMES: ReadonlySet<string> = (() => {
  const vus = new Set<string>();
  const doubles = new Set<string>();
  for (const v of VILLES_CORE) {
    if (vus.has(v.nameFr)) doubles.add(v.nameFr);
    vus.add(v.nameFr);
  }
  return doubles;
})();

/**
 * Title d'une page ville, TEL QUE SERVI (marque incluse : `buildProductMetadata` le sert en
 * `absolute`, sans le gabarit « %s · Axion-IA.com » du layout).
 *
 * `homonyme` : vrai quand une autre ville porte le même nom (Valence, Saint-Gilles…) —
 * le code du département est alors ajouté pour garder des titles uniques.
 * Trois villes à fiche ont un titre écrit à la main (`surcharges-meta.ts`).
 *
 * Ville avec page de référence (`page-de-reference.ts`) : « formation IA » est l'intention de
 * la page formation × ville ; la page ville vise « Journée IA ».
 */
export function titreVille(v: VilleLocale, homonyme = NOMS_HOMONYMES.has(v.nameFr)): string {
  const texteMain = SURCHARGES_META[v.slug];
  if (texteMain) return texteMain.titre;
  const nom = homonyme ? `${v.nameFr} (${codeDepartement(v)})` : v.nameFr;
  const a = aVille(nom);
  if (aPageDeReference(v.slug)) {
    return premierQuiTient(
      [
        `Journée IA ${a} : gains chiffrés, sur place${MARQUE}`,
        `Journée IA ${a} : gains chiffrés${MARQUE}`,
        `Journée IA ${a}, sur place${MARQUE}`,
      ],
      TITRE_MAX,
    );
  }
  return premierQuiTient(
    [
      `Formation IA ${a} : gains chiffrés, sur place${MARQUE}`,
      `Formation IA ${a} : gains chiffrés${MARQUE}`,
      `Formation IA ${a}, sur place${MARQUE}`,
      `Formation IA ${a}${MARQUE}`,
      `Journée IA ${a}${MARQUE}`,
      `Journée IA ${a}`,
    ],
    TITRE_MAX,
  );
}

/** Meta description d'une page ville (≤ 155, le prix vient du jeton). */
export function descriptionVille(v: VilleLocale): string {
  const texteMain = SURCHARGES_META[v.slug];
  if (texteMain && !estOutreMer(v.region)) return remplacerJetons(texteMain.description);
  const a = aVille(v.nameFr);
  const dep = nomDepartement(v);
  const code = codeDepartement(v);
  const suite = `une journée dans vos locaux, comme partout en France. Gains chiffrés en heures et en euros. ${phrasePrix(estOutreMer(v.region))}`;
  if (aPageDeReference(v.slug)) {
    return premierQuiTient(
      [
        // Premier candidat : les noms courts restent au-dessus de 142 caractères.
        `La Journée IA en entreprise ${a} (${dep}) : ${suite}`,
        `La Journée IA ${a} (${dep}) : ${suite}`,
        `La Journée IA ${a} (${code}) : ${suite}`,
        `Journée IA ${a} (${code}) : ${suite}`,
        `La Journée IA ${a} : ${suite}`,
      ].map(remplacerJetons),
      DESCRIPTION_MAX,
    );
  }
  return premierQuiTient(
    [
      `Formation IA en entreprise ${a} (${dep}) : ${suite}`,
      `Formation IA en entreprise ${a} (${code}) : ${suite}`,
      `Formation IA ${a} (${code}) : ${suite}`,
      `Formation IA en entreprise ${a} : ${suite}`,
    ].map(remplacerJetons),
    DESCRIPTION_MAX,
  );
}

/** Faits d'une région tirés des données : communes de plus de 5 000 habitants, départements. */
export function faitsRegion(r: RegionLocale): { communes: number; departements: number } {
  const villes = VILLES_CORE.filter((v) => v.region === r.slug);
  return {
    communes: villes.length,
    departements: new Set(villes.map((v) => codeDepartement(v))).size,
  };
}

function nombreFr(n: number): string {
  return new Intl.NumberFormat("fr-FR").format(n).replace(/[\u202f\u00a0]/g, " ");
}

/** Title d'une page région, tel que servi. */
export function titreRegion(r: RegionLocale): string {
  const en = enRegion(r);
  return premierQuiTient(
    [
      `Formation IA ${en} : gains chiffrés, sur place${MARQUE}`,
      `Formation IA ${en} : gains chiffrés${MARQUE}`,
      `Formation IA ${en}, sur place${MARQUE}`,
      `Formation IA ${en}${MARQUE}`,
      `Journée IA ${en}${MARQUE}`,
      `Journée IA ${en}`,
    ],
    TITRE_MAX,
  );
}

/** Meta description d'une page région. */
export function descriptionRegion(r: RegionLocale): string {
  const en = enRegion(r);
  const { communes, departements } = faitsRegion(r);
  const rapport = `Rapport chiffré en heures et en euros. ${phrasePrix(estOutreMer(r.slug))}`;
  if (communes === 0) {
    return premierQuiTient(
      [
        `Formation IA en entreprise ${en} : une journée dans vos locaux, où que vous soyez. Gains chiffrés en heures et en euros. ${phrasePrix(estOutreMer(r.slug))}`,
        `Formation IA ${en} : une journée dans vos locaux. Gains chiffrés en heures et en euros. ${phrasePrix(estOutreMer(r.slug))}`,
        `Journée IA ${en}, dans vos locaux. Rapport chiffré. ${phrasePrix(estOutreMer(r.slug))}`,
      ].map(remplacerJetons),
      DESCRIPTION_MAX,
    );
  }
  const n = nombreFr(communes);
  return premierQuiTient(
    [
      `${r.nameFr} : ${n} communes de plus de 5 000 habitants, ${departements} départements, une même journée dans vos locaux. ${rapport}`,
      `${r.nameFr} : ${n} communes de plus de 5 000 habitants, une même journée dans vos locaux. ${rapport}`,
    ].map(remplacerJetons),
    DESCRIPTION_MAX,
  );
}

/** Title du hub `/fr/implantations`, tel que servi. */
export const TITRE_HUB = `La Journée IA partout en France, sur place${MARQUE}`;

/** Meta description du hub. */
export function descriptionHub(): string {
  return remplacerJetons(
    `La Journée IA se tient dans vos locaux, partout en France : audit, vos équipes formées l’après-midi, rapport chiffré. {{PRIX}}.`,
  );
}

// ─── Textes visibles ────────────────────────────────────────────────────────

/** Le h1 d'une page ville : il suit l'intention du titre (`titreVille`). */
export function h1Ville(v: Pick<VilleLocale, "nameFr"> & { readonly slug?: string }): string {
  const texteMain = v.slug ? SURCHARGES_META[v.slug] : undefined;
  if (texteMain) return texteMain.h1;
  if (v.slug && aPageDeReference(v.slug)) {
    return `La Journée IA ${aVille(v.nameFr)} : vos gains chiffrés, dans vos locaux`;
  }
  return `Formation IA en entreprise ${aVille(v.nameFr)} : une journée dans vos locaux`;
}

/** Le h1 d'une page région. */
export function h1Region(r: RegionLocale): string {
  return `Formation IA en entreprise ${enRegion(r)} : une journée dans vos locaux`;
}

/** Premier paragraphe visible d'une page ville (sous le H1). */
export function paragrapheHeroVille(
  v: Pick<VilleLocale, "nameFr"> & { readonly slug?: string },
): string {
  const texteMain = v.slug ? SURCHARGES_META[v.slug] : undefined;
  if (texteMain) return texteMain.paragrapheHero;
  return `La Journée IA se tient dans vos locaux ${aVille(v.nameFr)}, avec vos équipes, comme partout en France. Le matin, nous regardons comment votre entreprise travaille vraiment et repérons vos plus gros gains ; l’après-midi, nous formons vos équipes sur leurs propres dossiers. Vous recevez ensuite un rapport chiffré, en heures et en euros.`;
}

/** Premier paragraphe visible d'une page région (aucune ville n'y est nommée). */
export function paragrapheHeroRegion(r: RegionLocale): string {
  const { communes, departements } = faitsRegion(r);
  const fin = `Le matin, nous repérons vos plus gros gains ; l’après-midi, nous formons vos équipes sur leurs propres dossiers. Vous recevez ensuite un rapport chiffré, en heures et en euros.`;
  if (communes === 0) {
    // Texte validé (F-V2b §1.3 : E n° 1) : la même suite que le gabarit ville.
    return `La Journée IA se tient dans vos locaux ${enRegion(r)}, avec vos équipes, comme partout en France. Le matin, nous regardons comment votre entreprise travaille vraiment et repérons vos plus gros gains ; l’après-midi, nous formons vos équipes sur leurs propres dossiers. Vous recevez ensuite un rapport chiffré, en heures et en euros.`;
  }
  const en = enRegion(r);
  const En = en.charAt(0).toUpperCase() + en.slice(1);
  return `${En}, ${nombreFr(communes)} communes ont plus de 5 000 habitants, sur ${departements} départements : la Journée IA se tient dans vos locaux. ${fin}`;
}

/**
 * Libellés de secteurs nettoyés : sans la parenthèse technique (« (sections G+H+I) »,
 * exemples entre parenthèses) et sans doublon. Trois au plus.
 */
export function secteursLisibles(bruts: ReadonlyArray<string>): ReadonlyArray<string> {
  const vus = new Set<string>();
  const out: string[] = [];
  for (const b of bruts) {
    const propre = b
      .replace(/\s*\([^)]*\)\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!propre) continue;
    const cle = propre.toLowerCase();
    if (vus.has(cle)) continue;
    vus.add(cle);
    // Un sigle garde ses majuscules (« TPE artisanat », « PME », « R&D »).
    const sigle = /^\p{Lu}[\p{Lu}&]/u.test(propre);
    out.push(sigle ? propre : propre.charAt(0).toLowerCase() + propre.slice(1));
    if (out.length === 3) break;
  }
  return out;
}

function enumerer(items: ReadonlyArray<string>): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

function fmtHabitants(n: number): string {
  return new Intl.NumberFormat("fr-FR").format(n).replace(/ /g, " ");
}

/** Vrai pour la commune du siège social : elle seule ne dit pas « nous n'avons pas de bureau ». */
function estVilleDuSiege(v: Pick<VilleLocale, "nameFr" | "departement" | "departementLabel">) {
  return v.nameFr === SIEGE.ville && codeDepartement(v) === SIEGE.departement;
}

/**
 * Les paragraphes du « En bref » d'une ville. Le 1er et le 3e reprennent les textes
 * communs (déroulé, rapport, prix, garantie mot pour mot) ; le 2e porte le contexte local.
 */
export function enBrefVille(
  v: VilleLocale,
  r: RegionLocale,
  secteurs: ReadonlyArray<string>,
  /** Vrai quand une source officielle établit le classement des secteurs de la commune. */
  secteursSources = false,
): ReadonlyArray<string> {
  const a = aVille(v.nameFr);
  // « Brest compte 142 346 habitants (Finistère (29), Bretagne). » — données INSEE.
  const local: string[] = [
    `${v.nameFr} compte ${fmtHabitants(v.population)} habitants (département ${libelleDepartement(v)}, ${r.nameFr}).`,
  ];
  if (secteurs.length > 0) {
    // Sans source, les libellés ne servent que d'exemples : rien n'est affirmé sur la commune.
    local.push(
      secteursSources
        ? `Les secteurs les plus présents y sont ${enumerer(secteurs)} : l’audit du matin part de vos tâches réelles, quel que soit votre métier.`
        : `L’audit du matin part de vos tâches réelles, quel que soit votre métier, par exemple ${enumerer(secteurs)}.`,
    );
  }
  local.push(
    estVilleDuSiege(v)
      ? `Notre siège est ${a} : nos équipes viennent dans votre entreprise, à la date fixée avec vous.`
      : `Nous n’avons pas de bureau ${a} : nous venons dans votre entreprise, à la date fixée avec vous.`,
  );
  return [
    `La Journée IA est une journée d’audit et de formation à l’IA que nous menons dans les locaux de votre entreprise ${a}, comme partout en France. Le matin, l’audit cartographie votre entreprise et repère vos plus gros gains, classés par priorité ; le rapport les chiffre en heures et en euros. L’après-midi, vos équipes sont formées sur leurs propres tâches, avec une attestation par participant.`,
    local.join(" "),
    remplacerJetons(
      estOutreMer(v.region)
        ? `${RAPPORT_COMPLET} ${FORMULE_TARIF_OUTRE_MER} ${GARANTIE_PHRASE} ${CONDITION_GARANTIE}`
        : `${RAPPORT_COMPLET} Prix : {{PRIX}}. ${GARANTIE_PHRASE} ${CONDITION_GARANTIE}`,
    ),
  ];
}

/** La FAQ courte d'une ville : chaque réponse redit ce que la page affiche déjà. */
export function faqVille(
  v: VilleLocale,
  /** Vrai quand la page porte une fiche locale : la réponse dit alors les durées. */
  avecDurees = false,
): ReadonlyArray<{ q: string; a: string }> {
  const a = aVille(v.nameFr);
  const presence = estVilleDuSiege(v)
    ? `Notre siège est ${a}, et`
    : "Nous n’avons pas de bureau sur place :";
  return [
    {
      q: `La Journée IA peut-elle se tenir dans nos locaux ${a} ?`,
      a: `Oui. Nous venons dans votre entreprise ${a}, comme partout en France. ${presence} la journée se déroule dans vos locaux, avec vos équipes et vos dossiers, à la date fixée avec vous pendant l’échange gratuit et sans engagement.`,
    },
    {
      q: `Combien coûte la Journée IA ${a} ?`,
      a: remplacerJetons(
        estOutreMer(v.region)
          ? `${FORMULE_TARIF_OUTRE_MER} ${GARANTIE_PHRASE} ${CONDITION_GARANTIE}`
          : `La Journée IA coûte {{PRIX}}. ${GARANTIE_PHRASE} ${CONDITION_GARANTIE}`,
      ),
    },
    {
      q: "Comment se déroule la journée ?",
      a: `Le matin, l’audit${avecDurees ? " (2 à 4 h selon la structuration de l’entreprise)" : ""} cartographie votre entreprise et repère vos plus gros gains, classés par priorité ; le rapport les chiffre en heures et en euros. L’après-midi, vos équipes sont formées sur leurs propres tâches${avecDurees ? " (4 h, jusqu’à 15 personnes)" : ""}, avec une attestation par participant.`,
    },
    {
      q: "Quand recevons-nous le rapport ?",
      a: RAPPORT_COMPLET,
    },
  ];
}

/** Paragraphe « La Journée IA en {Région} ». */
export function paragrapheRegion(
  r: RegionLocale,
  faits: { communes: number; departements: number; principales: ReadonlyArray<string> },
): string {
  const en = enRegion(r);
  const dont = faits.principales.length > 0 ? `, dont ${enumerer(faits.principales)}` : "";
  const couverture =
    faits.communes > 0
      ? ` Elle se tient dans toutes les communes de la région : ${fmtHabitants(faits.communes)} communes de plus de 5 000 habitants, sur ${faits.departements} département${faits.departements > 1 ? "s" : ""}${dont}.`
      : "";
  return `Nous menons la Journée IA ${en} comme partout en France : dans les locaux de votre entreprise, avec vos équipes et vos dossiers.${couverture} Nous n’avons pas de bureau dans chaque ville : nous venons sur place, à la date fixée avec vous.`;
}

/** FAQ régionale. */
export function faqRegion(
  r: RegionLocale,
): ReadonlyArray<{ id: string; question: string; answer: string }> {
  const en = enRegion(r);
  return [
    {
      id: "journee-ia-region-lieu",
      question: `La Journée IA est-elle possible ${en} ?`,
      answer: `Oui. Nous menons la Journée IA ${en} comme partout en France, dans les locaux de votre entreprise. La date est fixée avec vous pendant l’échange gratuit et sans engagement.`,
    },
    {
      id: "journee-ia-region-prix",
      question: `Combien coûte la Journée IA ${en} ?`,
      answer: remplacerJetons(
        estOutreMer(r.slug)
          ? `${FORMULE_TARIF_OUTRE_MER} ${GARANTIE_PHRASE} ${CONDITION_GARANTIE}`
          : `La Journée IA coûte {{PRIX}}. ${GARANTIE_PHRASE} ${CONDITION_GARANTIE}`,
      ),
    },
    {
      id: "journee-ia-region-rapport",
      question: "Que recevons-nous après la journée ?",
      answer: RAPPORT_COMPLET,
    },
  ];
}

// ─── Liens ──────────────────────────────────────────────────────────────────

/** Ancres variées vers `/fr/journee-ia` (choisies par ville, de façon stable). */
const ANCRES_JOURNEE_IA = [
  "le déroulé complet de la Journée IA",
  "tout savoir sur la Journée IA",
  "le programme détaillé de la journée",
  "la Journée IA en détail",
  "comment se passe la Journée IA",
] as const;

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Deux ancres différentes pour une page (stables d'un rendu à l'autre). */
export function ancresJourneeIa(slug: string): readonly [string, string] {
  const i = hash(slug) % ANCRES_JOURNEE_IA.length;
  const j = (i + 2) % ANCRES_JOURNEE_IA.length;
  return [ANCRES_JOURNEE_IA[i]!, ANCRES_JOURNEE_IA[j]!];
}

/**
 * Lien de prise de rendez-vous (diagnostic gratuit), avec l'emplacement `depuis=`.
 * Source unique : `lienDiagnostic` de journee-ia-commun (paramètre encodé).
 */
export const lienRendezVous = lienDiagnostic;

/** Emplacement `depuis=` d'un CTA de page ville (≤ 60 car., [a-z0-9-]). */
export function depuisVille(slug: string, emplacement: "haut" | "bas" | "faq"): string {
  return `ville-${slug}-${emplacement}`.slice(0, 60).replace(/-+$/, "");
}

/** Emplacement `depuis=` d'un CTA de page région. */
export function depuisRegion(slug: string, emplacement: "haut" | "bas"): string {
  return `region-${slug}-${emplacement}`;
}

/**
 * Identifiants Wikidata (slug de ville → `Q…`). Une entrée n'est admise qu'après
 * vérification sur Wikidata : code INSEE (P374) égal à celui de la ville et nature
 * « commune française ». Aucun identifiant n'est déduit de mémoire ; une ville absente
 * n'émet pas de `sameAs` (omission, jamais invention).
 * R23 : les 53 villes du plan du site, vérifiées le 23/12/2026 par requête SPARQL (code INSEE,
 * nature et nom français identiques, une seule entité par ville).
 */
export const WIKIDATA_VILLES: Readonly<Record<string, string>> = {
  "aix-en-provence": "Q47465",
  amiens: "Q41604",
  angers: "Q38380",
  annecy: "Q50189",
  argenteuil: "Q181946",
  "asnieres-sur-seine": "Q191415",
  aubervilliers: "Q205632",
  "aulnay-sous-bois": "Q192773",
  avignon: "Q6397",
  besancon: "Q37776",
  bordeaux: "Q1479",
  "boulogne-billancourt": "Q172455",
  brest: "Q12193",
  caen: "Q41185",
  cannes: "Q39984",
  "clermont-ferrand": "Q42168",
  colombes: "Q174002",
  courbevoie: "Q189715",
  dijon: "Q7003",
  dunkerque: "Q45797",
  grenoble: "Q1289",
  "le-havre": "Q42810",
  "le-mans": "Q1476",
  lille: "Q648",
  limoges: "Q45656",
  lyon: "Q456",
  marseille: "Q23482",
  metz: "Q22690",
  montelimar: "Q234270",
  montpellier: "Q6441",
  montreuil: "Q193370",
  mulhouse: "Q79815",
  nancy: "Q40898",
  nantes: "Q12191",
  nice: "Q33959",
  nimes: "Q42807",
  orleans: "Q6548",
  paris: "Q90",
  perpignan: "Q6730",
  poitiers: "Q6616",
  reims: "Q41876",
  rennes: "Q647",
  "romans-sur-isere": "Q239078",
  rouen: "Q30974",
  "saint-chamond": "Q235739",
  "saint-denis": "Q131575588",
  "saint-etienne": "Q42716",
  strasbourg: "Q6602",
  toulon: "Q44160",
  toulouse: "Q7880",
  tourcoing: "Q182481",
  tours: "Q288",
  villeurbanne: "Q582",
};

/**
 * URL d'entité Wikidata de la commune (`https://www.wikidata.org/entity/Q…`), ou `null`
 * si l'identifiant n'est pas vérifié. Émise DANS le nœud `City` (jamais sur l'entreprise).
 */
export function wikidataVilleUrl(slug: string): string | null {
  const q = Object.hasOwn(WIKIDATA_VILLES, slug) ? WIKIDATA_VILLES[slug] : undefined;
  return q && /^Q[1-9]\d*$/.test(q) ? `https://www.wikidata.org/entity/${q}` : null;
}
