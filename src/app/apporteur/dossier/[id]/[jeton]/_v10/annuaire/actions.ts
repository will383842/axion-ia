/**
 * « Trouver des entreprises » (V4-06/07) : les deux formulaires. Ils ne lisent rien de l'annuaire :
 * après le contrôle du lien, ils posent la demande dans un cookie court et reviennent à l'écran, qui
 * fait la lecture (plafonds et disponibilité compris). Aucune écriture en base, rien au journal.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { accesParLien } from "./acces";
import {
  cheminTrouver,
  COOKIE_ANNUAIRE_SECONDES,
  COOKIE_FICHE,
  COOKIE_RECHERCHE,
  ecrireRecherche,
} from "./demande";

const champ = (fd: FormData, nom: string, max = 100) => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.slice(0, max) : "";
};

async function poser(nom: string, valeur: string, chemin: string) {
  (await cookies()).set(nom, valeur, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: chemin,
    maxAge: COOKIE_ANNUAIRE_SECONDES,
  });
}

export async function chercherEntreprisesAction(fd: FormData): Promise<void> {
  const jeton = champ(fd, "jeton", 500);
  const dossier = await accesParLien(champ(fd, "id"), jeton);
  const chemin = cheminTrouver(dossier.id, jeton);
  const page = Number(champ(fd, "page")) || 1;
  await poser(
    COOKIE_RECHERCHE,
    ecrireRecherche({
      departement: champ(fd, "departement", 3),
      texte: champ(fd, "texte", 80).trim(),
      page: Number.isInteger(page) && page > 0 ? page : 1,
    }),
    chemin,
  );
  redirect(`${chemin}#resultats`);
}

export async function voirFicheAction(fd: FormData): Promise<void> {
  const jeton = champ(fd, "jeton", 500);
  const dossier = await accesParLien(champ(fd, "id"), jeton);
  const chemin = cheminTrouver(dossier.id, jeton);
  await poser(COOKIE_FICHE, champ(fd, "siret", 20), chemin);
  redirect(`${chemin}?vue=fiche`);
}
