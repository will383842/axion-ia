/**
 * Onglet « Prospects » de la console Visibilité (C7c) — lecture SEULE, réservée à
 * super_admin et admin (jamais editor : les demandes de contact sont des données de personnes).
 */
"use server";

import { prisma } from "@/lib/prisma";
import { exigerAdministrateur } from "@/server/equipe-garde";
import { lireProspects, type ProspectsEcran } from "@/server/seo-pilotage/ecran/prospects";

export async function chargerProspects(): Promise<ProspectsEcran> {
  await exigerAdministrateur();
  return lireProspects({ prisma });
}
