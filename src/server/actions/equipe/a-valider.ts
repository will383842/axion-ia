"use server";

/**
 * Écran « À valider » de la console : les trois décisions sur une fiche arrivée par le questionnaire.
 *
 * Règles communes :
 *  - rôle administrateur revérifié dans CHAQUE action, AVANT toute lecture de la base ;
 *  - identifiant au format UUID, et seule une fiche au statut « a_valider » passe par ici
 *    (une fiche publiée ou en brouillon ne peut pas être décidée depuis cet écran) ;
 *  - aucun consentement ne se donne ici : ceux du formulaire sont remplacés par ceux de la base ;
 *  - rien n'est écrit si une condition connue d'avance manque (pas d'enregistrement à moitié) ;
 *  - l'examen automatique conseille et ne bloque pas ; seules les protections de la personne refusent ;
 *  - chaque décision = au moins une ligne de `TeamMemberEvent`.
 */

import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { envoyerEmailPageRefusee } from "@/features/apporteurs-reseau/envois";
import { NOTE_PREUVE_MIN, champsFicheSchema, idSchema } from "@/lib/equipe/console/schemas";
import { photoBloquePublication } from "@/features/apporteurs-reseau/page-equipe-regles";
import { exigerAdministrateur, type AdministrateurEquipe } from "@/server/equipe-garde";
import { MESSAGE_PHOTO_A_REFAIRE, refusMiseEnLigne } from "@/server/equipe/publier";

import {
  modifierCollaborateur,
  publierCollaborateur,
  type BilanMiseEnLigne,
  type ResultatAction,
} from "./collaborateurs";

const ERREUR_ACCES = "Accès réservé aux administrateurs.";
const NOTE_REFUS_MAX = 2000;

async function adminOuRefus(): Promise<AdministrateurEquipe | null> {
  try {
    return await exigerAdministrateur();
  } catch {
    return null;
  }
}

type Fiche = NonNullable<Awaited<ReturnType<typeof prisma.teamMember.findUnique>>>;

type Prepare =
  | { ok: false; erreur: string; champs?: Record<string, string> }
  | { ok: true; admin: AdministrateurEquipe; id: string; m: Fiche };

/** Rôle, identifiant, fiche « à valider » et version : commun aux trois décisions. */
async function preparer(id: unknown, version: unknown): Promise<Prepare> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };
  const idOk = idSchema.safeParse(id);
  if (!idOk.success) return { ok: false, erreur: "Identifiant invalide." };
  if (typeof version !== "string" || Number.isNaN(Date.parse(version))) {
    return { ok: false, erreur: "Version de la fiche manquante : rechargez la page." };
  }
  const m = await prisma.teamMember.findUnique({ where: { id: idOk.data } });
  if (!m) return { ok: false, erreur: "Fiche introuvable." };
  if (m.status !== "a_valider") {
    return { ok: false, erreur: "Cette fiche n'est pas à valider." };
  }
  if (m.erasureRequestedAt) {
    return { ok: false, erreur: "Une demande d'effacement est en cours : fiche verrouillée." };
  }
  if (m.updatedAt.toISOString() !== new Date(version).toISOString()) {
    return {
      ok: false,
      erreur: "La fiche a changé depuis l'affichage : rechargez la page.",
    };
  }
  return { ok: true, admin, id: idOk.data, m };
}

/** Le formulaire n'accorde rien : les consentements viennent de la base, jamais du navigateur. */
function entreeSansConsentement(entree: unknown, m: Fiche): unknown {
  if (typeof entree !== "object" || entree === null || Array.isArray(entree)) return entree;
  return {
    ...entree,
    consentPublication: m.publicationConsentAt !== null,
    consentLinkedin: m.linkedinConsentAt !== null,
    consentNote: "",
  };
}

async function clore(
  memberId: string,
  statut: "appliquee" | "refusee",
  note: string | null,
): Promise<void> {
  try {
    await prisma.teamQuestionnaireSubmission.updateMany({
      where: { memberId, status: "recue" },
      data: {
        status: statut,
        reviewedAt: new Date(),
        ...(note !== null ? { reviewNote: note } : {}),
      },
    });
  } catch {
    /* la décision est prise ; le marquage de la réponse est un confort de lecture */
  }
}

export async function enregistrerEnBrouillon(
  id: unknown,
  entree: unknown,
  version: unknown,
): Promise<ResultatAction<{ slug: string }>> {
  const p = await preparer(id, version);
  if (!p.ok) return p;
  const saisie = entreeSansConsentement(entree, p.m);
  const modifie = await modifierCollaborateur(p.id, saisie, version);
  if (!modifie.ok) return modifie;
  const ok = await prisma.$transaction(async (tx) => {
    const r = await tx.teamMember.updateMany({
      where: { id: p.id, status: "a_valider", erasureRequestedAt: null },
      data: { status: "brouillon" },
    });
    if (r.count !== 1) return false;
    await tx.teamMemberEvent.create({
      data: { memberId: p.id, action: "mise_en_brouillon", actor: p.admin.userId },
    });
    return true;
  });
  if (!ok) return { ok: false, erreur: "La fiche a changé entre-temps, rechargez la page." };
  return { ok: true, slug: modifie.slug };
}

