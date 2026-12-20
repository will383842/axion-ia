/**
 * Choix déterministe de situations concrètes pour un prompt. Pur, sans I/O. Serveur seulement.
 * Les situations sont des exemples types, jamais des clients réels.
 */
import type { Secteur } from "../content-gen/kb/sector-pain-matrix";
import type { RealisationConcrete } from "./types";

export type Taille = "TPE" | "PME" | "ETI" | "GRANDE_ENTREPRISE";
const TOUTES_TAILLES: ReadonlyArray<Taille> = ["TPE", "PME", "ETI", "GRANDE_ENTREPRISE"];

export interface IndexFiche {
  readonly secteurs: ReadonlyArray<Secteur>;
  readonly tailles: ReadonlyArray<Taille>;
  readonly organisationsCollectives: boolean;
}

export function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const MOTS_SECTEURS: ReadonlyArray<readonly [Secteur, ReadonlyArray<string>]> = [
  ["btp_immobilier", ["batiment", "chantier", "second oeuvre", "second \u0153uvre", "travaux"]],
  ["restauration_hotellerie", ["restaurant", "hotel", "cafe"]],
  ["comptabilite_finance", ["cabinet comptable", "expert-comptable", "expert comptable"]],
  ["juridique", ["avocat", "notaire", "juridique"]],
  ["sante_medecine", ["sante", "cabinet medical", "pharmacie", "infirm"]],
  ["commerce_retail", ["commerce", "boutique", "magasin"]],
  ["industrie_logistique", ["industrie", "usine", "transport", "logistique", "negoce"]],
  ["collectivites_public", ["collectivite", "mairie", "etablissement public"]],
  ["rh_recrutement", ["recrutement"]],
  ["artisanat_services", ["artisan", "services a la personne", "agence"]],
];

const motEntier = (texte: string, mot: string) =>
  new RegExp(`(?<![a-z0-9])${mot}(?![a-z0-9])`).test(texte);

/** Secteurs, tailles et public collectif d'une fiche, d'après « Pour qui » et la section. */
export function indexer(fiche: RealisationConcrete): IndexFiche {
  const t = normaliser(`${fiche.pourQui} ${fiche.section}`);
  const secteurs = new Set<Secteur>();
  for (const [secteur, mots] of MOTS_SECTEURS) {
    if (mots.some((m) => t.includes(normaliser(m)))) secteurs.add(secteur);
  }
  if (motEntier(t, "rh")) secteurs.add("rh_recrutement");

  const tailles = new Set<Taille>();
  if (fiche.lot === "lot-9")
    (["PME", "ETI", "GRANDE_ENTREPRISE"] as const).forEach((x) => tailles.add(x));
  if (motEntier(t, "tpe") || t.includes("artisan") || t.includes("independant")) tailles.add("TPE");
  if (motEntier(t, "pme")) tailles.add("PME");
  if (motEntier(t, "eti") || t.includes("groupe")) {
    tailles.add("ETI");
    tailles.add("GRANDE_ENTREPRISE");
  }
  return {
    secteurs: [...secteurs],
    tailles: tailles.size > 0 ? [...tailles] : TOUTES_TAILLES,
    organisationsCollectives: fiche.lot === "lot-10",
  };
}

export interface CritereSituations {
  readonly secteur?: Secteur | null;
  readonly taille?: string;
  readonly organisation?: string;
  readonly sujet?: string;
  readonly graine: string;
}

const MOTS_VIDES = new Set(
  [
    "dans",
    "pour",
    "avec",
    "sans",
    "sont",
    "cette",
    "votre",
    "vous",
    "nous",
    "plus",
    "mais",
    "comment",
    "quel",
    "quelle",
    "quels",
    "quelles",
    "entre",
    "chez",
    "leur",
    "leurs",
    "tout",
    "tous",
    "toute",
    "toutes",
    "etre",
    "avoir",
    "faire",
    "fait",
    "ainsi",
    "aussi",
    "alors",
    "donc",
    "elle",
    "elles",
    "ils",
    "ces",
    "ses",
    "mes",
    "tes",
    "une",
    "des",
    "les",
    "que",
    "qui",
    "quoi",
    "dont",
    "tres",
    "bien",
    "peut",
    "peuvent",
  ].map(normaliser),
);

function fnv1a(texte: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  return h >>> 0;
}

