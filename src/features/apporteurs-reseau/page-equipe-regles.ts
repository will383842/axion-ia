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
 * Accord v2 (05/12/2026, W19) : accord autonome, valable quel que soit le contrat ; ne modifie pas le texte signé.
 *
 * La clause est dans le contrat depuis la version 2.9 (`contrat-v2-9.ts`, article 22 ter) ; le texte 2.8 de
 * `contrat-v2.ts` reste inchangé et les contrats 2.8 signés l'acceptent par la case de « Ma page ».
 */

import {
  ACCORD_PAGE_V2_PARAGRAPHES,
  ACCORD_PAGE_V3_PARAGRAPHES,
  TEAM_CONSENT_VERSIONS,
  accordPublicationApporteurValide,
} from "@/lib/equipe/donnees/consentements";
import { validerPrenom } from "@/lib/equipe/regles";

/* ───────────────────────── Textes ───────────────────────── */

/** Ce que l'on dit à l'apporteur quand on lui demande sa photo, avec ses pièces. */
export const TEXTE_DEMANDE_PHOTO =
  "Merci de joindre une belle photo où vous présentez bien : elle servira à votre page d'apporteur d'affaires sur notre site.";

/** Le texte de la case, versionné (jamais modifié une fois proposé : on ajoute une version). */
export const CONSENTEMENT_PAGE_EQUIPE = TEAM_CONSENT_VERSIONS.publication.apporteurV1;

/** Accord de publication v2 : autonome, jamais lié à l'avenant. Preuve : `team-publication-apporteur-v2`. */
export const CONSENTEMENT_PAGE_EQUIPE_V2 = TEAM_CONSENT_VERSIONS.publication.apporteurV2;

export const ACCORD_PAGE_V2 = {
  version: "clause-page-equipe-v2",
  titre: "Ma page sur le site d'Axion-IA.com : accord de publication",
  paragraphes: ACCORD_PAGE_V2_PARAGRAPHES,
  caseLibelle: "J'ai lu cet accord et je l'accepte.",
  aide: "Cette case est nécessaire pour publier votre page. La date de votre accord est conservée.",
} as const;

/** Accord de publication v3 (texte validé par Will, 10/12/2026). Preuve : `team-publication-apporteur-v3`. */
export const CONSENTEMENT_PAGE_EQUIPE_V3 = TEAM_CONSENT_VERSIONS.publication.apporteurV3;

/**
 * L'écran de l'accord v3 : les paragraphes de la v2, dont « La reformulation » est remplacé par le texte validé
 * par Will. NOM STABLE : le design V10 l'importe. Les paragraphes sont ceux de `ACCORD_PAGE_V3_PARAGRAPHES`, jamais une copie.
 */
export const ACCORD_PAGE_V3 = {
  version: "clause-page-equipe-v3",
  titre: "Ma page web sur le site d'Axion-IA.com : accord de publication",
  paragraphes: ACCORD_PAGE_V3_PARAGRAPHES,
  caseLibelle: "J'ai lu cet accord et je l'accepte.",
  aide: "Cette case est nécessaire pour publier votre page web. La date de votre accord est conservée.",
} as const;

/**
 * Le bandeau montré à l'apporteur pendant que sa page est préparée puis vérifiée (fiche v3). Il ne promet JAMAIS
 * une publication immédiate : Axion-IA.com voit et valide chaque page avant sa mise en ligne. NOM STABLE (V10).
 */
export const BANDEAU_PAGE_V3 =
  "Nos agents IA améliorent votre page web ; nous la vérifions avant sa mise en ligne, et vous pouvez demander une modification ou la retirer à tout moment.";

/** Vrai seulement si l'accord de publication enregistré est la v3. */
export function aAccordPageV3(f: {
  publicationConsentVersion: string | null | undefined;
}): boolean {
  return f.publicationConsentVersion === CONSENTEMENT_PAGE_EQUIPE_V3.version;
}

/** Vrai si l'accord de publication enregistré est la v2 OU la v3 (une page d'apporteur peut alors être mise en ligne). */
export function aAccordPagePublication(f: {
  publicationConsentVersion: string | null | undefined;
}): boolean {
  return accordPublicationApporteurValide(f.publicationConsentVersion);
}

/** Vrai seulement si l'accord de publication enregistré est la v2. */
export function aAccordPageV2(f: {
  publicationConsentVersion: string | null | undefined;
}): boolean {
  return f.publicationConsentVersion === CONSENTEMENT_PAGE_EQUIPE_V2.version;
}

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

/**
 * Article 22 ter du contrat 2.10 (nouveaux contrats seulement) : la page sur le site, version 2. Les contrats 2.8
 * et 2.9 signés gardent leur texte. L'alinéa 6 cite l'avenant « Demandes reçues » pour dire qu'il est indépendant
 * de l'accord de publication : aucune condition croisée n'existe dans le code.
 */
