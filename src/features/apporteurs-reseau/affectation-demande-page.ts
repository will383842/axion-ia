/**
 * [Partie B, PR 10 et 11] Affectation automatique d'une entreprise venue d'une page de collaborateur.
 *
 * Règles pures : `affectation-demande-regles.ts` (D11 à D19, D13 RÉVISÉE : la réservation est datée de la RÉCEPTION de
 * la demande, avec ou sans SIRET). Ici : lecture, verrou par SIREN, écriture. Jamais bloquant pour l'appelant.
 *
 *  · AVEC SIRET : réservation (`PresentationEntreprise` `reservee`) à la date de réception, même verrou et même
 *    transaction Serializable que l'affectation forcée ; une réservation ANTÉRIEURE d'un autre l'emporte, une entreprise
 *    déjà cliente la fait tomber (la personne n'est jamais informée du nom de l'autre occupant) ;
 *  · SANS SIRET : l'affectation est posée sur la demande (`provisoire`), sans présentation ; le SIRET saisi par la
 *    personne ou complété en console relance l'évaluation, et la réservation naît alors DATÉE DE LA RÉCEPTION. Le
 *    contrôle « déjà cliente » se fait à ce moment : sans SIRET, aucun registre ne permet de le faire plus tôt ;
 *  · aucune colonne ajoutée : la présentation porte « origine » dans sa `note` (`NOTE_ORIGINE_DEMANDE_PAGE`).
 */
import "server-only";

import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { entrepriseLibre } from "@/server/equipe/demandes/entreprise-libre";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import {
  evaluerAffectation,
  siretRetenu,
  type Affectation,
  type GesteDate,
  type MotifAffectation,
} from "./affectation-demande-regles";
import { avenantDe, collaborateurAffectable } from "./affectation-forcee";
import { lireEtablissementParSiret } from "./annuaire";
import { enregistrerEtablissement, type Etablissement } from "./etablissement-presentation";
import { validationParRendezVousActive } from "./interrupteur-rendez-vous";
import { lireAutresOccupants } from "./occupation";
import {
  finReservation,
  presentationOccupe,
  regleDe,
  versReservationProvisoire,
} from "./regle-attribution";
import { lireReservations } from "./reservation-presentation";
import {
  ConflitSerialisationError,
  OPTIONS_SERIALIZABLE,
  avecRelanceSerialisation,
} from "./serialisation";

/** Marque, dans la `note` de la présentation, qu'elle vient d'une demande écrite depuis une page. */
export const NOTE_ORIGINE_DEMANDE_PAGE = "Demande reçue par la page (réservation automatique)";
/** Version de l'avenant qui rend l'affectation possible (D12). */
export const VERSION_AVENANT_AFFECTATION = "demandes-page-v2";

export interface OptionsAffectationPage {
  maintenant?: Date;
  /** SIRET complété en console (identifiant d'administrateur dans `parId`, jamais un nom). */
  siretConsole?: string | null;
  parId?: string;
}

