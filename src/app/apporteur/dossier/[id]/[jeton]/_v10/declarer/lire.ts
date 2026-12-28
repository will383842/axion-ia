/** Ce que « Déclarer cette entreprise » pré-remplit : lu du cookie court, filtré par l'apporteur. */

import { cookies } from "next/headers";

import { coordonneesVisibles } from "@/features/apporteurs-reseau/demandes-declarables";
import { uuidOuNull } from "@/features/apporteurs-reseau/fenetre-page";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { prisma } from "@/lib/prisma";

import type { DepuisCarnet, Prerempli } from "../../DeclarationEntreprise";
import { lireDemandesPourEspace } from "../../demandes/lecture";
import { COOKIE_DECLARER, DECLARER_DEPUIS } from "./cookie";

export interface Preremplissage {
  depuisCarnet?: DepuisCarnet;
  prerempli?: Prerempli;
}

export async function lirePreremplissage(
  apporteurId: string,
  declarer: string | undefined,
): Promise<Preremplissage | null> {
  if (declarer !== DECLARER_DEPUIS) return null;
  // Un confort : une lecture en échec laisse la feuille vide, elle ne fait pas tomber la page.
  try {
    const brut = (await cookies()).get(COOKIE_DECLARER)?.value;
    if (!brut) return null;
    const v = JSON.parse(brut) as { siret?: unknown; denomination?: unknown; demandeId?: unknown };
    const demandeId = typeof v.demandeId === "string" ? uuidOuNull(v.demandeId) : null;
    if (demandeId) {
      const prerempli = await preremplirDepuisDemande(apporteurId, demandeId);
      return prerempli ? { prerempli } : null;
    }
    if (typeof v.siret !== "string" || !/^\d{14}$/.test(v.siret)) return null;
    const denomination = typeof v.denomination === "string" ? v.denomination : "";
    return { depuisCarnet: { siret: v.siret, denomination, ville: "" } };
  } catch (e) {
    signalerErreurReseau("déclarer : préremplissage impossible", e);
    return null;
  }
}

/**
 * La demande de CET apporteur, reçue et pas encore déclarée. Les coordonnées viennent de la lecture
 * de « Demandes reçues », avec SON masque : ce qui y est caché reste caché ici, le SIRET compris
 * (`demandeId` vient du navigateur : une demande pas encore prise ne pré-remplit rien).
 */
async function preremplirDepuisDemande(
  apporteurId: string,
  demandeId: string,
): Promise<Prerempli | null> {
  const ligne = await prisma.teamMemberDemande.findFirst({
    where: { id: demandeId, apporteurId, presentationId: null, transmiseAt: { not: null } },
    select: { siret: true },
  });
  if (!ligne?.siret) return null;
  const demande = (await lireDemandesPourEspace(apporteurId, new Date())).find(
    (d) => d.id === demandeId,
  );
  if (!demande || !coordonneesVisibles(demande)) return null;
  return {
    demandeId,
    siret: ligne.siret,
    denomination: demande.entreprise ?? "",
    personneNom: demande.contactNom ?? "",
    personneEmail: demande.email ?? "",
    personneTelephone: demande.telephone ?? "",
  };
}