export async function validerEtPublier(
  id: unknown,
  entree: unknown,
  version: unknown,
): Promise<ResultatAction<BilanMiseEnLigne>> {
  const p = await preparer(id, version);
  if (!p.ok) return p;
  const saisie = entreeSansConsentement(entree, p.m);
  const parse = champsFicheSchema.safeParse(saisie);
  if (!parse.success) return { ok: false, erreur: "Fiche invalide." };

  // Les conditions connues d'avance sont vérifiées avant la première écriture. Les textes et la version le sont à la
  // mise en ligne : un refus à ce moment laisse la fiche enregistrée, non publiée.
  if (!p.m.publicationConsentAt) {
    return {
      ok: false,
      erreur: "Impossible de publier sans l'accord de publication de la personne.",
    };
  }
  if (p.m.consentSource === "console" && (p.m.consentNote ?? "").trim().length < NOTE_PREUVE_MIN) {
    return { ok: false, erreur: "La note de preuve de l'accord est manquante." };
  }
  if (p.m.photoKind === "reelle" && !p.m.photoConsentAt) {
    return {
      ok: false,
      erreur:
        "Photo réelle sans accord photo : retirez la photo (retour à l'avatar) avant de publier.",
    };
  }
  if (photoBloquePublication(p.m) && p.m.photoEtat === "a_refaire") {
    return { ok: false, erreur: MESSAGE_PHOTO_A_REFAIRE };
  }
  const refusEnLigne = refusMiseEnLigne(p.m);
  if (refusEnLigne) return { ok: false, erreur: refusEnLigne };
  const avis: string[] = [];
  if (parse.data.linkedinUrl !== null && !p.m.linkedinConsentAt) {
    avis.push("Lien LinkedIn sans accord LinkedIn : il n'est pas affiché.");
  }
  // Un point de carte demandé sans lieu ferait refuser l'enregistrement : il est simplement retiré.
  const aEnregistrer =
    parse.data.showOnMap && !parse.data.citySlug && !parse.data.departmentCode
      ? { ...(saisie as object), showOnMap: false }
      : saisie;

  const modifie = await modifierCollaborateur(p.id, aEnregistrer, version);
  if (!modifie.ok) return modifie;
  // Le verrou de version (`preparer`) prouve que cette photo est celle que l'administrateur a vue.
  const publie = await publierCollaborateur(
    p.id,
    undefined,
    p.m.photoUrl256 ?? undefined,
    modifie.version,
  );
  if (!publie.ok) return publie;
  await clore(p.id, "appliquee", null);
  return { ...publie, avis: [...avis, ...publie.avis] };
}

export async function refuserFiche(
  id: unknown,
  note: unknown,
  version: unknown,
): Promise<ResultatAction> {
  const p = await preparer(id, version);
  if (!p.ok) return p;
  const texte = typeof note === "string" ? note.trim() : "";
  if (texte.length < NOTE_PREUVE_MIN) {
    return {
      ok: false,
      erreur: `Une note de refus (${NOTE_PREUVE_MIN} caractères au moins) est obligatoire.`,
    };
  }
  if (texte.length > NOTE_REFUS_MAX) {
    return { ok: false, erreur: `La note de refus dépasse ${NOTE_REFUS_MAX} caractères.` };
  }
  const ok = await prisma.$transaction(async (tx) => {
    const r = await tx.teamMember.updateMany({
      where: { id: p.id, status: "a_valider", updatedAt: p.m.updatedAt, erasureRequestedAt: null },
      data: { status: "brouillon" },
    });
    if (r.count !== 1) return false;
    await tx.teamMemberEvent.create({
      data: {
        memberId: p.id,
        action: "refus",
        actor: p.admin.userId,
        details: { note: texte, envoyeALaPersonne: true },
      },
    });
    return true;
  });
  if (!ok) return { ok: false, erreur: "La fiche a changé entre-temps, rechargez la page." };
  await clore(p.id, "refusee", texte);
  await prevenirApporteurDuRefus(p.m, texte);
  return { ok: true };
}

/**
 * Fiche liée à un apporteur : UN e-mail « Votre page : elle n'a pas été retenue en l'état », avec le mot de
 * l'administrateur. Sans apporteur (fiche de la console) : rien ne part. La décision est prise : un échec d'envoi
 * ne la défait pas (le journal d'envoi le montre). Clé d'idempotence : la fiche et sa version refusée.
 */
async function prevenirApporteurDuRefus(m: Fiche, note: string): Promise<void> {
  const apporteurId = m.apporteurReseauId;
  if (!apporteurId) return;
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { email: true },
    });
    const adresse = a ? (decryptPii(a.email)?.trim() ?? "") : "";
    if (!adresse) return;
    await envoyerEmailPageRefusee({
      apporteurId,
      memberId: m.id,
      destinataire: adresse,
      prenom: m.firstName,
      note,
      refuseLe: m.updatedAt,
    });
  } catch {
    /* la décision est prise */
  }
}
