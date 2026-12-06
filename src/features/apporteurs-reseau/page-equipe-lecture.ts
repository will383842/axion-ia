import "server-only";

/**
 * Lot 39, PR 4 — ce que l'ÉCRAN « Ma page sur le site » lit : l'éligibilité du dossier et l'état de la fiche.
 * Lecture seule. Aucun nom de famille, aucun chemin de fichier, aucune adresse n'en sort.
 */
import { prisma } from "@/lib/prisma";

import { lireBrouillon, type BrouillonLu } from "./page-equipe-brouillon";
import { refusActif } from "./page-equipe-refus";
import { reponsesV2DepuisV1 } from "./page-equipe-v1-vers-v2";
import { aAccordPageV2, peutDemanderSaPage } from "./page-equipe-regles";

import type { DossierVue } from "./donnees";
import { retraitDe } from "./retrait";

export type EtatPageEquipe = "aucune" | "en_relecture" | "en_ligne" | "photo_a_refaire" | "retiree";

export interface VuePageEquipe {
  readonly eligible: boolean;
  readonly etat: EtatPageEquipe;
  /** Adresse de la page publiée (`/equipe/<slug>`), sinon `null`. */
  readonly slug: string | null;
  readonly aUnePhoto: boolean;
  readonly motifPhoto: string | null;
  readonly prenom: string | null;
}

const VIDE: VuePageEquipe = {
  eligible: false,
  etat: "aucune",
  slug: null,
  aUnePhoto: false,
  motifPhoto: null,
  prenom: null,
};

/** Éligibilité seule (accueil) : mêmes règles que le serveur de la demande. */
export async function pageEquipeDemandable(dossier: DossierVue): Promise<boolean> {
  if (dossier.restreint === true || dossier.statut !== "signe") return false;
  const retire = await retraitDe(dossier.id);
  return peutDemanderSaPage({
    statut: dossier.statut,
    restreint: false,
    retireDuReseau: retire !== null,
  });
}

export async function lireVuePageEquipe(dossier: DossierVue): Promise<VuePageEquipe> {
  if (!(await pageEquipeDemandable(dossier))) return VIDE;
  const f = await prisma.teamMember.findUnique({
    where: { apporteurReseauId: dossier.id },
    select: {
      status: true,
      slug: true,
      firstName: true,
      photoStoragePath: true,
      photoRefusMotif: true,
      withdrawnAt: true,
    },
  });
  if (!f) return { ...VIDE, eligible: true };
  const base = {
    eligible: true,
    slug: f.status === "publie" ? f.slug : null,
    aUnePhoto: !!f.photoStoragePath,
    motifPhoto: f.photoRefusMotif,
    prenom: f.firstName,
  };
  if (f.status === "retire" || f.withdrawnAt) return { ...base, etat: "retiree" };
  if (f.photoRefusMotif) return { ...base, etat: "photo_a_refaire" };
  // Fiche à valider sans photo ni motif : l'apporteur doit en envoyer une, jamais attendre une relecture.
  if (f.status !== "publie" && !f.photoStoragePath) return { ...base, etat: "photo_a_refaire" };
  return { ...base, etat: f.status === "publie" ? "en_ligne" : "en_relecture" };
}

/** Les états de l'écran « Ma page » v2 : ceux de la v1, plus le brouillon et l'aperçu chez la personne. */
export type EtatPageEquipeV2 =
  EtatPageEquipe | "brouillon" | "en_apercu" | "refusee" | "accord_a_renouveler";

export interface VuePageEquipeV2 extends Omit<VuePageEquipe, "etat"> {
  readonly etat: EtatPageEquipeV2;
  readonly brouillon: BrouillonLu | null;
  /** Date du refus actif (« Je ne souhaite pas de page »), sinon `null`. */
  readonly refusDepuis?: Date | null;
  /**
   * État `accord_a_renouveler`, sans brouillon : les réponses v1 de la fiche, remises en forme v2, pour pré-remplir
   * le formulaire. Jamais lu comme brouillon (aucune phrase de reprise).
   */
  readonly preRemplissage?: BrouillonLu | null;
}

/** `lireVuePageEquipe` + le brouillon + les états `brouillon` (pas de fiche, brouillon présent) et `en_apercu`. */
export async function lireVuePageEquipeV2(dossier: DossierVue): Promise<VuePageEquipeV2> {
  const vue = await lireVuePageEquipe(dossier);
  if (!vue.eligible) return { ...vue, brouillon: null };
  const brouillon = await lireBrouillon(dossier.id).catch(() => null);
  // Refus actif et aucune fiche non retirée : l'écran dédié. Le brouillon est gardé (lu, jamais effacé).
  if (vue.etat === "aucune" || vue.etat === "retiree") {
    const refus = await refusActif(dossier.id).catch(() => null);
    if (refus) return { ...vue, etat: "refusee", brouillon, refusDepuis: refus.depuis };
  }
  if (vue.etat === "aucune") {
    return { ...vue, etat: brouillon ? "brouillon" : "aucune", brouillon };
  }
  if (vue.etat === "en_relecture") {
    const f = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: dossier.id },
      select: { id: true, status: true, publicationConsentVersion: true, afficherVille: true },
    });
    // Page qui attend encore avec l'accord v1 : « Ma page » la fait préparer comme les autres.
    if (
      f &&
      (f.status === "a_valider" || f.status === "en_apercu" || f.status === "brouillon") &&
      !aAccordPageV2(f)
    ) {
      return {
        ...vue,
        etat: "accord_a_renouveler",
        brouillon,
        preRemplissage: brouillon ? null : await preRemplirDepuisV1(f, vue.aUnePhoto),
      };
    }
    if (f?.status === "en_apercu") return { ...vue, etat: "en_apercu", brouillon };
  }
  return { ...vue, brouillon };
}

/** Réponses de la dernière soumission v1 de la fiche, au format v2. Aucune ligne n'est modifiée ni supprimée. */
async function preRemplirDepuisV1(
  f: { id: string; afficherVille: boolean },
  aUnePhoto: boolean,
): Promise<BrouillonLu | null> {
  const derniere = await prisma.teamQuestionnaireSubmission
    .findFirst({
      where: { memberId: f.id, questionnaireVersion: "v1" },
      orderBy: { submittedAt: "desc" },
      select: { answers: true },
    })
    .catch(() => null);
  if (!derniere) return null;
  return {
    reponses: reponsesV2DepuisV1(derniere.answers),
    afficherVille: f.afficherVille,
    aUnePhoto,
    photoAvertissement: null,
    majAt: new Date(),
  };
}
