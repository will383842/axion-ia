/**
 * Délais des devis — la garde unique des demandes d'argent (REFONTE-488).
 *
 * Elle lit la PIÈCE du devis (`Devis.documentGenereId`) et ses signatures, jamais un interrupteur.
 * C'est la pièce qui fait foi : la seule que le devis désigne, celle que la signature en ligne et le
 * scan papier signent ; une révision est un autre devis, avec sa propre pièce. Une signature
 * révoquée, ou portée par une pièce annulée, ne compte pas.
 *
 * Passer `tx` quand l'appelant écrit dans une transaction. Module utilisable par le worker.
 */

import type { Prisma, PrismaClient } from "../../../../../prisma/generated/client";
import { prisma } from "@/lib/prisma";
import { lireDecisionFigee } from "./decision-figee";
import { refusPaiementAvantDelai } from "./delais";

export type BaseGarde = Prisma.TransactionClient | PrismaClient;

export type MotifRefusDevis = "illisible" | "non_signe" | "delai_en_cours" | "date_illisible";

export interface RefusDevis {
  devisId: string;
  numero: string;
  motif: MotifRefusDevis;
  message: string;
  /** Jour de Paris « AAAA-MM-JJ », quand le délai court. */
  possibleLe?: string;
}

export interface EtatDevis {
  /** La pièce annonce le délai (utile à la convention, indépendamment des dates). */
  protege: boolean;
  /** `null` : un paiement peut être demandé ou reçu. */
  refus: RefusDevis | null;
}

/**
 * Point d'entrée UNIQUE des faits postérieurs à la pièce (protection levée, protection posée après
 * coup, renonciation). Aucun n'est enregistré aujourd'hui : les lots suivants les liront ici.
 */
export interface FaitsPosterieurs {
  /** Remplace la protection lue dans la pièce. */
  protege?: boolean;
  /** Refus qui l'emporte sur les dates. */
  refus?: string;
}

async function lireFaitsPosterieurs(_db: BaseGarde, _devisId: string): Promise<FaitsPosterieurs> {
  return {};
}

const SELECT = {
  id: true,
  numero: true,
  client: { select: { type: true } },
  documentGenere: {
    select: {
      metadata: true,
      annuleeAt: true,
      signatures: {
        where: { revokedAt: null, partie: { in: ["client", "axionia"] } },
        select: { partie: true, signeAt: true },
      },
    },
  },
} satisfies Prisma.DevisSelect;

type DevisLu = Prisma.DevisGetPayload<{ select: typeof SELECT }>;

const LIBRE: EtatDevis = { protege: false, refus: null };

function evaluer(devis: DevisLu, faits: FaitsPosterieurs, maintenant: Date): EtatDevis {
  // Particulier : régi par ses propres règles, inchangées.
  if (devis.client?.type === "particulier") return LIBRE;
  const piece = devis.documentGenere;
  const lecture = lireDecisionFigee(piece?.metadata);
  const refuser = (
    protege: boolean,
    motif: MotifRefusDevis,
    message: string,
    possibleLe?: string,
  ): EtatDevis => ({
    protege,
    refus: {
      devisId: devis.id,
      numero: devis.numero,
      motif,
      message: `Devis ${devis.numero} : ${message}`,
      ...(possibleLe !== undefined ? { possibleLe } : {}),
    },
  });

  if (faits.refus !== undefined) return refuser(true, "delai_en_cours", faits.refus);
  if (lecture.etat === "illisible") {
    // Signal technique, sans donnée personnelle.
    console.error(`[garde-paiement] décision illisible sur le devis ${devis.id}`);
    return refuser(
      true,
      "illisible",
      "la décision de délai rangée dans la pièce est illisible : aucun paiement ne peut être demandé.",
    );
  }
  const protege = faits.protege ?? (lecture.etat === "lue" && lecture.decision.protege);
  if (!protege) return LIBRE;

  const signatures = piece && piece.annuleeAt === null ? piece.signatures : [];
  const parties = new Set(signatures.map((s) => s.partie));
  if (!parties.has("client") || !parties.has("axionia")) {
    return refuser(true, "non_signe", "le devis n'est pas encore signé des deux parties.");
  }
  const dateContrat = new Date(Math.max(...signatures.map((s) => s.signeAt.getTime())));
  const refus = refusPaiementAvantDelai(dateContrat, maintenant);
  if (refus === null) return { protege: true, refus: null };
  return refuser(
    true,
    refus.motif,
    refus.message,
    refus.motif === "delai_en_cours" ? refus.possibleLe : undefined,
  );
}

/** L'état d'un devis. Devis absent ou inconnu : libre. */
export async function lireEtatDevis(
  devisId: string | null | undefined,
  db: BaseGarde = prisma,
  maintenant: Date = new Date(),
): Promise<EtatDevis> {
  if (!devisId) return LIBRE;
  const devis = await db.devis.findUnique({ where: { id: devisId }, select: SELECT });
  if (!devis) return LIBRE;
  return evaluer(devis, await lireFaitsPosterieurs(db, devisId), maintenant);
}

