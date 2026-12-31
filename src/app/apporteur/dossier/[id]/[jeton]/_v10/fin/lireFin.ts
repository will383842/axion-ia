// Ce que l'écran « Contrat terminé » affiche : la date de fin, le prochain versement et l'attente
// d'une attestation. Le versement est CELUI de l'accueil et de « Mes commissions » (`prochainVersement`) :
// aucun second calcul, et rien n'est annoncé pendant un changement de compte.
import { lireEspaceCommissions } from "@/features/apporteurs-reseau/espace-commissions";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import { prisma } from "@/lib/prisma";

import { ACCUEIL } from "../../_vues/textes-accueil";
import { piecesADeposer } from "../commissions/pieces-attendues";
import {
  argentEnAttente,
  duEnPreparation,
  prochainVersement,
  virementsParEcheance,
} from "../commissions/prochain-versement";
import { dateAffichable, echeancePassee } from "../textes-v10/commissions";
import { TEXTES_VERSEMENTS_V10 } from "../textes-v10/versements";
import { TEXTES_ACCUEIL_V10 } from "../textes-v10/accueil";

export type VersementFin =
  | { genre: "phrase"; phrase: string }
  | {
      genre: "montant";
      /** Déjà formaté, sans « HT » ; `null` : montant en vérification. */
      montant: string | null;
      /** Une date à montrer en feuille de calendrier, sinon la phrase `quand`. */
      date: Date | null;
      quand: string;
    };

export interface FaitsFin {
  readonly resilieLe: Date | null;
  readonly versement: VersementFin | null;
  /** Des commissions attendent l'attestation : à déposer, ou déjà reçue et en cours de vérification. */
  readonly attestation: "attendue" | "recue" | null;
}

const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;

const signaler =
  <T>(quoi: string, repli: T) =>
  (err: unknown): T => {
    signalerErreurReseau(`contrat terminé : ${quoi}`, err);
    return repli;
  };

async function lireVersement(dossier: DossierVue, maintenant: Date): Promise<VersementFin | null> {
  if (!mesCommissionsActive()) return null;
  const vue = await lireEspaceCommissions(
    { id: dossier.id, regimeTva: dossier.regimeTva },
    maintenant,
  ).catch(signaler("virements illisibles", null));
  if (vue === null) return { genre: "phrase", phrase: ACCUEIL.virementIndisponible };
  if (vue.virementsGeles && argentEnAttente(vue))
    return { genre: "phrase", phrase: TEXTES_VERSEMENTS_V10.gel[vue.virementsGeles] };
  // LE calcul de l'accueil et de « Mes commissions » : jamais un second.
  const prochain = prochainVersement(vue, maintenant);
  // Commission née, facture pas encore faite : le montant dû, sans date.
  const du = vue.virementsIndisponibles ? null : duEnPreparation(vue);
  if (prochain === null && du !== null)
    return {
      genre: "montant",
      montant: euros(du),
      date: null,
      quand: TEXTES_ACCUEIL_V10.duFactureEnPreparation,
    };
  if (prochain === null)
    return {
      genre: "phrase",
      phrase: vue.virementsIndisponibles ? ACCUEIL.virementIndisponible : ACCUEIL.aucunVirement,
    };
  // La feuille de calendrier : seulement pour une date ferme de la pièce, jamais pour le total du mois.
  const piece = vue.versementMensuel?.prochain ? undefined : virementsParEcheance(vue)[0];
  const max = !piece || piece.prime ? null : dateAffichable(piece.echeanceLe, piece.factureLe);
  return {
    genre: "montant",
    montant: prochain.htCents === null ? null : euros(prochain.htCents),
    date: max && !echeancePassee(max, maintenant) ? max : null,
    quand: prochain.quand,
  };
}

/** Des commissions attendent des pièces : l'attestation manque, ou elle est reçue et nous vérifions. */
function attestationDe(dossier: DossierVue, maintenant: Date): FaitsFin["attestation"] {
  if (dossier.pieces.some((p) => p.type === "vigilance" && p.statut === "deposee")) return "recue";
  const manquantes = piecesADeposer(dossier.pieces, maintenant);
  if (manquantes.includes("vigilance")) return "attendue";
  return manquantes.length === 0 ? "recue" : null;
}

export async function lireFin(dossier: DossierVue, maintenant = new Date()): Promise<FaitsFin> {
  const [fiche, versement, enAttente] = await Promise.all([
    // `then` : même une erreur levée tout de suite est rattrapée.
    Promise.resolve()
      .then(() =>
        prisma.apporteurReseau.findUnique({
          where: { id: dossier.id },
          select: { resilieAt: true },
        }),
      )
      .catch(signaler("date de fin illisible", null)),
    lireVersement(dossier, maintenant),
    Promise.resolve()
      .then(() =>
        prisma.commissionApporteur.count({
          where: { apporteurId: dossier.id, statut: "en_attente_vigilance" },
        }),
      )
      .catch(signaler("attente d'attestation illisible", 0)),
  ]);
  return {
    resilieLe: fiche?.resilieAt ?? null,
    versement,
    attestation: enAttente === 0 ? null : attestationDe(dossier, maintenant),
  };
}
