/**
 * « Déclarer cette entreprise » depuis Trouver, une fiche, Vérifier ou une demande reçue (EN-B11,
 * EN-B19). Lien contrôlé, puis un cookie court (`httpOnly`, borné à « Mes entreprises ») et un retour
 * sur la feuille de déclaration. Aucun SIRET ni nom dans l'adresse ; aucune écriture en base.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { siretValide } from "@/features/apporteurs-reseau/etablissement-presentation";
import { uuidOuNull } from "@/features/apporteurs-reseau/fenetre-page";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature";

import {
  COOKIE_DECLARER,
  COOKIE_DECLARER_SECONDES,
  DECLARER_DEPUIS,
  DECLARER_VIDE,
} from "./cookie";

const champ = (fd: FormData, nom: string, max: number) => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

export async function declarerDepuisAction(fd: FormData): Promise<void> {
  const jeton = champ(fd, "jeton", 100);
  const dossier = await lireDossierParLien(champ(fd, "id", 100), jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();
  if (!espaceV10Pour(dossier.id)) notFound();

  const demandeId = uuidOuNull(champ(fd, "demandeId", 36));
  const siret = champ(fd, "siret", 20).replace(/\s+/g, "");
  const valeur = demandeId
    ? { demandeId }
    : siretValide(siret)
      ? { siret, denomination: champ(fd, "denomination", 250) }
      : null;
  const page = `/apporteur/dossier/${dossier.id}/${jeton}/entreprises`;
  if (!valeur) redirect(`${page}?declarer=${DECLARER_VIDE}#declarer`);
  (await cookies()).set(COOKIE_DECLARER, JSON.stringify(valeur), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: page,
    maxAge: COOKIE_DECLARER_SECONDES,
  });
  redirect(`${page}?declarer=${DECLARER_DEPUIS}#declarer`);
}
