/**
 * Qualiopi — lecture en base des pièces de facturation OPCO d'une facture
 * (lot A8c). Partagée par le paquet téléchargeable (subrogation) et l'e-mail
 * de remboursement (entreprise) : les deux annoncent les MÊMES pièces.
 *
 * Stub-aware : au build, `null`.
 */

import { prisma } from "@/lib/prisma";
import type {
  DocumentType,
  FactureFormationDestinataire,
} from "../../../../prisma/generated/client";
import { circuitPaiementSession, type CircuitPaiementOpco } from "./circuit-paiement-opco";
import { chargerFichesSurvivantes } from "@/server/qualiopi/crm/fiche-survivante";
import { inscriptionsDuClient } from "@/server/qualiopi/inscriptions/inscriptions-du-client";
import { nomOpcoDuClient } from "./opco-referentiel";
import {
  TYPES_JUSTIFICATIFS,
  selectionnerJustificatifs,
  type Justificatifs,
} from "./pieces-facturation-opco";

export interface FacturePourPieces {
  id: string;
  numero: string;
  statut: string;
  destinataire: FactureFormationDestinataire;
  destinataireNom: string;
  subrogation: boolean;
  avoirDeId: string | null;
  numeroDossierOpco: string | null;
  montantTtcCents: number | null;
  montantHtCents: number;
  montantTvaCents: number;
  paidAt: Date | null;
  clientId: string | null;
  /** Document PDF de la facture, `null` tant qu'il n'est pas généré. */
  document: { type: DocumentType; numero: string; createdAt: Date } | null;
  session: {
    id: string;
    numero: string;
    titre: string;
    financementType: string | null;
    opcoSubrogation: boolean;
  } | null;
  circuit: CircuitPaiementOpco;
  client: {
    raisonSociale: string | null;
    contactNom: string | null;
    contactCivilite: string | null;
    contactPrenom: string | null;
    contactNomFamille: string | null;
    contactEmail: string | null;
  } | null;
  /** Nom lisible de l'OPCO du client, par la règle unique. */
  opcoNom: string;
  justificatifs: Justificatifs;
  /**
   * Relecture A8c (RGPD) : facture par INSCRIPTION (inter-entreprises) → le
   * stagiaire de cette inscription ; les pièces des autres stagiaires (autres
   * entreprises, autre OPCO) ne sont jamais jointes. Facture de SESSION en inter-entreprises :
   * les salariés du client facturé. `null` = facture de session intra, toute la session.
   */
  perimetreStagiaires: readonly string[] | null;
  /** Périmètre impossible à établir (fusions de fiches incohérentes) : ne rien préparer, le dire. */
  refusPerimetre: string | null;
}

/**
 * De qui joindre les pièces nominatives. Facture par inscription sans stagiaire lisible :
 * périmètre vide (rien joint) plutôt que toute la session.
 */
async function perimetreStagiaires(f: {
  enrollmentId: string | null;
  enrollment: { traineeId: string } | null;
  clientId: string | null;
  session: {
    interEntreprises: boolean;
    clientId: string | null;
    enrollments: ReadonlyArray<{ traineeId: string; clientId: string | null }>;
  } | null;
}): Promise<{ stagiaires: readonly string[] | null; refus: string | null }> {
  const sans = (stagiaires: readonly string[] | null) => ({ stagiaires, refus: null });
  if (f.enrollmentId !== null) return sans(f.enrollment === null ? [] : [f.enrollment.traineeId]);
  if (f.session === null || !f.session.interEntreprises) return sans(null);
  const { session } = f;
  const clientId = f.clientId ?? session.clientId;
  const fiches = await chargerFichesSurvivantes([
    clientId,
    ...session.enrollments.map((e) => e.clientId),
  ]);
  if (!fiches.ok) return { stagiaires: [], refus: fiches.motif };
  const de = (id: string | null) => (id === null ? null : fiches.de(id));
  return sans(
    inscriptionsDuClient(
      session,
      session.enrollments.map((e) => ({ ...e, clientId: de(e.clientId) })),
      de(clientId),
    ).map((i) => i.traineeId),
  );
}

export async function chargerPiecesFacturation(
  factureId: string,
): Promise<FacturePourPieces | null> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return null;
  const f = await prisma.factureFormation.findUnique({
    where: { id: factureId },
    select: {
      id: true,
      numero: true,
      statut: true,
      destinataire: true,
      destinataireNom: true,
      subrogation: true,
      avoirDeId: true,
      numeroDossierOpco: true,
      montantTtcCents: true,
      montantHtCents: true,
      montantTvaCents: true,
      paidAt: true,
      clientId: true,
      documentId: true,
      enrollmentId: true,
      enrollment: { select: { traineeId: true } },
      client: {
        select: {
          raisonSociale: true,
          contactNom: true,
          contactCivilite: true,
          contactPrenom: true,
          contactNomFamille: true,
          contactEmail: true,
          opco: true,
          opcoIdentifie: true,
        },
      },
      session: {
        select: {
          id: true,
          numero: true,
          titreSession: true,
          financementType: true,
          opcoSubrogation: true,
          interEntreprises: true,
          clientId: true,
          enrollments: { select: { traineeId: true, clientId: true } },
          documents: {
            where: { type: { in: [...TYPES_JUSTIFICATIFS] } },
            orderBy: { createdAt: "desc" },
            take: 100,
            select: {
              id: true,
              type: true,
              numero: true,
              createdAt: true,
              annuleeAt: true,
              traineeId: true,
            },
          },
        },
      },
    },
  });
  if (!f) return null;
  const { stagiaires: perimetre, refus: refusPerimetre } = await perimetreStagiaires(f);

  const document =
    f.documentId === null
      ? null
      : await prisma.documentGenere.findUnique({
          where: { id: f.documentId },
          select: { type: true, numero: true, createdAt: true },
        });

  const session =
    f.session === null
      ? null
      : {
          id: f.session.id,
          numero: f.session.numero,
          titre: f.session.titreSession,
          financementType: f.session.financementType,
          opcoSubrogation: f.session.opcoSubrogation,
        };

  return {
    id: f.id,
    numero: f.numero,
    statut: f.statut,
    destinataire: f.destinataire,
    destinataireNom: f.destinataireNom,
    subrogation: f.subrogation,
    avoirDeId: f.avoirDeId,
    numeroDossierOpco: f.numeroDossierOpco,
    montantTtcCents: f.montantTtcCents,
    montantHtCents: f.montantHtCents,
    montantTvaCents: f.montantTvaCents,
    paidAt: f.paidAt,
    clientId: f.clientId,
    document,
    session,
    circuit: session === null ? "hors_opco" : circuitPaiementSession(session),
    client: f.client
      ? {
          raisonSociale: f.client.raisonSociale,
          contactNom: f.client.contactNom,
          contactCivilite: f.client.contactCivilite,
          contactPrenom: f.client.contactPrenom,
          contactNomFamille: f.client.contactNomFamille,
          contactEmail: f.client.contactEmail,
        }
      : null,
    opcoNom: nomOpcoDuClient(f.client),
    justificatifs: selectionnerJustificatifs(
      (f.session?.documents ?? []).filter(
        (d) => perimetre === null || (d.traineeId !== null && perimetre.includes(d.traineeId)),
      ),
    ),
    perimetreStagiaires: perimetre,
    refusPerimetre,
  };
}
