/**
 * Lot L7 : gestes de la console « Suivi des gardes ».
 *
 * - « Nous l'avons appelé » : le geste existant (`noterRappelForm`), ouvert aux administrateurs.
 * - Dérogation, « Rien à signaler », « Fausse déclaration », « Lever le blocage » : SUPER ADMINISTRATEUR seulement
 *   (`estSuperAdmin`, aucun droit nouveau), motif d'au moins 15 caractères SANS nom ni coordonnée, une ligne
 *   `TeamMemberEvent` par geste (identifiant d'administrateur, jamais un nom).
 * Tout est derrière `equipe.garde_demandes` (éteint : refus avant toute écriture). Le rôle est revérifié ICI, jamais
 * seulement par l'écran.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { cloreReservationSansDroit } from "@/features/apporteurs-reseau/reservation-presentation";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../../../prisma/generated/client";
import { estSuperAdmin } from "@/server/auth/habilitations";
import { exigerAdministrateur, type AdministrateurEquipe } from "@/server/equipe-garde";
import {
  changerEtatGarde,
  creerBlocage,
  etatGardeDepuisLigne,
  leverBlocage,
  lireGarde,
  MOTIF_LIBRE_MIN,
} from "@/server/equipe/demandes/garde-repository";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

export type ResultatSuivi = { ok: true; message: string } | { ok: false; erreur: string };

const ERREUR_ACCES = "Accès réservé au super administrateur.";
const ERREUR_ETEINT = "Le suivi des gardes n'est pas ouvert.";
const MOTIF_MAX = 500;
/** Délai pour accorder une dérogation après la reprise (Q7 du plan). */
export const DELAI_DEROGATION_JOURS = 7;
/** Blocage posé après une fausse déclaration (Q8 du plan) : 60 jours, 6 mois si un rendez-vous ou une commande a eu lieu. */
const JOURS_BLOCAGE_FAUSSE_DECLARATION = 60;
const JOURS_BLOCAGE_FAUSSE_DECLARATION_LONG = 183;

const idSchema = z.string().uuid();

/**
 * Un motif est un texte court, sans nom ni coordonnée. On ne sait pas reconnaître un nom : l'écran le demande,
 * et on refuse ce qu'on sait reconnaître (adresse, lien, suite de chiffres qui ressemble à un numéro).
 */
export function motifValide(
  brut: string,
): { ok: true; motif: string } | { ok: false; erreur: string } {
  const motif = brut.normalize("NFC").trim().replace(/\s+/g, " ");
  if (motif.length < MOTIF_LIBRE_MIN) {
    return { ok: false, erreur: `Le motif doit faire au moins ${MOTIF_LIBRE_MIN} caractères.` };
  }
  if (motif.length > MOTIF_MAX) {
    return { ok: false, erreur: `Le motif ne doit pas dépasser ${MOTIF_MAX} caractères.` };
  }
  // Une date (« 12/01/2027 », « 12-01-2027 ») n'est pas un numéro : on l'écarte avant de chercher une suite de chiffres.
  const sansDates = motif
    .replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, " ")
    .replace(/\b\d{1,2}[.-]\d{1,2}[.-]\d{4}\b/g, " ");
  if (/@|https?:|www\./i.test(motif) || /\d[\d .-]{5,}\d/.test(sansDates)) {
    return {
      ok: false,
      erreur: "Le motif ne doit contenir ni adresse, ni lien, ni numéro de téléphone.",
    };
  }
  return { ok: true, motif };
}

async function superAdminOuRefus(): Promise<
  { admin: AdministrateurEquipe } | { refus: ResultatSuivi }
> {
  let admin: AdministrateurEquipe;
  try {
    admin = await exigerAdministrateur();
  } catch {
    return { refus: { ok: false, erreur: ERREUR_ACCES } };
  }
  if (!estSuperAdmin(admin.role)) return { refus: { ok: false, erreur: ERREUR_ACCES } };
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes).catch(() => false))) {
    return { refus: { ok: false, erreur: ERREUR_ETEINT } };
  }
  return { admin };
}

