/**
 * « Retirer ma photo » : l'action commune à l'espace actuel et au nouvel espace (lot 1-F).
 *
 * Retirer sa photo reste TOUJOURS possible : aucune condition sur le nouvel espace, et un compteur technique en panne
 * laisse passer (le retrait est un droit de la personne et ne coûte rien à répéter).
 *
 * CONTRÔLE D'ACCÈS : identifiant et jeton viennent du formulaire et sont REVÉRIFIÉS ici (`lireDossierParLien`) :
 * on n'agit que sur la photo du dossier que le jeton ouvre. Aucun identifiant de photo ni de fiche reçu du client.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { redirect } from "next/navigation";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  retirerPhotoParLaPersonne,
  type ResultatPhotoAuto,
} from "@/server/equipe/photo-auto/circuit";

import { adresseResultat } from "./resultat-photo";

/** Idempotent : retirer une photo déjà retirée (ou absente) ne change rien. */
export async function retirerPhotoCommuneAction(fd: FormData): Promise<void> {
  const id = String(fd.get("id") ?? "").slice(0, 100);
  const jeton = String(fd.get("jeton") ?? "").slice(0, 100);
  const d =
    id === "" || id.toLowerCase() === ID_DOSSIER_EXEMPLE
      ? null
      : await lireDossierParLien(id, jeton);
  if (!d || d.restreint || etatDeLaPage(d.statut) !== "signe")
    redirect("/apporteur/dossier/retrouver");

  const base = `/apporteur/dossier/${encodeURIComponent(d.id)}/${encodeURIComponent(jeton)}`;
  const nouvelEspace = espaceV10Pour(d.id);
  // Espace actuel : retour à « Mes documents ». Nouvel espace : l'écran « Ma photo » et son résultat.
  const retour = (r: Parameters<typeof adresseResultat>[1]): string =>
    nouvelEspace
      ? adresseResultat(base, r)
      : // Valeur FERMÉE, lue par « Mes documents » : l'échec ne reste jamais silencieux.
        `${base}/documents?photo=${r.note === "emprunt" ? "emprunt" : "echec"}`;

  if (await refusActeEnEmprunt(d.id, jeton, "consentement_publication"))
    redirect(retour({ etat: "verification_indisponible", note: "emprunt" }));

  const limite = await checkRateLimit(`apporteur-photo-retrait:id:${d.id}`, {
    limit: 30,
    windowSec: 3600,
    surPanne: "laisser-passer",
  });
  if (!limite.allowed) redirect(retour({ etat: "verification_indisponible" }));

  let r: ResultatPhotoAuto;
  try {
    r = await retirerPhotoParLaPersonne({
      dossier: { id: d.id, prenom: d.prenom, nom: d.nom },
    });
  } catch (e) {
    console.error("[ds18] retrait impossible", (e as Error)?.name ?? "inconnue");
    r = { etat: "verification_indisponible", message: "" };
  }
  if (!nouvelEspace) {
    const echec = r.etat === "verification_indisponible" && r.code !== "sans_fiche";
    redirect(echec ? retour({ etat: r.etat }) : `${base}/documents`);
  }
  if (r.etat === "sans_photo") redirect(`${base}/photo`);
  if (r.code === "sans_fiche") redirect(retour({ etat: r.etat, note: "sans_fiche" }));
  redirect(retour({ etat: r.etat }));
}