export const ARTICLE_22_TER_V2 = {
  version: "article-22-ter-v2",
  titre: "Article 22 ter — Ma page sur le site",
  alineas: [
    "Si l'Apporteur le souhaite, la Société le présente sur son site, dans la rubrique « Collaborateurs » de la page « Équipe », par une page à son prénom seulement, sans son nom de famille. La page comporte la photo qu'il remet, sa ville s'il la choisit, sinon son département, et ses réponses aux questions de l'écran « Ma page ». La photo publiée porte un logo discret de la Société ; l'original n'est pas modifié.",
    "La Société peut reformuler ces réponses pour la clarté et le référencement, sans en changer le sens ni rien y inventer. Avant la mise en ligne, l'Apporteur voit sa page reformulée ; il peut la corriger, puis l'envoie à la Société. La Société peut ensuite y faire des corrections de forme ; elle ne publie aucun changement de sens sans un nouvel envoi de l'Apporteur.",
    "La Société peut présenter la page sur ses comptes de réseaux sociaux (LinkedIn, Instagram, Facebook) et sur le compte LinkedIn de son dirigeant, avec le prénom, la photo, la ville ou le département et un lien vers la page.",
    "L'Apporteur peut demander le retrait de sa page à tout moment, sans motif et sans délai, depuis son espace ou par écrit. La page est alors retirée du site, la photo publiée est effacée et ses présentations sont retirées des réseaux sociaux. La page est retirée à la fin du contrat, quelle qu'en soit la cause. Ce retrait n'est pas un manquement.",
    "Lorsqu'une entreprise écrit à la Société depuis la page, la Société lui répond ; elle peut transmettre à l'Apporteur la demande et les coordonnées de l'entreprise, pour information. L'Apporteur ne les utilise qu'aux fins du présent contrat et les efface à la fin de celui-ci (article 7.7). Cette transmission n'est pas une déclaration au sens de l'article 3.2 et ne lui demande rien.",
    "La page est facultative. Elle n'a aucun effet sur la rémunération de l'Apporteur, sauf ce que prévoit l'avenant « Demandes reçues par votre page » s'il l'a signé ; l'accord de publication et cet avenant sont indépendants l'un de l'autre. La page ne crée aucun lien de subordination ni de représentation, et ne fixe ni objectif, ni secteur, ni consigne (articles 2.2, 2.4 et 2.7).",
    "L'Apporteur donne son accord par la case de l'écran « Ma page », datée et conservée.",
  ],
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
  { id: "tenue", texte: "Une tenue professionnelle de votre choix." },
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
 * La clause « Ma page dans l'équipe » est dans le contrat 2.9 (nouveaux contrats). Ce drapeau l'allume : il sert à
 * l'inclure au contrat (`contrat-v2-9.ts`) et à la phrase de l'e-mail (`verification.ts`, `pageEquipeProposee`). Il
 * NE conditionne PAS la demande de page : l'accord à la clause se donne par la case obligatoire de l'écran « Ma page »
 * (preuve serveur `pageClauseAccordAt` + `pageClauseAccordVersion`), pour un contrat 2.8 comme 2.9 (format en base :
 * « 2.8 », « 2.9 », sans « v »).
 */
export const CLAUSE_PAGE_EQUIPE_EN_VIGUEUR = true;

export interface DossierPourPage {
  readonly statut: string;
  /**
   * Mode restreint de l'espace : l'accès est réduit (à ne pas confondre avec `retireDuReseau`, qui dit que
   * l'administrateur a retiré la personne du réseau).
   */
  readonly restreint: boolean;
  readonly retireDuReseau: boolean;
}

/**
 * Une page se demande depuis un dossier signé (un apporteur en préavis reste « signé » : il peut demander sa
 * page, qui sera retirée à la prise d'effet), hors mode restreint, non retiré du réseau, quelle que
 * soit la version du contrat signé : l'accord à la clause est la case obligatoire de la demande.
 */
export function peutDemanderSaPage(d: DossierPourPage): boolean {
  return d.statut === "signe" && !d.restreint && !d.retireDuReseau;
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

/** Trois exemples de bonne photo, montrés dans « Ma page ». */
export const EXEMPLES_PHOTO: readonly string[] = [
  "Un portrait en extérieur, à la lumière du jour, de face, les épaules visibles, sur un fond de verdure un peu flou.",
  "Un portrait à l'intérieur, devant un mur clair, en chemise ou en pull uni, avec un léger sourire.",
  "Un portrait pris par un proche avec un téléphone, à hauteur des yeux, près d'une fenêtre, sans contre-jour.",
];

export const PHOTO_A_EVITER =
  "Une photo de groupe recadrée, un selfie à bout de bras, des lunettes de soleil, un logo ou un texte sur l'image.";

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
