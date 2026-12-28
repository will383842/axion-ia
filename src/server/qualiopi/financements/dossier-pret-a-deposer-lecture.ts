/**
 * Qualiopi — Dossier prêt à déposer (chantier OPCO A6) : lecture en base.
 *
 * Rassemble, pour UNE session, l'état réel des pièces de la demande (registre
 * des documents + devis rattaché) et l'encart de dépôt (référentiel OPCO,
 * régime de paiement, état des fonds). Requêtes bornées ; stub-aware : au
 * build, `null`.
 */

import { prisma } from "@/lib/prisma";
import { existsInR2, isR2Configured } from "@/lib/r2-storage";
import { opcoDuClient } from "./opco-referentiel";
import { motifsHorsPerimetre } from "./perimetre-entreprise-lecture";
import { regimePaiementDeSession } from "./regime-paiement-session";
import { etatFondsDuClient } from "./etat-fonds-opco-lecture";
import { bandeauEtatFonds, type Bandeau } from "./etat-fonds-opco";
import {
  PIECES_DEMANDE_OPCO,
  confirmerExemplairesSignes,
  encartDepot,
  etatPiecesDemande,
  type DocumentLu,
  type EncartDepot,
  type EtatPiece,
  type PieceEcartee,
} from "./dossier-pret-a-deposer";

export interface DossierPretADeposer {
  numeroSession: string;
  intituleFormation: string;
  raisonSociale: string | null;
  pieces: EtatPiece[];
  encart: EncartDepot;
  /** Lot A7b — bandeau d'état des fonds de l'OPCO du client (page Financement). */
  bandeau: Bandeau | null;
}

const TYPES_PIECES = [...new Set(PIECES_DEMANDE_OPCO.flatMap((p) => p.types))];
const SELECT_DOC = {
  id: true,
  type: true,
  numero: true,
  createdAt: true,
  annuleeAt: true,
  statutSignature: true,
  exemplaireSigneKey: true,
  clientId: true,
  metadata: true,
} as const;

export async function chargerDossierPretADeposer(
  sessionId: string,
): Promise<DossierPretADeposer | null> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return null;
  const s = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: {
      numero: true,
      titreSession: true,
      dateDebut: true,
      clientId: true,
      interEntreprises: true,
      client: {
        select: {
          raisonSociale: true,
          opco: true,
          opcoIdentifie: true,
          idcc: true,
          effectif: true,
        },
      },
      devis: { select: { documentGenere: { select: SELECT_DOC } } },
      documents: {
        where: { type: { in: TYPES_PIECES } },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: SELECT_DOC,
      },
    },
  });
  if (!s) return null;

  // OPCO typé (A1) d'abord ; à défaut, l'ancien texte libre s'il est un identifiant connu.
  const opco = opcoDuClient(s.client);
  const lus = [...s.documents];
  if (s.devis?.documentGenere) lus.push(s.devis.documentGenere);
  // Seules les pièces de CETTE entreprise entrent au dossier.
  const motifs = await motifsHorsPerimetre(s, lus);
  const documents: DocumentLu[] = lus.filter((_, i) => motifs[i] === null);
  const ecartees = lus.flatMap((document, i): PieceEcartee[] => {
    const motif = motifs[i];
    return motif ? [{ document, motif }] : [];
  });

  const [regime, fonds, pieces] = await Promise.all([
    regimePaiementDeSession(sessionId),
    s.client
      ? etatFondsDuClient({ opco, idcc: s.client.idcc, effectif: s.client.effectif })
      : Promise.resolve(null),
    // L'exemplaire signé est constaté au stockage : sans R2, rien n'est constatable.
    confirmerExemplairesSignes(etatPiecesDemande(documents, ecartees), (cle) =>
      isR2Configured() ? existsInR2(cle) : Promise.resolve(false),
    ),
  ]);
  const bandeau = bandeauEtatFonds(fonds);

  return {
    numeroSession: s.numero,
    intituleFormation: s.titreSession,
    raisonSociale: s.client?.raisonSociale ?? null,
    pieces,
    bandeau,
    encart: encartDepot({
      opco,
      dateDebut: s.dateDebut,
      regime: regime.regime,
      etatFonds: bandeau?.texte ?? null,
    }),
  };
}
