/**
 * Lot 39, PR 1 — la page de l'apporteur dans l'équipe du site : TEXTES et RÈGLES PURES.
 *
 * Aucun écran, aucune base, aucune migration : ce module ne fait que dire, en un seul endroit, ce que les PR
 * suivantes (serveur, espace, retrait, console) liront. Il n'importe que des modules purs.
 *
 * Décisions de Will (2026-12-02), qui remplacent le rapport de conception :
 *  - la case d'accord est OBLIGATOIRE, et la page dans l'équipe est une CLAUSE DU CONTRAT que la case confirme ;
 *    la page est retirée à la fin du contrat ;
 *  - seul le PRÉNOM apparaît sur le site, jamais le nom de famille ;
 *  - la photo est demandée AVEC les pièces, quand l'apporteur remplit son dossier.
 * Et, sur les points 2 à 11 du rapport, ses recommandations : pas de LinkedIn, département par défaut,
 * photo effacée à la fin, retrait à la prise d'effet (pas pendant le préavis), RIB inchangé.
 *
 * ⚠️ LA CLAUSE N'EST PAS DANS `contrat-v2.ts`. Ce fichier est le texte SIGNÉ (empreinte, version 2.8) : y ajouter
 * un article donne une nouvelle version 2.9, donc un avenant à faire accepter. Ce n'est pas fait ici ; la
 * question est posée dans la description de la PR. Tant que l'avenant n'existe pas, `CLAUSE_PAGE_EQUIPE` n'est
 * lue par aucun contrat.
 */

import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees/consentements";
import { validerPrenom } from "@/lib/equipe/regles";

/* ───────────────────────── Textes ───────────────────────── */

/** Ce que l'on dit à l'apporteur quand on lui demande sa photo, avec ses pièces. */
export const TEXTE_DEMANDE_PHOTO =
  "Merci de joindre une belle photo où vous présentez bien : elle servira à votre page d'apporteur d'affaires sur notre site.";

/** Le texte de la case, versionné (jamais modifié une fois proposé : on ajoute une version). */
export const CONSENTEMENT_PAGE_EQUIPE = TEAM_CONSENT_VERSIONS.publication.apporteurV1;

/**
 * La clause du contrat que la case confirme. Texte de travail, À VALIDER par Will puis à porter dans un avenant
 * (voir l'en-tête) ; le numéro d'article reste à fixer.
 */
export const CLAUSE_PAGE_EQUIPE = {
  version: "clause-page-equipe-v1",
  titre: "Ma page dans l'équipe",
  texte:
    "L'Apporteur est présenté dans l'équipe du site de la Société, rubrique « Apporteurs d'affaires », sur une page à son prénom seulement : son nom de famille n'y figure jamais. Cette page comporte la photo que l'Apporteur remet avec les pièces de son dossier et les réponses qu'il a données ; il peut la relire avant sa mise en ligne. Elle est établie pour la durée du contrat : elle est retirée du site et la photo est effacée à la fin du contrat, quelle qu'en soit la cause. L'Apporteur peut en demander le retrait à tout moment, sans délai ; ce retrait n'est pas un manquement et n'a aucun effet sur sa rémunération. Cette page ne crée aucun lien de subordination ni de représentation entre l'Apporteur et la Société. L'Apporteur confirme cette clause en cochant la case prévue à cet effet.",
} as const;

/* ───────────────────────── Photo : ce qui « présente bien » ───────────────────────── */

export interface CriterePhoto {
  readonly id: string;
  readonly texte: string;
}

/** Liste fermée, affichée à l'apporteur et à l'administrateur : la décision est la même quel que soit l'admin. */
export const CRITERES_PHOTO: readonly CriterePhoto[] = [
  { id: "visage_seul", texte: "Vous êtes seul(e) sur la photo, le visage bien visible." },
  { id: "de_face", texte: "Vous êtes de face, ou presque." },
  { id: "nette", texte: "La photo est nette et bien éclairée." },
  { id: "fond_neutre", texte: "Le fond est simple et sans distraction." },
  { id: "tenue", texte: "Votre tenue est celle que vous porteriez pour rencontrer un client." },
  {
    id: "sans_lunettes_de_soleil",
    texte: "Pas de lunettes de soleil ni de casquette qui cache le regard.",
  },
  { id: "sans_logo_ni_texte", texte: "Ni logo ni texte sur la photo." },
  { id: "recente", texte: "La photo est récente : on doit vous reconnaître." },
] as const;

/* ───────────────────────── Décisions figées ───────────────────────── */

