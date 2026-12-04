"use server";
import { redirect } from "next/navigation";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { deconnecterApporteur } from "@/features/apporteurs-reseau/deconnexion";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
export async function seDeconnecterAction(fd: FormData): Promise<void> {
  const id = String(fd.get("id") ?? "").slice(0, 100);
  const jeton = String(fd.get("jeton") ?? "").slice(0, 100);
  if (id.toLowerCase() !== ID_DOSSIER_EXEMPLE) {
    const d = await lireDossierParLien(id, jeton); // null si lien faux/révoqué : on ne révèle rien
    if (d) await deconnecterApporteur(d.id, d.versionLien);
  }
  redirect("/apporteur/dossier/retrouver?deconnecte=1"); // HORS de tout try/catch (redirect lève)
}