type Tx = Prisma.TransactionClient;

/** Refus décidé DANS la transaction : il l'annule, et son message part tel quel à l'écran. */
class RefusGeste extends Error {
  constructor(readonly erreur: string) {
    super(erreur);
  }
}

/**
 * Tout ce qu'un geste écrit (état, réservation, blocage, journal) part dans UNE transaction : si une étape échoue,
 * y compris le journal, rien n'est écrit et le geste peut être rejoué.
 */
async function enTransaction<T>(f: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => f(tx));
}

async function tracer(
  tx: Tx,
  memberId: string | null,
  action: string,
  actor: string,
  details: Record<string, string | boolean | number>,
) {
  // Pas de rattrapage : si le journal ne s'écrit pas, la transaction est annulée (une ligne par geste).
  await tx.teamMemberEvent.create({ data: { memberId, action, actor, details } });
}

function refusEnResultat(e: unknown, parDefaut: string): ResultatSuivi {
  return { ok: false, erreur: e instanceof RefusGeste ? e.erreur : parDefaut };
}

const MESSAGES_REFUS: Record<string, string> = {
  introuvable: "Demande introuvable.",
  transition_interdite: "Cette demande n'est plus dans l'état attendu. Rechargez la page.",
  champs_invalides: "Informations incomplètes.",
  concurrence: "Quelqu'un vient de modifier cette demande. Rechargez la page.",
  indisponible: "Cette fonction n'est pas encore disponible.",
};

function rafraichir() {
  revalidatePath("/[locale]/[adminPrefix]/collaborateurs/demandes/suivi", "page");
}

/** « Rendre à l'apporteur » : la demande reprise redevient réservée, le blocage est levé. */
export async function derogerDemande(
  demandeId: string,
  motifBrut: string,
  maintenant: Date = new Date(),
): Promise<ResultatSuivi> {
  const g = await superAdminOuRefus();
  if ("refus" in g) return g.refus;
  const id = idSchema.safeParse(demandeId);
  const m = motifValide(motifBrut);
  if (!id.success) return { ok: false, erreur: "Demande illisible." };
  if (!m.ok) return m;
  try {
    const l = await lireGarde(id.data);
    if (!l) return { ok: false, erreur: MESSAGES_REFUS["introuvable"]! };
    if (
      l.etat === "REPRISE" &&
      l.repriseAt &&
      maintenant.getTime() - l.repriseAt.getTime() > DELAI_DEROGATION_JOURS * 86_400_000
    ) {
      return {
        ok: false,
        erreur: `Le délai de ${DELAI_DEROGATION_JOURS} jours après la reprise est passé.`,
      };
    }
    const blocageRestant = await enTransaction(async (tx) => {
      const r = await changerEtatGarde(
        id.data,
        "RESERVEE",
        { derogationAt: maintenant, derogationPar: g.admin.userId, derogationMotif: m.motif },
        tx,
      );
      if (!r.ok) throw new RefusGeste(MESSAGES_REFUS[r.motif] ?? "Geste refusé.");
      const levee = await leverBlocage(id.data, g.admin.userId, m.motif, maintenant, tx);
      const restant = levee
        ? 0
        : await tx.apporteurBlocageDeclaration.count({
            where: { demandeId: id.data, leveAt: null },
          });
      const d = await tx.teamMemberDemande.findUnique({
        where: { id: id.data },
        select: { memberId: true },
      });
      await tracer(tx, d?.memberId ?? null, "demande.derogation", g.admin.userId, {
        demandeId: id.data,
        motif: m.motif,
        blocageLeve: levee,
      });
      return restant;
    });
    rafraichir();
    if (blocageRestant > 0) {
      return {
        ok: false,
        erreur:
          "La demande est de nouveau réservée, mais le blocage n'a pas pu être levé. Utilisez « Lever le blocage ».",
      };
    }
    return { ok: true, message: "Dérogation accordée : la demande est de nouveau réservée." };
  } catch (e) {
    return refusEnResultat(e, "La dérogation n'a pas pu être écrite.");
  }
}

