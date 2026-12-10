"use server";

// « Bien démarrer » (lot DS-16) : les Server Actions. Chacune reçoit (apporteurId, jeton) liés au formulaire
// et revérifie le jeton AVANT toute lecture ou écriture :
//   · interrupteur éteint → 404 neutre, aucune lecture ;
//   · jeton faux, dossier non signé ou mode restreint → 404 neutre (le même qu'un dossier absent) ;
//   · l'identifiant écrit en base est celui du DOSSIER lu par le jeton, jamais un champ du formulaire (IDOR) ;
//   · l'étape et la case sont validées contre la liste fermée ; une étape automatique ne se coche pas ;
//   · écriture par `upsert` sur (apporteur, étape) : un double clic ne fait jamais deux lignes.
// Aucun « use server » n'exporte autre chose que des fonctions asynchrones.

import { notFound, redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";

import { lireDossierParLien } from "../donnees";
import { etatDeLaPage } from "../signature-regles";
import { demarrageActif } from "./interrupteur-demarrage";
import { CLE_PARCOURS_RANGE, calculerParcours, choixPermis, defEtape } from "./etapes";
import { lireCases } from "./lecture";
import { lireVuePageEquipe } from "../page-equipe-lecture";
import { ficheAUnePhotoUtilisable } from "../page-equipe-photo-espace";

/** Le dossier de CETTE personne, ou 404 neutre. */
async function dossierOu404(apporteurId: string, jeton: string) {
  if (!demarrageActif()) notFound();
  const dossier = await lireDossierParLien(String(apporteurId), String(jeton));
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();
  return dossier;
}

function retour(dossierId: string, jeton: string, requete: string, ancre: string): never {
  const base = `/apporteur/dossier/${dossierId}/${jeton}`;
  redirect(`${base}/demarrer${requete}${ancre}`);
}

/** Cocher une étape : `choix` = fait · deja · pas_pour_moi · annuler (= « Pas encore »). */
export async function cocherEtapeDemarrage(
  apporteurId: string,
  jeton: string,
  formData: FormData,
): Promise<void> {
  const dossier = await dossierOu404(apporteurId, jeton);
  const etape = String(formData.get("etape") ?? "");
  const choix = String(formData.get("choix") ?? "");
  const def = defEtape(etape);
  if (!def || def.automatique) return retour(dossier.id, jeton, "", "");

  if (choix === "annuler") {
    await prisma.apporteurDemarrageEtape.deleteMany({
      where: { apporteurId: dossier.id, etape: def.cle },
    });
  } else if (choixPermis(def.cle, choix)) {
    await prisma.apporteurDemarrageEtape.upsert({
      where: { apporteurId_etape: { apporteurId: dossier.id, etape: def.cle } },
      create: { apporteurId: dossier.id, etape: def.cle, etat: choix },
      update: { etat: choix, majLe: new Date() },
    });
  }
  return retour(dossier.id, jeton, `?ouvrir=${def.cle}`, `#et-${def.cle}`);
}

/** La question de Google Business : « Non » = « Pas pour moi » ; « Oui » ouvre seulement le pas à pas. */
export async function repondreGoogleBusiness(
  apporteurId: string,
  jeton: string,
  formData: FormData,
): Promise<void> {
  const dossier = await dossierOu404(apporteurId, jeton);
  const reponse = String(formData.get("reponse") ?? "");
  if (reponse === "non") {
    await prisma.apporteurDemarrageEtape.upsert({
      where: { apporteurId_etape: { apporteurId: dossier.id, etape: "google_business" } },
      create: { apporteurId: dossier.id, etape: "google_business", etat: "pas_pour_moi" },
      update: { etat: "pas_pour_moi", majLe: new Date() },
    });
    return retour(dossier.id, jeton, "?ouvrir=google_business", "#et-google_business");
  }
  return retour(dossier.id, jeton, "?ouvrir=google_business&google=oui", "#et-google_business");
}

/** « Ranger le parcours » : seulement quand tout est fait (revérifié ici, jamais cru du formulaire). */
export async function rangerParcoursDemarrage(apporteurId: string, jeton: string): Promise<void> {
  const dossier = await dossierOu404(apporteurId, jeton);
  const [{ cases }, vue] = await Promise.all([lireCases(dossier.id), lireVuePageEquipe(dossier)]);
  const parcours = calculerParcours({
    cases,
    photoFaite: ficheAUnePhotoUtilisable(vue),
    pageFaite: vue.slug !== null,
    range: false,
  });
  if (parcours.toutFait) {
    await prisma.apporteurDemarrageEtape.upsert({
      where: { apporteurId_etape: { apporteurId: dossier.id, etape: CLE_PARCOURS_RANGE } },
      create: { apporteurId: dossier.id, etape: CLE_PARCOURS_RANGE, etat: "fait" },
      update: { etat: "fait", majLe: new Date() },
    });
  }
  return retour(dossier.id, jeton, "", "");
}

/** « Le rouvrir » : retire la ligne de rangement ; les cases ne bougent pas. */
export async function rouvrirParcoursDemarrage(apporteurId: string, jeton: string): Promise<void> {
  const dossier = await dossierOu404(apporteurId, jeton);
  await prisma.apporteurDemarrageEtape.deleteMany({
    where: { apporteurId: dossier.id, etape: CLE_PARCOURS_RANGE },
  });
  return retour(dossier.id, jeton, "", "");
}
