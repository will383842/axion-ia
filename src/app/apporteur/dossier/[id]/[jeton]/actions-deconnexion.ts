"use server";
import { redirect } from "next/navigation";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { deconnecterApporteur } from "@/features/apporteurs-reseau/deconnexion";
import { noterConnexionDeLaRequete } from "@/features/apporteurs-reseau/journal-connexions-requete";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";
async function couperLeLien(id: string, jeton: string): Promise<void> {
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return;
  const d = await lireDossierParLien(id, jeton); // null si lien faux/révoqué : on ne révèle rien
  if (d && (await deconnecterApporteur(d.id, d.versionLien))) {
    // Après la coupure réussie, hors de la transaction. Ne lève jamais : la sortie est la même.
    await noterConnexionDeLaRequete(d.id, "deconnexion", d.versionLien);
  }
}

/**
 * La même coupure, SANS redirection : le navigateur sort ensuite par un vrai chargement
 * (`GardeDeconnexion`). Une redirection reste dans l'application, qui garde les pages vues : « Retour »
 * les réaffichait. Jamais depuis un emprunt.
 */
export async function couperLeLienAction(fd: FormData): Promise<void> {
  const id = String(fd.get("id") ?? "").slice(0, 100);
  const jeton = String(fd.get("jeton") ?? "").slice(0, 100);
  if (jeton === JETON_EMPRUNT) return;
  await couperLeLien(id, jeton);
}

export async function seDeconnecterAction(fd: FormData): Promise<void> {
  const id = String(fd.get("id") ?? "").slice(0, 100);
  const jeton = String(fd.get("jeton") ?? "").slice(0, 100);
  // « Voir en tant que » : se déconnecter QUITTE l'emprunt de l'administrateur. Le lien personnel
  // de l'apporteur n'est JAMAIS révoqué depuis un emprunt, et rien n'entre dans son historique.
  if (jeton === JETON_EMPRUNT) {
    const { quitterEmpruntAction } = await import("@/features/apporteurs-reseau/emprunt/commandes");
    const sortie = new FormData();
    sortie.set("apporteurId", id);
    return quitterEmpruntAction(sortie);
  }
  await couperLeLien(id, jeton);
  redirect("/apporteur/dossier/retrouver?deconnecte=1"); // HORS de tout try/catch (redirect lève)
}
