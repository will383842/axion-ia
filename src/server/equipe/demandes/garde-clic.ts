/**
 * Les deux boutons d'une demande gardée (lot L3) : « Je l'ai eu » et « Pas de réponse, j'ai laissé un message »,
 * puis, après un message laissé, « Je l'ai eu » ou « Toujours pas joint ».
 *
 * Règles (plan § 5) :
 *  · le clic est REFUSÉ côté serveur dès que l'heure limite est atteinte (`maintenant >= gardeJusquAt`), même si le
 *    passage planifié n'a pas encore écrit la reprise (constat 8 de l'audit du 16/12) ;
 *  · les deux boutons du premier clic RÉSERVENT l'entreprise : présentation « reservee » datée de la réception,
 *    ligne de réservation de 60 jours (6 mois si rendez-vous ou commande : cycle existant de la présentation) ;
 *  · concurrence clic / échéance : même ligne, deux écritures conditionnelles opposées (`gardeJusquAt > / <= maintenant`),
 *    Postgres n'en laisse passer qu'une ; la présentation n'est créée que si le clic a gagné, dans la MÊME transaction
 *    sérialisable, avec le même verrou par SIREN que l'affectation forcée ;
 *  · idempotent : un second clic rend « déjà noté », aucune seconde ligne de réservation ;
 *  · une autre personne qui occupe déjà l'entreprise : refus neutre, rien n'est écrit (la plus ancienne l'emporte).
 *
 * Le clic est le fait horodaté qui fait foi. Aucun e-mail ici (le témoin du client est le lot L5). Derrière
 * `equipe.garde_demandes`. Les coordonnées du client ne sortent ni dans un journal ni dans un message.
 */
import {
  enregistrerEtablissement,
  type Etablissement,
} from "@/features/apporteurs-reseau/etablissement-presentation";
import { lireAvenantEnregistre } from "@/features/apporteurs-reseau/avenant/depot";
import { validationParRendezVousActive } from "@/features/apporteurs-reseau/interrupteur-rendez-vous";
import { lireAutresOccupants } from "@/features/apporteurs-reseau/occupation";
import {
  finReservation,
  presentationOccupe,
  regleDe,
  versReservationProvisoire,
} from "@/features/apporteurs-reseau/regle-attribution";
import { lireReservations } from "@/features/apporteurs-reseau/reservation-presentation";
import {
  OPTIONS_SERIALIZABLE,
  avecRelanceSerialisation,
} from "@/features/apporteurs-reseau/serialisation";
import { finSecondEssai } from "@/lib/equipe/garde-demande";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

import { REGIME_GARDE } from "./garde-repository";
import { gardeActive } from "./garde";

export const ISSUES_CLIC = ["joint", "message_laisse", "second_joint", "second_pas_joint"] as const;
export type IssueClic = (typeof ISSUES_CLIC)[number];

export const MESSAGE_APRES_HEURE =
  "L'heure est passée : Axion-IA.com a repris la demande. Une erreur de notre côté ? Répondez à l'e-mail reçu.";
export const MESSAGE_DEJA = "Votre réponse est déjà notée.";
export const MESSAGE_REFUS = "Cette réponse n'a pas pu être enregistrée.";