export type ResultatAffectationPage =
  | {
      ok: true;
      affectation: Affectation;
      motif: MotifAffectation | "sans_siret";
      presentationId: string | null;
    }
  | { ok: false; message: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function tableAbsente(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/** L'avenant `demandes-page-v2` est-il accepté À la date de réception de la demande ? Table absente : non. */
export async function avenantV2AccepteA(apporteurId: string, recueAt: Date): Promise<boolean> {
  try {
    const l = await prisma.teamPageAvenant.findFirst({
      where: {
        apporteurId,
        version: VERSION_AVENANT_AFFECTATION,
        statut: "accepte",
        accepteAt: { lte: recueAt },
      },
      select: { id: true },
    });
    return l !== null;
  } catch (e) {
    if (tableAbsente(e)) return false;
    throw e;
  }
}

const refus = (message: string): { ok: false; message: string } => ({ ok: false, message });

/**
 * Évalue (ou réévalue) l'affectation d'une demande et l'écrit. Rejouable : à la réception, à la saisie ou à la
 * complétion du SIRET, à chaque geste, à l'échéance de la priorité. `perdue` est terminale.
 */
export async function evaluerEtAppliquerAffectation(
  demandeId: string,
  options: OptionsAffectationPage = {},
): Promise<ResultatAffectationPage> {
  const maintenant = options.maintenant ?? new Date();
  let allume = false;
  try {
    allume = await interrupteurEquipeActif(CLES_EQUIPE.affectationAutoPage);
  } catch {
    allume = false;
  }
  if (!allume) return refus("Cette fonction n'est pas disponible.");

  const d = await prisma.teamMemberDemande.findUnique({
    where: { id: demandeId },
    select: {
      id: true,
      apporteurId: true,
      submissionId: true,
      siret: true,
      creeAt: true,
      affectation: true,
      presentationId: true,
    },
  });
  if (!d || !d.apporteurId) return refus("Demande introuvable.");
  const apporteurId = d.apporteurId;
  const recueAt = d.creeAt;
  if (d.affectation === "perdue") {
    return {
      ok: true,
      affectation: "perdue",
      motif: "deja_perdue",
      presentationId: d.presentationId,
    };
  }

  const [avenantV2Accepte, suivis] = await Promise.all([
    avenantV2AccepteA(apporteurId, recueAt),
    prisma.teamMemberSuivi.findMany({
      where: { demandeId },
      orderBy: { gesteAt: "asc" },
      select: { geste: true, gesteAt: true, siret: true },
      take: 200,
    }),
  ]);
  const gestes: GesteDate[] = suivis.flatMap((s) =>
    s.geste === "joint" || s.geste === "pas_joint" || s.geste === "prevu"
      ? [{ geste: s.geste, gesteAt: s.gesteAt }]
      : [],
  );
  const saisiParLaPersonne = [...suivis].reverse().find((s) => s.siret)?.siret ?? null;
  const siret = siretRetenu(d.siret ?? saisiParLaPersonne, options.siretConsole)?.siret ?? null;

  // Sans SIRET : l'affectation est posée sur la demande, sans présentation.
  if (!siret) {
    const r = evaluerAffectation({
      avenantV2Accepte,
      recueAt,
      maintenant,
      entrepriseDejaCliente: false,
      reservationAutreAt: null,
      gestes,
      actuelle: (d.affectation as Affectation | null) ?? null,
    });
    await prisma.teamMemberDemande.update({
      where: { id: d.id },
      data: { affectation: r.affectation, affectationAt: maintenant },
    });
    return { ok: true, affectation: r.affectation, motif: "sans_siret", presentationId: null };
  }

  if (!avenantV2Accepte) {
    await prisma.teamMemberDemande.update({
      where: { id: d.id },
      data: { affectation: "aucune", affectationAt: maintenant },
    });
    return { ok: true, affectation: "aucune", motif: "avenant_non_accepte", presentationId: null };
  }

  const collaborateur = await collaborateurAffectable(apporteurId, maintenant);
  if (!collaborateur)
    return refus("Collaborateur non affectable (contrat non signé, retiré ou terminé).");
  const regle = regleDe(
    collaborateur.signature,
    validationParRendezVousActive(),
    await avenantDe(apporteurId),
    maintenant,
  );
  const siren = siret.slice(0, 9);
  const moi: Etablissement = { siret, entreprise: false, exclus: [] };

  // Hors transaction (appels réseau, lectures longues). Une présentation déjà liée a passé ce contrôle.
  let dejaCliente: boolean | null = false;
  if (!d.presentationId) {
    const libre = await entrepriseLibre(siret, maintenant);
    dejaCliente = libre === null ? null : !libre;
  }
  const s = await prisma.submission.findUnique({
    where: { id: d.submissionId },
    select: { companyName: true, contactName: true, contactEmail: true, contactPhone: true },
  });
  let denomination = (s?.companyName ?? "").trim();
  if (!d.presentationId && !denomination) {
    const r = await lireEtablissementParSiret(siret);
    if (r.ok) denomination = r.entreprise.denomination ?? "";
  }

  const fait = await avecRelanceSerialisation(() =>
    prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${siren}`}))`;

      const { autres, reservations } = await lireAutresOccupants(tx, {
        siren,
        saufApporteurId: apporteurId,
        perimetre: moi,
      });
      const manquantes = autres.filter((a) => a.statut === "reservee" && !reservations.has(a.id));
      if (manquantes.length > 0)
        for (const [k, v] of await lireReservations(manquantes.map((a) => a.id)))
          reservations.set(k, v);
      const occupants = autres
        .filter((a) =>
          presentationOccupe(
            { statut: a.statut, protegeeJusquAt: a.protegeeJusquAt },
            maintenant,
            versReservationProvisoire(a.recueAt, reservations.get(a.id)),
          ),
        )
        .sort((a, b) => a.recueAt.getTime() - b.recueAt.getTime());
      const reservationAutreAt = occupants[0]?.recueAt ?? null;

      const r = evaluerAffectation({
        avenantV2Accepte,
        recueAt,
        maintenant,
        entrepriseDejaCliente: dejaCliente,
        reservationAutreAt,
        gestes,
        actuelle: (d.affectation as Affectation | null) ?? null,
      });

      let presentationId = d.presentationId;
      const vivante = r.affectation === "provisoire" || r.affectation === "gardee";
      if (vivante && !presentationId) {
        const nom = s?.contactName ? decryptPii(s.contactName).trim() : "";
        const email = s?.contactEmail ? decryptPii(s.contactEmail).trim() : "";
        if (!nom || !EMAIL.test(email) || !denomination) {
          // Coordonnées illisibles : rien n'est inventé, un humain tranche.
          await tx.teamMemberDemande.update({
            where: { id: d.id },
            data: { affectation: "a_trancher", affectationAt: maintenant, siret, siren },
          });
          return {
            ok: true as const,
            affectation: "a_trancher" as Affectation,
            motif: "controle_impossible" as MotifAffectation,
            presentationId: null,
          };
        }
        const tel = s?.contactPhone ? decryptPii(s.contactPhone).trim() || null : null;
        const c = await tx.presentationEntreprise.create({
          data: {
            apporteurId,
            siren,
            statut: "reservee",
            denomination: denomination.slice(0, 250),
            personneNom: encryptPii(nom),
            personneEmail: encryptPii(email),
            personneEmailHash: hashEmailForLookup(email) || null,
            personneTelephone: tel ? encryptPii(tel) : null,
            // D13 révisée : la réception, jamais l'identification du SIRET.
            recueAt,
            // Axion-IA.com répond à l'entreprise : aucune prise de contact « à traiter » n'est ouverte pour elle.
            contactEnvoyeAt: maintenant,
            note: NOTE_ORIGINE_DEMANDE_PAGE,
          },
          select: { id: true },
        });
        await enregistrerEtablissement(c.id, siret, false, tx);
        if (regle !== null) {
          await tx.presentationReservation.create({
            data: { presentationId: c.id, regle, reserveeJusquAt: finReservation(recueAt) },
          });
        }
        presentationId = c.id;
      }
      if (r.affectation === "perdue" && presentationId) {
        // « Elle cède » / « elle tombe » : la réservation est close, jamais supprimée.
        await tx.presentationEntreprise.updateMany({
          where: { id: presentationId, apporteurId, statut: "reservee" },
          data: { statut: r.motif === "deja_cliente" ? "deja_connue" : "terminee" },
        });
      }
      await tx.teamMemberDemande.update({
        where: { id: d.id },
        data: {
          affectation: r.affectation,
          affectationAt: maintenant,
          siret,
          siren,
          ...(presentationId
            ? { presentationId, ...(d.presentationId ? {} : { declareeAt: recueAt }) }
            : {}),
        },
      });
      return { ok: true as const, affectation: r.affectation, motif: r.motif, presentationId };
    }, OPTIONS_SERIALIZABLE),
  ).catch((err: unknown) => {
    if (err instanceof ConflitSerialisationError)
      return refus("Conflit de concurrence : réessayez dans un instant.");
    throw err;
  });
  if (!fait.ok) return fait;

  return {
    ok: true,
    affectation: fait.affectation,
    motif: fait.motif,
    presentationId: fait.presentationId,
  };
}

/** Appel depuis `enregistrerDemandePage` : jamais bloquant, jamais d'exception. */
export async function affecterApresDemande(demandeId: string, maintenant: Date): Promise<void> {
  try {
    const r = await evaluerEtAppliquerAffectation(demandeId, { maintenant });
    if (!r.ok) return;
  } catch (err) {
    console.error(
      "[affectation-page] non évaluée :",
      (err as { code?: unknown } | null)?.code ?? "erreur",
    );
  }
}