/** « Rien à signaler » : la demande « à vérifier » revient à l'état d'avant. */
export async function rienASignalerDemande(
  demandeId: string,
  motifBrut: string,
  maintenant: Date = new Date(),
): Promise<ResultatSuivi> {
  const g = await superAdminOuRefus();
  if ("refus" in g) return g.refus;
  const id = idSchema.safeParse(demandeId);
  const m = motifValide(motifBrut);
  if (!id.success) return { ok: false, erreur: "Demande illisible." };
  if (!m.ok) return m;
  try {
    const l = await lireGarde(id.data);
    if (!l) return { ok: false, erreur: MESSAGES_REFUS["introuvable"]! };
    if (l.etat !== "A_VERIFIER") {
      return { ok: false, erreur: MESSAGES_REFUS["transition_interdite"]! };
    }
    const avant = etatGardeDepuisLigne({ ...l, verification: null });
    await enTransaction(async (tx) => {
      const r = await changerEtatGarde(
        id.data,
        avant,
        {
          verification: "rien_a_signaler",
          verificationAt: maintenant,
          verificationPar: g.admin.userId,
        },
        tx,
      );
      if (!r.ok) throw new RefusGeste(MESSAGES_REFUS[r.motif] ?? "Geste refusé.");
      const d = await tx.teamMemberDemande.findUnique({
        where: { id: id.data },
        select: { memberId: true },
      });
      await tracer(tx, d?.memberId ?? null, "demande.verification", g.admin.userId, {
        demandeId: id.data,
        verification: "rien_a_signaler",
        motif: m.motif,
      });
    });
    rafraichir();
    return { ok: true, message: "Noté : rien à signaler. La demande est de nouveau réservée." };
  } catch (e) {
    return refusEnResultat(e, "Le geste n'a pas pu être écrit.");
  }
}

/**
 * « Fausse déclaration » : la réservation est annulée (présentation terminée) et l'entreprise est bloquée
 * (Q8 : 60 jours, 6 mois si rendez-vous ou commande). Jamais automatique : seulement ce geste, seulement le super administrateur.
 */
