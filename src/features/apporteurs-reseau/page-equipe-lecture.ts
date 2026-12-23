import "server-only";

/**
 * Lot 39, PR 4 — ce que l'ÉCRAN « Ma page sur le site » lit : l'éligibilité du dossier et l'état de la fiche.
 * Lecture seule. Aucun nom de famille, aucun chemin de fichier, aucune adresse n'en sort.
 */
import { prisma } from "@/lib/prisma";
import { accordDe } from "@/lib/equipe/depuis-membre";
import { lireEtatAmelioration } from "@/server/equipe/textes/demander";

import { lireBrouillon, type BrouillonLu } from "./page-equipe-brouillon";
import { refusActif } from "./page-equipe-refus";
import { reponsesV2DepuisV1 } from "./page-equipe-v1-vers-v2";
import { estMotifPrecision, texteMotifPrecision } from "./page-equipe-precisions";
import {
  aAccordPageV2,
  estMotifRefusPhoto,
  peutDemanderSaPage,
  texteMotifRefusPhoto,
} from "./page-equipe-regles";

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

/** [F2b] Accord de la mention : « f » si la personne se présente comme collaboratrice, sinon « m ». */
export async function lireAccordPage(dossier: DossierVue): Promise<"m" | "f"> {
  try {
    const f = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: dossier.id },
      select: { categoryAnswers: true },
    });
    return f && accordDe({ categoryAnswers: f.categoryAnswers }) === "f" ? "f" : "m";
  } catch {
    return "m";
  }
}

/** Les états de l'écran « Ma page » v2 : ceux de la v1, plus le brouillon et l'aperçu chez la personne. */
export type EtatPageEquipeV2 =
  | EtatPageEquipe
  | "brouillon"
  | "preparation"
  | "apercu_repli"
  | "apercu_pret"
  | "refusee"
  /** Fiche refusée depuis la console (« Refuser cette fiche ») : la personne lit le mot et peut renvoyer sa page. */
  | "non_retenue"
  | "accord_a_renouveler";

/** Au-delà de 180 s d'amélioration « en cours », l'aperçu montre les mots d'origine (repli). */
export const DELAI_PREPARATION_MS = 180_000;

export interface PrecisionsDemandees {
  readonly motifs: readonly string[];
  readonly note: string | null;
  readonly photo: string | null;
}

export interface VuePageEquipeV2 extends Omit<VuePageEquipe, "etat"> {
  readonly etat: EtatPageEquipeV2;
  readonly brouillon: BrouillonLu | null;
  /** Date du refus actif (« Je ne souhaite pas de page »), sinon `null`. */
  readonly refusDepuis?: Date | null;
  /**
   * Précisions demandées par Axion-IA.com (B6b), tant que la personne n'a pas renvoyé sa page : phrases des motifs,
   * mot de Williams et phrase de la photo, déjà rédigés. `null` ou absent : rien à afficher.
   */
  readonly precisions?: PrecisionsDemandees | null;
  /** État `non_retenue` : le mot de l'administrateur (note de refus), sinon `null` ou absent. */
  readonly nonRetenue?: { readonly note: string } | null;
  /** Lot 6 : la page préparée par les agents n'est pas en ligne 48 h après la demande (état « un dernier regard »). */
  readonly dernierRegard?: boolean;
  /**
   * État `accord_a_renouveler`, sans brouillon : les réponses v1 de la fiche, remises en forme v2, pour pré-remplir
   * le formulaire. Jamais lu comme brouillon (aucune phrase de reprise).
   */
  readonly preRemplissage?: BrouillonLu | null;
  /** Les agents IA préparent la page (fiche `en_preparation`) : texte « Nos agents IA préparent votre page web… ». */
  readonly agentsPreparent?: boolean;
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
      // Refusée depuis la console : le mot reste montré, la demande de nouvel accord aussi.
      const note = f.status === "brouillon" ? await lireNoteRefus(f.id) : null;
      return {
        ...vue,
        etat: "accord_a_renouveler",
        brouillon,
        ...(note !== null ? { nonRetenue: { note } } : {}),
        preRemplissage: brouillon ? null : await preRemplirDepuisV1(f, vue.aUnePhoto),
      };
    }
    // Refus depuis la console : la fiche est revenue en brouillon avec une note, sans nouvelle demande depuis.
    if (f?.status === "brouillon") {
      const note = await lireNoteRefus(f.id);
      if (note !== null) {
        return {
          ...vue,
          etat: "non_retenue",
          brouillon,
          nonRetenue: { note },
          preRemplissage: brouillon
            ? null
            : await lirePreRemplissageModifier(dossier, vue.aUnePhoto),
        };
      }
    }
    if (f?.status === "en_preparation") {
      return { ...vue, etat: "preparation", brouillon, agentsPreparent: true };
    }
    if (f?.status === "en_apercu") {
      return {
        ...vue,
        etat: await etatApercu(f.id),
        brouillon,
        precisions: await lirePrecisions(f.id),
      };
    }
    // Lot 6 : préparée par les agents mais pas en ligne après 48 h → « un dernier regard » (aucun e-mail en plus).
    if (f && (f.status === "a_valider" || f.status === "en_preparation")) {
      const { demandeUnDernierRegard } = await import("@/server/equipe/chef/dernier-regard");
      if (await demandeUnDernierRegard(f.id).catch(() => false)) {
        return { ...vue, brouillon, dernierRegard: true };
      }
    }
  }
  // Photo à refaire demandée avec des précisions : la fiche est en aperçu, l'écran montre le formulaire.
  if (vue.etat === "photo_a_refaire") {
    const f = await prisma.teamMember
      .findUnique({
        where: { apporteurReseauId: dossier.id },
        select: { id: true, status: true },
      })
      .catch(() => null);
    if (f?.status === "en_apercu") {
      return { ...vue, brouillon, precisions: await lirePrecisions(f.id) };
    }
  }
  return { ...vue, brouillon };
}