/** Pas de lien LinkedIn : il montre le nom de famille, ce qui contredit « prénom seul ». */
export const LINKEDIN_PROPOSE_AUX_APPORTEURS = false;

/** Pas de page « avatar » : sans photo validée, la page n'est pas publiée. */
export const PHOTO_OBLIGATOIRE_POUR_PUBLIER = true;

/** Après la fin du contrat : la fiche cachée est effacée au bout de ce délai (la photo, tout de suite). */
export const DELAI_EFFACEMENT_FICHE_JOURS = 30;

/* ───────────────────────── Règles pures ───────────────────────── */

/** La case est obligatoire : seul le booléen `true` vaut accord (jamais « on », « true », 1…). */
export function accordPageEquipeRecevable(valeur: unknown): boolean {
  return valeur === true;
}

/**
 * La clause « Ma page dans l'équipe » n'existe dans AUCUN contrat signé (version 2.8). Elle passera à `true`
 * seulement avec l'avenant 2.9 signé ; d'ici là, personne ne peut demander sa page.
 */
export const CLAUSE_PAGE_EQUIPE_EN_VIGUEUR = false;

/** Première version du contrat qui porte la clause (l'avenant). */
export const VERSION_CONTRAT_AVEC_CLAUSE = "2.9";

/**
 * Lit une version de contrat : « 2.8 » (le format RÉELLEMENT écrit en base : `signatureApporteur.version` reçoit
 * `CONTRAT_VERSION`, `ApporteurAvenant.versionCible` « 2.9 »), mais aussi « v2.8 » / « V2.8 » et « 3 » (= 3.0), par
 * prudence : un format inattendu ne doit pas fermer la clause en silence pour la mauvaise raison. Refusé : vide,
 * « 2.x », « 2.8-beta », « 2..8 ».
 */
export function versionNumerique(v: string): [number, number] | null {
  const m = /^[vV]?(\d{1,4})(?:\.(\d{1,4}))?(?:\.\d{1,4})*$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2] ?? 0)] : null;
}

/**
 * La version de contrat qui compte pour la clause : la plus récente entre celle de la signature et celle d'un
 * avenant ENREGISTRÉ (un apporteur signé en 2.8 qui a accepté l'avenant 2.9 est « en 2.9 »). `""` si aucune n'est
 * lisible (signature d'avant le 07/10 : pas de version, donc pas de clause).
 */
export function versionContratEffective(
  versionSignature: string | null | undefined,
  versionAvenantEnregistre: string | null | undefined,
): string {
  const lues = [versionSignature, versionAvenantEnregistre]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .map((v) => ({ v, n: versionNumerique(v) }))
    .filter((x): x is { v: string; n: [number, number] } => x.n !== null);
  if (lues.length === 0) return "";
  lues.sort((a, b) => b.n[0] - a.n[0] || b.n[1] - a.n[1]);
  return lues[0]!.v;
}

/** La clause est en vigueur pour ce contrat : drapeau levé ET contrat de version 2.9 ou plus récente. */
export function clauseEnVigueurPourContrat(
  versionContrat: string,
  enVigueur: boolean = CLAUSE_PAGE_EQUIPE_EN_VIGUEUR,
): boolean {
  if (!enVigueur) return false;
  const v = versionNumerique(versionContrat);
  const mini = versionNumerique(VERSION_CONTRAT_AVEC_CLAUSE);
  if (!v || !mini) return false;
  return v[0] > mini[0] || (v[0] === mini[0] && v[1] >= mini[1]);
}

export interface DossierPourPage {
  readonly statut: string;
  /** Version du contrat signé par l'apporteur (ex. « 2.8 »). */
  readonly versionContrat: string;
  /**
   * Mode restreint de l'espace : l'accès est réduit (à ne pas confondre avec `retireDuReseau`, qui dit que
   * l'administrateur a retiré la personne du réseau).
   */
  readonly restreint: boolean;
  readonly retireDuReseau: boolean;
}

/**
 * Une page se demande depuis un dossier signé (un apporteur en préavis reste « signé » : il peut demander sa
 * page, qui sera retirée à la prise d'effet), hors mode restreint, non retiré du réseau, ET seulement si la
 * clause est en vigueur pour la version de son contrat.
 */
export function peutDemanderSaPage(
  d: DossierPourPage,
  clauseEnVigueur: boolean = CLAUSE_PAGE_EQUIPE_EN_VIGUEUR,
): boolean {
  return (
    clauseEnVigueurPourContrat(d.versionContrat, clauseEnVigueur) &&
    d.statut === "signe" &&
    !d.restreint &&
    !d.retireDuReseau
  );
}

