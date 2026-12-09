// Lecture du dossier par les SOUS-PAGES (contrat, aide, challenge, commissions…) : un lien expiré
// mène à l'accueil du dossier (qui affiche « lien expiré » et le bouton), pas à un 404. Un jeton
// faux garde le 404 neutre (la page reçoit `null`). Rien du dossier n'est lu quand le lien a expiré.

import { redirect } from "next/navigation";

import { etatLienDossier, lireDossierParLien } from "@/features/apporteurs-reseau/donnees";

export async function lireDossierOuAccueil(id: string, jeton: string) {
  // `lireDossierParLien` rend `null` pour un lien expiré SANS lire le dossier.
  const dossier = await lireDossierParLien(id, jeton);
  if (dossier) return dossier;
  const etat = await etatLienDossier(id, jeton);
  if (typeof etat === "object" && "expire" in etat) {
    redirect(`/apporteur/dossier/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}`);
  }
  return null;
}
