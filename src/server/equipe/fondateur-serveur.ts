import "server-only";

import { prisma } from "@/lib/prisma";
import {
  CLE_CONTENU_FONDATEUR,
  contenuFondateurVide,
  lireContenuFondateur,
  type ContenuFondateur,
} from "@/lib/equipe/fondateur/champs";

/** Contenu saisi + date de dernière modification. Jamais d'exception : base absente ou stub = vide. */
export async function lireContenuFondateurServeur(): Promise<{
  contenu: ContenuFondateur;
  updatedAt: Date | null;
}> {
  try {
    const ligne = await prisma.siteSetting.findUnique({
      where: { key: CLE_CONTENU_FONDATEUR },
      select: { value: true, updatedAt: true },
    });
    if (!ligne) return { contenu: contenuFondateurVide(), updatedAt: null };
    return { contenu: lireContenuFondateur(ligne.value), updatedAt: ligne.updatedAt ?? null };
  } catch {
    return { contenu: contenuFondateurVide(), updatedAt: null };
  }
}