/** `null` : permis. Sinon le refus motivé. */
export async function refusPaiementDevis(
  devisId: string | null | undefined,
  db: BaseGarde = prisma,
  maintenant: Date = new Date(),
): Promise<RefusDevis | null> {
  return (await lireEtatDevis(devisId, db, maintenant)).refus;
}

/** Les liens par lesquels une facture se rattache à un devis. */
export const SELECT_LIENS_DEVIS_FACTURE = {
  devisId: true,
  session: { select: { devisId: true } },
  planRecurrent: { select: { devisId: true } },
  auditMission: { select: { devisId: true } },
} satisfies Prisma.FactureFormationSelect;

export interface LiensDevisFacture {
  devisId?: string | null;
  session?: { devisId: string | null } | null;
  planRecurrent?: { devisId: string | null } | null;
  auditMission?: { devisId: string | null } | null;
}

export function devisLiesA(liens: LiensDevisFacture): string[] {
  const ids = [
    liens.devisId,
    liens.session?.devisId,
    liens.planRecurrent?.devisId,
    liens.auditMission?.devisId,
  ];
  return [...new Set(ids.filter((id): id is string => typeof id === "string" && id !== ""))];
}

/** Premier refus parmi les devis liés à la facture. */
export async function refusPaiementFacture(
  liens: LiensDevisFacture,
  db: BaseGarde = prisma,
  maintenant: Date = new Date(),
): Promise<RefusDevis | null> {
  for (const id of devisLiesA(liens)) {
    const refus = await refusPaiementDevis(id, db, maintenant);
    if (refus !== null) return refus;
  }
  return null;
}

/**
 * Les devis de ce client encore dans leur délai (ou pas encore signés des deux parties). Sert aux
 * factures SANS devis lié. Un brouillon, un devis refusé ou expiré n'en fait pas partie.
 */
export async function devisDuClientDansLeurDelai(
  clientId: string | null | undefined,
  db: BaseGarde = prisma,
  maintenant: Date = new Date(),
): Promise<RefusDevis[]> {
  if (!clientId) return [];
  const liste = await db.devis.findMany({
    where: {
      clientId,
      statut: { in: ["envoye", "accepte", "transforme_convention"] },
      documentGenereId: { not: null },
    },
    select: SELECT,
    orderBy: { numero: "asc" },
  });
  const refus: RefusDevis[] = [];
  for (const d of liste) {
    const etat = evaluer(d, await lireFaitsPosterieurs(db, d.id), maintenant);
    if (etat.refus !== null) refus.push(etat.refus);
  }
  return refus;
}

export interface ConfirmationRequise {
  message: string;
  devis: Array<{ id: string; numero: string }>;
}

/**
 * Facture sans devis lié : `null` si chaque devis encore dans son délai a été écarté par
 * l'appelant (« cette facture ne concerne pas le devis X »).
 */
export async function confirmationHorsDevis(
  clientId: string | null | undefined,
  confirmes: ReadonlyArray<string>,
  db: BaseGarde = prisma,
  maintenant: Date = new Date(),
): Promise<ConfirmationRequise | null> {
  const enCours = (await devisDuClientDansLeurDelai(clientId, db, maintenant)).filter(
    (r) => !confirmes.includes(r.devisId),
  );
  if (enCours.length === 0) return null;
  const numeros = enCours.map((r) => r.numero).join(", ");
  return {
    message: `Ce client a un devis encore dans son délai (${numeros}) : confirmez que cette facture ne concerne pas ${enCours.length > 1 ? "ces devis" : "ce devis"}, ou attendez.`,
    devis: enCours.map((r) => ({ id: r.devisId, numero: r.numero })),
  };
}

/** Argent déjà reçu trop tôt : on n'empêche pas la saisie, on le signale. */
export function avertissementRecuTropTot(refus: RefusDevis): string {
  return `Reçu trop tôt : à rendre. ${refus.message}`;
}

/** Levée dans une transaction d'émission : facture sans devis lié, confirmation manquante. */
export class HorsDevisRequis extends Error {
  constructor(readonly confirmation: ConfirmationRequise) {
    super(confirmation.message);
    this.name = "HorsDevisRequis";
  }
}

/**
 * À appeler avant d'écrire une facture ou un plan sans devis lié. Rend les numéros écartés par
 * l'appelant (à journaliser), lève `HorsDevisRequis` s'il en manque un.
 */
export async function exigerHorsDevis(
  clientId: string | null | undefined,
  confirmes: ReadonlyArray<string>,
  db: BaseGarde = prisma,
  maintenant: Date = new Date(),
): Promise<string[]> {
  const requise = await confirmationHorsDevis(clientId, confirmes, db, maintenant);
  if (requise !== null) throw new HorsDevisRequis(requise);
  if (confirmes.length === 0) return [];
  return (await devisDuClientDansLeurDelai(clientId, db, maintenant)).map((r) => r.numero);
}