export type ResultatPrenom =
  | { readonly ok: true; readonly prenom: string }
  | { readonly ok: false; readonly motif: NonNullable<ReturnType<typeof validerPrenom>> };

/** Le prénom affiché : refusé s'il est vide ou s'il contient le nom de famille connu du dossier. */
export function prenomPourLaPage(prenom: string, nomComplet: string): ResultatPrenom {
  const motif = validerPrenom(prenom, nomComplet);
  return motif ? { ok: false, motif } : { ok: true, prenom: prenom.trim().replace(/\s+/g, " ") };
}

export interface LocalisationEntree {
  readonly departement: string;
  readonly ville?: string | null;
  readonly choisitLaVille: boolean;
}

/** Le département par défaut ; la ville seulement si l'apporteur l'a choisie (prénom + petite ville = reconnaissable). */
export function localisationAffichee(l: LocalisationEntree): string {
  const ville = (l.ville ?? "").trim();
  return l.choisitLaVille && ville ? ville : l.departement;
}

export type EntreeRetrait =
  | { readonly cause: "resiliation"; readonly dateEffet?: Date | null; readonly maintenant: Date }
  | { readonly cause: "retrait_reseau"; readonly maintenant: Date }
  /** La personne demande elle-même le retrait : immédiat, photo effacée tout de suite. */
  | { readonly cause: "personne"; readonly maintenant: Date };

export interface DecisionRetrait {
  readonly retirer: boolean;
  readonly effacerPhoto: boolean;
  /** Date à partir de laquelle la fiche cachée est effacée. */
  readonly effacerFicheApres: Date | null;
}

const NON: DecisionRetrait = { retirer: false, effacerPhoto: false, effacerFicheApres: null };

// À revoir au branchement de la PR 5 : 30 × 24 h UTC, pas 30 jours calendaires à l'heure de Paris (changement
// d'heure : décalage possible d'une heure).
const plusJours = (d: Date, n: number): Date => new Date(d.getTime() + n * 86_400_000);

/**
 * Quand retirer la page : le jour de la PRISE D'EFFET d'une résiliation (pas pendant le préavis : l'apporteur
 * travaille encore), TOUT DE SUITE pour un retrait du réseau ou à la demande de la personne. Dans les deux cas, la photo est effacée aussitôt et
 * la fiche cachée au bout de 30 jours.
 */
export function momentRetraitPage(e: EntreeRetrait): DecisionRetrait {
  const base = e.cause === "resiliation" ? (e.dateEffet ?? null) : e.maintenant;
  if (!base || e.maintenant.getTime() < base.getTime()) return NON;
  return {
    retirer: true,
    effacerPhoto: true,
    effacerFicheApres: plusJours(base, DELAI_EFFACEMENT_FICHE_JOURS),
  };
}

/* ───────────────────────── Photo : décision de la console (lot 39, PR 6) ───────────────────────── */

/** Motif « autre » : la photo ne convient pas pour une raison qu'aucun critère ne dit. */
export const MOTIF_PHOTO_AUTRE = "autre";

/**
 * Motifs fermés d'un refus de photo : les critères de `CRITERES_PHOTO` (un critère non rempli = un motif), plus
 * « autre ». Valeur écrite dans `team_members.photo_refus_motif` (40 caractères au plus).
 */
export const MOTIFS_REFUS_PHOTO: readonly string[] = [
  ...CRITERES_PHOTO.map((c) => c.id),
  MOTIF_PHOTO_AUTRE,
];

export function estMotifRefusPhoto(valeur: unknown): valeur is string {
  return typeof valeur === "string" && MOTIFS_REFUS_PHOTO.includes(valeur);
}

/** Le motif tel que l'apporteur le lit : la phrase du critère, ou un texte générique pour « autre ». */
export function texteMotifRefusPhoto(motif: string): string {
  const critere = CRITERES_PHOTO.find((c) => c.id === motif);
  return critere ? critere.texte : "La photo ne convient pas pour la page.";
}

export interface FichePourPublication {
  /** Lien vers le dossier apporteur ; null pour un collaborateur ordinaire. */
  readonly apporteurReseauId: string | null | undefined;
  readonly photoValideeAt: Date | null | undefined;
}

/** Une fiche liée à un apporteur ne se publie qu'avec une photo validée par un administrateur. */
export function photoBloquePublication(f: FichePourPublication): boolean {
  return Boolean(f.apporteurReseauId) && !f.photoValideeAt;
}

export const MESSAGE_PHOTO_A_VALIDER =
  "Impossible de publier : la photo de cet apporteur n'est pas validée. Validez-la (« Photo validée ») ou demandez-en une autre.";