export async function fausseDeclarationDemande(
  demandeId: string,
  motifBrut: string,
  maintenant: Date = new Date(),
): Promise<ResultatSuivi> {
  const g = await superAdminOuRefus();
  if ("refus" in g) return g.refus;
  const id = idSchema.safeParse(demandeId);
  const m = motifValide(motifBrut);
  if (!id.success) return { ok: false, erreur: "Demande illisible." };
  if (!m.ok) return m;
  try {
    const d = await prisma.teamMemberDemande.findUnique({
      where: { id: id.data },
      select: {
        memberId: true,
        apporteurId: true,
        siren: true,
        affectationEmpreinteEmail: true,
        presentationId: true,
        creeAt: true,
      },
    });
    if (!d) return { ok: false, erreur: MESSAGES_REFUS["introuvable"]! };
    const presentation = d.presentationId
      ? await prisma.presentationEntreprise.findUnique({
          where: { id: d.presentationId },
          select: { recueAt: true, statut: true, confirmeeAt: true },
        })
      : null;
    const reservation = d.presentationId
      ? await prisma.presentationReservation.findFirst({
          where: { presentationId: d.presentationId },
          select: { rendezVousPrisAt: true, valideeAt: true },
        })
      : null;
    // Réservation VALIDÉE : la présentation est confirmée et protégée (`protegeeJusquAt`), la commission resterait
    // due. Annuler ne la couperait pas : on refuse, avant toute écriture (la résiliation est le seul chemin).
    if (
      reservation?.valideeAt ||
      presentation?.statut === "confirmee" ||
      presentation?.confirmeeAt
    ) {
      return {
        ok: false,
        erreur:
          "Cette réservation est déjà validée : l'annuler ne couperait pas la commission. Passez par la résiliation.",
      };
    }
    const longue = !!reservation?.rendezVousPrisAt;
    const jours = longue ? JOURS_BLOCAGE_FAUSSE_DECLARATION_LONG : JOURS_BLOCAGE_FAUSSE_DECLARATION;
    const blocage = await enTransaction(async (tx) => {
      const r = await changerEtatGarde(
        id.data,
        "ANNULEE",
        {
          verification: "fausse_declaration",
          verificationAt: maintenant,
          verificationPar: g.admin.userId,
        },
        tx,
      );
      if (!r.ok) throw new RefusGeste(MESSAGES_REFUS[r.motif] ?? "Geste refusé.");
      if (d.presentationId) {
        // La réservation est ramenée avant la réception de la présentation : aucune commande couverte, aucune commission.
        await cloreReservationSansDroit(d.presentationId, presentation?.recueAt ?? d.creeAt, tx);
        await tx.presentationEntreprise.updateMany({
          where: { id: d.presentationId, statut: "reservee" },
          data: { statut: "terminee" },
        });
      }
      let pose = false;
      if (d.apporteurId && (d.siren?.trim() || d.affectationEmpreinteEmail?.trim())) {
        const b = await creerBlocage(
          {
            apporteurId: d.apporteurId,
            siren: d.siren,
            empreinteEmail: d.affectationEmpreinteEmail,
            demandeId: id.data,
            motif: "fausse_declaration",
            debutAt: maintenant,
            finAt: new Date(maintenant.getTime() + jours * 86_400_000),
          },
          tx,
        );
        if (!b.ok) {
          throw new RefusGeste(
            "Le blocage n'a pas pu être posé (données invalides ou table indisponible) : rien n'a été écrit.",
          );
        }
        pose = true;
      }
      await tracer(tx, d.memberId, "demande.verification", g.admin.userId, {
        demandeId: id.data,
        verification: "fausse_declaration",
        blocage: pose,
        jours,
        motif: m.motif,
      });
      return pose;
    });
    rafraichir();
    return {
      ok: true,
      message: blocage
        ? `Réservation annulée. L'entreprise est bloquée pour ${longue ? "6 mois" : "60 jours"}.`
        : "Réservation annulée. Aucun blocage posé (entreprise sans SIREN ni empreinte).",
    };
  } catch (e) {
    return refusEnResultat(e, "Le geste n'a pas pu être écrit.");
  }
}

/** « Lever le blocage » : l'apporteur peut de nouveau déclarer l'entreprise. Rien d'autre ne change. */
export async function leverBlocageDemande(
  demandeId: string,
  motifBrut: string,
  maintenant: Date = new Date(),
): Promise<ResultatSuivi> {
  const g = await superAdminOuRefus();
  if ("refus" in g) return g.refus;
  const id = idSchema.safeParse(demandeId);
  const m = motifValide(motifBrut);
  if (!id.success) return { ok: false, erreur: "Demande illisible." };
  if (!m.ok) return m;
  try {
    await enTransaction(async (tx) => {
      const levee = await leverBlocage(id.data, g.admin.userId, m.motif, maintenant, tx);
      if (!levee) throw new RefusGeste("Aucun blocage en vigueur pour cette demande.");
      const d = await tx.teamMemberDemande.findUnique({
        where: { id: id.data },
        select: { memberId: true },
      });
      await tracer(tx, d?.memberId ?? null, "demande.blocage_leve", g.admin.userId, {
        demandeId: id.data,
        motif: m.motif,
      });
    });
    rafraichir();
    return { ok: true, message: "Blocage levé." };
  } catch (e) {
    return refusEnResultat(e, "Le blocage n'a pas pu être levé.");
  }
}