/**
 * Note du dernier refus de la fiche, tant qu'aucune remise en brouillon n'est venue après (« Enregistrer en
 * brouillon » de la console). Une nouvelle demande de la personne repasse la fiche en `a_valider`, donc hors
 * de ce cas. `null` : pas de refus à montrer. Jamais d'erreur.
 */
async function lireNoteRefus(memberId: string): Promise<string | null> {
  try {
    const dernier = await prisma.teamMemberEvent.findFirst({
      where: { memberId, action: { in: ["refus", "mise_en_brouillon"] } },
      orderBy: { createdAt: "desc" },
      select: { action: true, details: true },
    });
    if (!dernier || dernier.action !== "refus") return null;
    const d = (dernier.details ?? {}) as { note?: unknown; envoyeALaPersonne?: unknown };
    // Les refus antérieurs portaient une note INTERNE : jamais montrée à l'apporteur.
    if (d.envoyeALaPersonne !== true) return null;
    return typeof d.note === "string" && d.note.trim() !== "" ? d.note.trim() : null;
  } catch {
    return null;
  }
}

/** Dernières précisions demandées, tant que la personne n'a pas accepté l'aperçu depuis. Jamais d'erreur. */
async function lirePrecisions(memberId: string): Promise<PrecisionsDemandees | null> {
  try {
    const dernier = await prisma.teamMemberEvent.findFirst({
      where: { memberId, action: "precisions_demandees" },
      orderBy: { createdAt: "desc" },
      select: { details: true, createdAt: true },
    });
    if (!dernier) return null;
    const accepte = await prisma.teamMemberEvent.findFirst({
      where: { memberId, action: "apercu_accepte", createdAt: { gt: dernier.createdAt } },
      select: { id: true },
    });
    if (accepte) return null;
    const d = (dernier.details ?? {}) as { motifs?: unknown; note?: unknown; photo?: unknown };
    const motifs = (Array.isArray(d.motifs) ? d.motifs : [])
      .filter(estMotifPrecision)
      .map(texteMotifPrecision);
    if (motifs.length === 0) return null;
    return {
      motifs,
      note: typeof d.note === "string" && d.note.trim() !== "" ? d.note.trim() : null,
      photo: estMotifRefusPhoto(d.photo) ? texteMotifRefusPhoto(d.photo) : null,
    };
  } catch {
    return null;
  }
}

/**
 * Fiche `en_apercu` : `preparation` (amélioration en attente ou en cours depuis moins de 180 s), `apercu_repli`
 * (échec, repli, amélioration éteinte, ou en cours depuis 180 s ou plus : textes d'origine), `apercu_pret` (faite ou aucune).
 */
async function etatApercu(
  memberId: string,
): Promise<"preparation" | "apercu_repli" | "apercu_pret"> {
  const a = await lireEtatAmelioration(memberId).catch(() => null);
  if (!a) return "apercu_pret";
  if (a.etat === "repli" || a.etat === "eteinte") return "apercu_repli";
  if (a.etat === "en_attente" || a.etat === "en_cours") {
    const depuis = a.demandeLe ? Date.now() - a.demandeLe.getTime() : 0;
    return depuis >= DELAI_PREPARATION_MS ? "apercu_repli" : "preparation";
  }
  return "apercu_pret";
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

/**
 * « Modifier mes réponses » depuis l'aperçu : les réponses de la dernière soumission v2, à plat (identifiant de
 * question → texte), pour pré-remplir le formulaire. Lecture seule ; jamais lu comme brouillon.
 */
export async function lirePreRemplissageModifier(
  dossier: DossierVue,
  aUnePhoto: boolean,
): Promise<BrouillonLu | null> {
  const f = await prisma.teamMember
    .findUnique({
      where: { apporteurReseauId: dossier.id },
      select: { id: true, afficherVille: true },
    })
    .catch(() => null);
  if (!f) return null;
  const derniere = await prisma.teamQuestionnaireSubmission
    .findFirst({
      where: { memberId: f.id, questionnaireVersion: "v2" },
      orderBy: { submittedAt: "desc" },
      select: { answers: true },
    })
    .catch(() => null);
  if (!derniere) return null;
  const racine = derniere.answers as Record<string, unknown> | null;
  const objet = (v: unknown): Record<string, unknown> =>
    v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const reponses: Record<string, string> = {};
  for (const bloc of [objet(racine?.["commun"]), objet(racine?.["categorie"])]) {
    for (const [cle, v] of Object.entries(bloc)) {
      if (typeof v === "string" && v.trim() !== "") reponses[cle] = v.trim();
      else if (Array.isArray(v) && cle === "langues") {
        const l = v.filter((x): x is string => typeof x === "string" && x.trim() !== "");
        if (l.length > 0) reponses[cle] = l.join(", ");
      }
    }
  }
  return {
    reponses,
    afficherVille: f.afficherVille,
    aUnePhoto,
    photoAvertissement: null,
    majAt: new Date(),
  };
}
