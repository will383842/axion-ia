/**
 * « Demander une modification » (lot 7 « Ma page web ») : lien du dossier revérifié, page EN LIGNE seulement,
 * 3 demandes par mois et 10 minutes d'écart (tenues dans `demanderModification`). La fiche est cherchée par le dossier :
 * jamais par un identifiant du formulaire (aucune lecture ni écriture sur la page d'une autre personne).
 * Le texte de la demande n'est écrit nulle part ailleurs que dans sa ligne ; jamais dans un journal ni une adresse.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { redirect } from "next/navigation";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import { pageEquipeDemandable } from "@/features/apporteurs-reseau/page-equipe-lecture";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { demanderModification } from "@/server/equipe/modification/demander";

const txt = (fd: FormData, nom: string): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v : "";
};
const segment = (v: string): string => encodeURIComponent(v.slice(0, 200));

export async function demanderModificationAction(fd: FormData): Promise<void> {
  const id = txt(fd, "id").trim();
  const jeton = txt(fd, "jeton").trim();
  const base = `/apporteur/dossier/${segment(id)}/${segment(jeton)}/ma-page`;
  if (!id || !jeton || id.toLowerCase() === ID_DOSSIER_EXEMPLE) redirect(base);

  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || etatDeLaPage(dossier.statut) !== "signe" || dossier.restreint) redirect(base);
  if (!(await pageEquipeDemandable(dossier)) || !(await maPageV2Active())) redirect(base);

  const nature = txt(fd, "nature").trim();
  // Photo : l'aide existante (la validation de photo reste celle d'Axion-IA.com).
  if (nature === "photo") {
    redirect(`/apporteur/dossier/${segment(dossier.id)}/${segment(jeton)}/aide?sujet=page`);
  }
  const r = await demanderModification({
    apporteurId: dossier.id,
    nature,
    sections: fd.getAll("sections").filter((v): v is string => typeof v === "string"),
    texte: txt(fd, "demande"),
  });
  const retour = `/apporteur/dossier/${segment(dossier.id)}/${segment(jeton)}/ma-page/modifier`;
  if (r.ok) redirect(`${retour}?modification=lancee`);
  switch (r.motif) {
    case "pas_en_ligne":
    case "eteint":
    case "fiche_absente":
      redirect(base);
    case "demande_invalide":
      redirect(`${retour}?modification=invalide`);
    case "limite":
    case "attente":
    case "deja_en_cours":
      redirect(`${retour}?modification=${r.motif}`);
    default:
      redirect(`${retour}?modification=indisponible`);
  }
}