export type ResultatClicGarde =
  | { ok: true; deja: false }
  | { ok: true; deja: true }
  | { ok: false; raison: "apres_heure" | "refus" | "indisponible"; message: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const refus = (raison: "apres_heure" | "refus" | "indisponible"): ResultatClicGarde => ({
  ok: false,
  raison,
  message: raison === "apres_heure" ? MESSAGE_APRES_HEURE : MESSAGE_REFUS,
});

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/** Signal interne : annule la transaction (rien n'est écrit) et porte la raison du refus. */
class RefusClic extends Error {
  constructor(readonly raison: "apres_heure" | "refus" | "indisponible" | "deja") {
    super(raison);
  }
}

export interface EntreeClicGarde {
  demandeId: string;
  /** Identifiant de l'apporteur DÉJÀ authentifié par son lien (jamais lu dans le formulaire). */
  apporteurId: string;
  issue: IssueClic;
  maintenant?: Date;
}

export async function enregistrerClicGarde(e: EntreeClicGarde): Promise<ResultatClicGarde> {
  const maintenant = e.maintenant ?? new Date();
  try {
    if (!(await gardeActive())) return refus("indisponible");
    if (!ISSUES_CLIC.includes(e.issue)) return refus("refus");
    if (e.issue === "joint" || e.issue === "message_laisse") {
      return await premierClic(e.demandeId, e.apporteurId, e.issue, maintenant);
    }
    return await secondClic(e.demandeId, e.apporteurId, e.issue, maintenant);
  } catch (err) {
    if (codeAbsent(err)) return refus("indisponible");
    console.error("[demandes-garde] clic non enregistré");
    return refus("refus");
  }
}

async function secondClic(
  demandeId: string,
  apporteurId: string,
  issue: "second_joint" | "second_pas_joint",
  maintenant: Date,
): Promise<ResultatClicGarde> {
  const valeur = issue === "second_joint" ? "joint" : "pas_joint";
  const n = await prisma.teamMemberDemande.updateMany({
    where: {
      id: demandeId,
      apporteurId,
      regime: REGIME_GARDE,
      rappelPersonneIssue: "message_laisse",
      secondEssaiIssue: null,
    },
    data: { secondEssaiAt: maintenant, secondEssaiIssue: valeur },
  });
  if (n.count === 1) {
    await trace(demandeId, apporteurId, "demande.second_essai", { issue: valeur });
    return { ok: true, deja: false };
  }
  const l = await prisma.teamMemberDemande.findFirst({
    where: { id: demandeId, apporteurId, regime: REGIME_GARDE },
    select: { secondEssaiIssue: true },
  });
  return l?.secondEssaiIssue ? { ok: true, deja: true } : refus("refus");
}

async function premierClic(
  demandeId: string,
  apporteurId: string,
  issue: "joint" | "message_laisse",
  maintenant: Date,
): Promise<ResultatClicGarde> {
  try {
    await avecRelanceSerialisation(() =>
      prisma.$transaction(async (tx) => {
        const d = await tx.teamMemberDemande.findFirst({
          where: { id: demandeId, apporteurId, regime: REGIME_GARDE },
          select: {
            id: true,
            memberId: true,
            siret: true,
            siren: true,
            submissionId: true,
            creeAt: true,
            gardeJusquAt: true,
            rappelPersonneAt: true,
            repriseAt: true,
            presentationId: true,
          },
        });
        if (!d || !d.gardeJusquAt) throw new RefusClic("refus");
        if (d.rappelPersonneAt) throw new RefusClic("deja");
        if (d.repriseAt || d.gardeJusquAt.getTime() <= maintenant.getTime()) {
          throw new RefusClic("apres_heure");
        }

        // Le clic gagne ou perd ICI : même ligne que la reprise du passage, conditions opposées.
        const n = await tx.teamMemberDemande.updateMany({
          where: {
            id: demandeId,
            apporteurId,
            regime: REGIME_GARDE,
            rappelPersonneAt: null,
            repriseAt: null,
            gardeJusquAt: { gt: maintenant },
          },
          data: {
            rappelPersonneAt: maintenant,
            rappelPersonneIssue: issue,
            ...(issue === "message_laisse"
              ? { secondEssaiAvantAt: finSecondEssai(maintenant, null) }
              : {}),
          },
        });
        if (n.count !== 1) throw new RefusClic("apres_heure");

        await tx.teamMemberSuivi.create({
          data: {
            demandeId,
            memberId: d.memberId,
            apporteurId,
            geste: issue === "joint" ? "joint" : "pas_joint",
            gesteAt: maintenant,
            ...(issue === "message_laisse" ? { choix: "message_laisse" } : {}),
          },
        });

        // Réservation : seulement avec un SIREN (la table des présentations l'exige). Sans SIREN, le clic est noté,
        // l'état est « réservée » côté demande, et le blocage par empreinte d'e-mail couvre le cas de la reprise.
        if (d.siren && !d.presentationId) await reserver(tx, d, apporteurId, maintenant);
      }, OPTIONS_SERIALIZABLE),
    );
  } catch (err) {
    if (err instanceof RefusClic) {
      if (err.raison === "deja") return { ok: true, deja: true };
      return refus(err.raison);
    }
    throw err;
  }
  await trace(demandeId, apporteurId, "demande.rappel_personne", { issue });
  return { ok: true, deja: false };
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function reserver(
  tx: Tx,
  d: {
    id: string;
    siret: string | null;
    siren: string | null;
    submissionId: string;
    creeAt: Date;
  },
  apporteurId: string,
  maintenant: Date,
): Promise<void> {
  const siren = d.siren as string;
  // MÊME verrou que `creerPresentation`, `prendreEnCharge` et l'affectation forcée, en première requête.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${siren}`}))`;

  const moi: Etablissement = { siret: d.siret, entreprise: false, exclus: [] };

  const siennes = await tx.presentationEntreprise.findMany({
    where: { apporteurId, siren, statut: { in: ["reservee", "confirmee"] } },
    select: { id: true },
  });
  if (siennes.length > 0) {
    // Déjà réservée ou suivie par cet apporteur : le clic est noté, aucune seconde présentation.
    return;
  }

  const { autres, reservations } = await lireAutresOccupants(tx, {
    siren,
    saufApporteurId: apporteurId,
    perimetre: moi,
  });
  const manquantes = autres.filter((a) => a.statut === "reservee" && !reservations.has(a.id));
  if (manquantes.length > 0) {
    for (const [k, v] of await lireReservations(manquantes.map((a) => a.id)))
      reservations.set(k, v);
  }
  const occupee = autres.some((a) =>
    presentationOccupe(
      { statut: a.statut, protegeeJusquAt: a.protegeeJusquAt },
      maintenant,
      versReservationProvisoire(a.recueAt, reservations.get(a.id)),
    ),
  );
  // La plus ancienne l'emporte : on ne nomme jamais l'autre occupant.
  if (occupee) throw new RefusClic("refus");

  const s = await tx.submission.findUnique({
    where: { id: d.submissionId },
    select: { companyName: true, contactName: true, contactEmail: true, contactPhone: true },
  });
  const nom = s?.contactName ? decryptPii(s.contactName).trim() : "";
  const email = s?.contactEmail ? decryptPii(s.contactEmail).trim() : "";
  const denomination = (s?.companyName ?? "").trim();
  if (!s || !nom || !EMAIL.test(email) || !denomination) throw new RefusClic("indisponible");

  const recueAt = d.creeAt; // la réception, jamais l'heure du clic (finReservation se recalcule depuis `recueAt`).
  const c = await tx.presentationEntreprise.create({
    data: {
      apporteurId,
      siren,
      statut: "reservee",
      denomination: denomination.slice(0, 250),
      personneNom: encryptPii(nom),
      personneEmail: encryptPii(email),
      personneEmailHash: hashEmailForLookup(email) || null,
      personneTelephone: s.contactPhone ? encryptPii(decryptPii(s.contactPhone).trim()) : null,
      recueAt,
      note: "Demande gardée (clic de l'apporteur)",
    },
    select: { id: true },
  });
  if (d.siret) await enregistrerEtablissement(c.id, d.siret, false, tx);

  const signature = (
    await tx.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { signatureApporteur: true },
    })
  )?.signatureApporteur;
  const avenant = await lireAvenantEnregistre(apporteurId).catch(() => null);
  const regle = regleDe(signature, validationParRendezVousActive(), avenant, maintenant);
  if (regle === "rendez_vous") {
    await tx.presentationReservation.create({
      data: {
        presentationId: c.id,
        regle: "rendez_vous",
        reserveeJusquAt: finReservation(recueAt),
      },
    });
  }
  await tx.teamMemberDemande.updateMany({
    where: { id: d.id, apporteurId, presentationId: null },
    data: { presentationId: c.id },
  });
}

async function trace(
  demandeId: string,
  apporteurId: string,
  action: string,
  details: { [k: string]: string | number | boolean | null },
): Promise<void> {
  try {
    const d = await prisma.teamMemberDemande.findFirst({
      where: { id: demandeId, apporteurId },
      select: { memberId: true },
    });
    if (!d) return;
    await prisma.teamMemberEvent.create({
      data: {
        memberId: d.memberId,
        action,
        actor: "collaborateur",
        details: { demandeId, ...details },
      },
    });
  } catch {
    // La trace manque, le fait est écrit : on ne défait rien.
  }
}
