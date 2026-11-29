"use server";

/**
 * Chaîne éditoriale — saisie manuelle d'une question de dirigeant (C11, R1 source n° 4).
 *
 * Fonction serveur unique : toute écriture dans la réserve passe par ici. Elle valide la
 * question (longueur, données personnelles, règles de marque), dédoublonne puis écrit une
 * ligne `ContenuBesoin` à l'état `nouveau`. Aucun modèle n'est appelé : la question est
 * enregistrée telle quelle, et reste disponible dès que la chaîne est allumée.
 *
 * Éteinte par défaut : la chaîne ne consomme rien (voir `reserve-besoins-io.ts`). La saisie,
 * elle, fonctionne dès le départ : elle ne publie rien et ne modifie aucun contenu du site.
 */

import { revalidatePath } from "next/cache";

import { prisma } from "@/lib/prisma";
import {
  ligneDepuisQuestionDirigeant,
  validerQuestionDirigeant,
} from "@/server/content-gen/chaine/reserve-besoins";
import { enregistrerBesoins } from "@/server/content-gen/chaine/reserve-besoins-io";
import { requireAdminWriteRateLimited } from "./_auth";

const CHEMIN_CONSOLE_CHAINE = "/[locale]/(admin)/[adminPrefix]/content-gen/chaine-editoriale";

export interface EntreeQuestionDirigeant {
  readonly question: string;
  readonly reference?: string;
}

export type ResultatQuestionDirigeant =
  { readonly ok: true; readonly id: string } | { readonly ok: false; readonly raison: string };

export async function ajouterQuestionDirigeant(
  entree: EntreeQuestionDirigeant,
): Promise<ResultatQuestionDirigeant> {
  await requireAdminWriteRateLimited("chaine-question-dirigeant");

  const validee = validerQuestionDirigeant(entree);
  if (!validee.ok) return { ok: false, raison: validee.raison };

  let ecriture;
  try {
    ecriture = await enregistrerBesoins(prisma, [
      ligneDepuisQuestionDirigeant(validee.valeur, new Date()),
    ]);
  } catch {
    // La lecture ou la transaction a échoué : rien n'a été écrit, on le dit sans lever.
    return { ok: false, raison: "erreur_ecriture" };
  }
  if (ecriture.inseres === 0) {
    const raison = ecriture.ignorees[0]?.raison;
    return { ok: false, raison: raison === "doublon" ? "deja_presente" : "non_inseree" };
  }

  revalidatePath(CHEMIN_CONSOLE_CHAINE, "page");
  return { ok: true, id: ecriture.ids[0]! };
}