function motsDuSujet(sujet: string | undefined): string[] {
  if (!sujet) return [];
  const mots = normaliser(sujet).split(/[^a-z0-9]+/);
  return [...new Set(mots.filter((m) => m.length >= 4 && !MOTS_VIDES.has(m)))];
}

function secteurDeOrganisation(organisation: string | undefined): Secteur | null {
  if (
    organisation === "collectivite" ||
    organisation === "mairie" ||
    organisation === "etablissement_public"
  )
    return "collectivites_public";
  if (organisation === "hopital") return "sante_medecine";
  return null;
}

const NB_MAX_PAR_LOT = 2;
const PLAFOND_MOTS = 3;

/** Choisit au plus `n` fiches (au plus 2 d'un même lot), sans aléa : même entrée, même sortie. */
export function choisirSituations(
  catalogue: ReadonlyArray<RealisationConcrete>,
  critere: CritereSituations,
  n = 3,
): RealisationConcrete[] {
  const mots = motsDuSujet(critere.sujet);
  const secteurOrg = secteurDeOrganisation(critere.organisation);
  const notes = catalogue.map((fiche) => {
    const idx = indexer(fiche);
    let score = 0;
    if (critere.secteur && idx.secteurs.includes(critere.secteur)) score += 3;
    const tailleOk =
      !!critere.taille && (idx.tailles as ReadonlyArray<string>).includes(critere.taille);
    const orgOk =
      (critere.organisation === "association" && idx.organisationsCollectives) ||
      (!!secteurOrg && idx.secteurs.includes(secteurOrg));
    if (tailleOk || orgOk) score += 2;
    if (mots.length > 0) {
      const t = normaliser(`${fiche.titre} ${fiche.vecu}`);
      score += Math.min(PLAFOND_MOTS, mots.filter((m) => t.includes(m)).length);
    }
    return { fiche, score, tri: fnv1a(`${critere.graine}${fiche.id}`) };
  });
  const ordre = (a: (typeof notes)[number], b: (typeof notes)[number]) =>
    b.score - a.score || a.tri - b.tri || (a.fiche.id < b.fiche.id ? -1 : 1);
  let retenues = notes.filter((x) => x.score > 0).sort(ordre);
  if (retenues.length === 0) {
    retenues = notes
      .filter((x) => x.fiche.lot === "lot-7")
      .sort((a, b) => a.tri - b.tri || (a.fiche.id < b.fiche.id ? -1 : 1));
  }
  const parLot = new Map<string, number>();
  const choisies: RealisationConcrete[] = [];
  for (const { fiche } of retenues) {
    if (choisies.length >= n) break;
    const deja = parLot.get(fiche.lot) ?? 0;
    if (deja >= NB_MAX_PAR_LOT) continue;
    parLot.set(fiche.lot, deja + 1);
    choisies.push(fiche);
  }
  return choisies;
}

export const MARQUEUR_SITUATIONS = "=== EXEMPLES TYPES DE SITUATIONS (catalogue Axion-IA.com) ===";

const REGLES_SITUATIONS =
  "Ce sont des exemples types, jamais des clients réels : pas de témoignage, pas de « un de nos clients », aucun nom. N'en reprenez aucun chiffre. Servez-vous d'au plus une situation, adaptée au lecteur. Le gain se dit en résultat pour l'organisation (chiffre d'affaires, marge, charges, productivité) ; une masse salariale mieux employée, jamais une suppression de postes. L'IA est le moyen, jamais le sujet.";

const CHAMP_MAX = 400;
const tronquer = (t: string) =>
  t.length <= CHAMP_MAX ? t : `${t.slice(0, CHAMP_MAX - 1).trimEnd()}…`;

/** Bloc de prompt. Jamais « Pour qui » ni la ligne de devis. `""` si aucune fiche. */
export function serialiserSituations(fiches: ReadonlyArray<RealisationConcrete>): string {
  if (fiches.length === 0) return "";
  const blocs = fiches.map((f) =>
    [
      `- ${tronquer(f.titre)}`,
      `  Avant : ${tronquer(f.vecu)}`,
      `  Ce qu'on met en place : ${tronquer(f.miseEnPlace)}`,
      `  Ce que ça change : ${tronquer(f.changement)}`,
      `  Résultat : ${tronquer(f.resultats.join(", ").toLowerCase())}`,
      `  Qui valide : ${tronquer(f.validation)}`,
    ].join("\n"),
  );
  return [MARQUEUR_SITUATIONS, REGLES_SITUATIONS, ...blocs].join("\n");
}
