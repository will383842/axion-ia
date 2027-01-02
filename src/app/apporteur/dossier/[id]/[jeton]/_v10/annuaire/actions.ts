/**
 * « Trouver des entreprises » (V4-06/07) : les deux formulaires. Ils ne lisent rien de l'annuaire :
 * après le contrôle du lien, ils posent la demande dans un cookie court et reviennent à l'écran, qui
 * fait la lecture (plafonds et disponibilité compris). Aucune écriture en base ICI, rien au journal.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { FILTRES_DISPONIBLES } from "@/features/apporteurs-reseau/annuaire/filtres/disponibles";
import { nafDuMetier } from "@/features/apporteurs-reseau/annuaire/filtres/metiers";
import { TAILLES } from "@/features/apporteurs-reseau/annuaire/filtres/tailles";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";

import { accesParLien } from "./acces";
import {
  ancreResultats,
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

/**
 * Comme « Vérifier » : l'équipe, dans l'espace d'un apporteur réel, n'use pas ses demandes du jour.
 * Aucun cookie posé : l'écran revient au formulaire et ne lit rien.
 */
async function refuserEnEmprunt(id: string, jeton: string, chemin: string) {
  if (await refusActeEnEmprunt(id, jeton, "declaration_entreprise"))
    redirect(`${chemin}?refus=emprunt`);
}

/** Métier et taille, seulement s'ils sont dans les listes et que les filtres sont allumés. */
function filtresChoisis(fd: FormData) {
  if (!FILTRES_DISPONIBLES) return {};
  const metier = champ(fd, "metier", 20);
  const taille = champ(fd, "taille", 20);
  return {
    ...(fd.has("ou") && { ou: champ(fd, "ou", 80).trim() }),
    ...(nafDuMetier(metier) && { metier }),
    ...(Object.hasOwn(TAILLES, taille) && { taille }),
  };
}

export async function chercherEntreprisesAction(fd: FormData): Promise<void> {
  const jeton = champ(fd, "jeton", 500);
  const dossier = await accesParLien(champ(fd, "id"), jeton);
  const chemin = cheminTrouver(dossier.id, jeton);
  await refuserEnEmprunt(dossier.id, jeton, chemin);
  const saisie = Number(champ(fd, "page")) || 1;
  const page = Number.isInteger(saisie) && saisie > 0 ? saisie : 1;
  await poser(
    COOKIE_RECHERCHE,
    ecrireRecherche({
      departement: champ(fd, "departement", 3),
      texte: champ(fd, "texte", 80).trim(),
      page,
      ...filtresChoisis(fd),
    }),
    chemin,
  );
  redirect(`${chemin}#${ancreResultats(page)}`);
}

export async function voirFicheAction(fd: FormData): Promise<void> {
  const jeton = champ(fd, "jeton", 500);
  const dossier = await accesParLien(champ(fd, "id"), jeton);
  const chemin = cheminTrouver(dossier.id, jeton);
  await refuserEnEmprunt(dossier.id, jeton, chemin);
  await poser(COOKIE_FICHE, champ(fd, "siret", 20), chemin);
  redirect(`${chemin}?vue=fiche`);
}

/** « Tout effacer » : la recherche est oubliée, la page revient comme à l'ouverture. */
export async function effacerRechercheAction(fd: FormData): Promise<void> {
  const jeton = champ(fd, "jeton", 500);
  const dossier = await accesParLien(champ(fd, "id"), jeton);
  const chemin = cheminTrouver(dossier.id, jeton);
  await refuserEnEmprunt(dossier.id, jeton, chemin);
  (await cookies()).set(COOKIE_RECHERCHE, "", { path: chemin, maxAge: 0 });
  redirect(chemin);
}
