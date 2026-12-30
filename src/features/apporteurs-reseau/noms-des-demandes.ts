// Noms affichés dans la liste des changements de compte. L'appelant vérifie le rôle AVANT.
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

export async function lireNomsDesDemandes(
  ids: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  if (ids.length === 0) return new Map();
  try {
    const fiches = await prisma.apporteurReseau.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, prenom: true, nom: true },
    });
    return new Map(
      fiches.flatMap((a) => {
        const nom = [decryptPii(a.prenom), decryptPii(a.nom)].filter(Boolean).join(" ").trim();
        return nom ? [[a.id, nom] as const] : [];
      }),
    );
  } catch {
    // La liste reste utilisable sans les noms.
    return new Map();
  }
}
