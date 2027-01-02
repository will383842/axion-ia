// Fiche client FICTIVE des captures de l'espace apporteur (`scripts/apporteurs/captures-espace-v10.ts`). Outillage de
// test, comme `captures-landing.ts` : jamais le produit, qui passe par la porte unique des fiches client.
import { prisma } from "@/lib/prisma";
import { armerBacASable } from "./bac-a-sable";

export async function creerFicheClientFictive(donnees: {
  numero: string;
  raisonSociale: string;
  siren: string;
  siret: string;
}): Promise<{ id: string }> {
  if (process.env["APPORTEUR_BAC_A_SABLE"] !== "1" || !armerBacASable())
    throw new Error("APPORTEUR_BAC_A_SABLE=1 requis");
  return prisma.client.create({ data: donnees, select: { id: true } });
}
