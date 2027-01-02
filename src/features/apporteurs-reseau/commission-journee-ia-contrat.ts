/**
 * La commission d'UNE Journée IA au prix public, selon le contrat EN VIGUEUR de la personne : ce que la carte de
 * « La grille » montre. Lecture seule, aucun calcul propre : la grille vient de `grilleDeLaCommande` (pour une
 * entreprise déclarée et une commande signée maintenant) et le montant de `commissionJourneeIaCents`, comme le
 * calcul des commissions. Grille qui ne porte pas la Journée IA : `hors_grille`. Contrat illisible : `null`.
 */
import "server-only";

import * as Sentry from "@sentry/nextjs";

import { prisma } from "@/lib/prisma";

import { lireAvenantEnregistre } from "./avenant/depot";
import { erreurNeutre } from "./nom-erreur-neutre";
import { dateEffetAvenant } from "./regle-attribution";
import {
  commissionJourneeIaCents,
  grilleDeLaCommande,
  PRIX_REFERENCE_JOURNEE_IA_CENTS,
} from "./regles";

export type JourneeIaDuContrat =
  | {
      cents: number;
      /** Le montant vient d'un avenant, pas du contrat signé. */ parAvenant: boolean;
    }
  | "hors_grille"
  | null;

export async function commissionJourneeIaDuContrat(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<JourneeIaDuContrat> {
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { signatureApporteur: true },
    });
    if (!a) return null;
    const commande = {
      signature: a.signatureApporteur,
      declareeAt: maintenant,
      commandeSigneeAt: maintenant,
    };
    const avenant = await lireAvenantEnregistre(apporteurId);
    const grille = grilleDeLaCommande({
      ...commande,
      avenant28EffetAt: dateEffetAvenant(avenant),
    });
    if (grille === null) return null;
    if (grille === "v2") return "hors_grille";
    return {
      cents: commissionJourneeIaCents(PRIX_REFERENCE_JOURNEE_IA_CENTS, 1),
      parAvenant: grilleDeLaCommande({ ...commande, avenant28EffetAt: null }) !== "v3",
    };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "commission-journee-ia-contrat" },
    });
    return null;
  }
}
