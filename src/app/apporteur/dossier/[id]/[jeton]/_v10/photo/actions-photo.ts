/**
 * Les actions de l'écran « Ma photo » (DS-18) : changer, revenir à la précédente, retirer.
 *
 * CONTRÔLE D'ACCÈS : l'identifiant et le jeton viennent du formulaire et sont REVÉRIFIÉS ici (`lireDossierParLien`) :
 * on n'agit que sur le dossier que le jeton ouvre. Jamais d'identifiant de photo ni de fiche reçu du client : une
 * personne ne peut donc viser que SA photo (pas d'IDOR). Dossier non signé, restreint ou V10 éteint : refus neutre.
 * Aucun nom, e-mail, chemin ni jeton de photo dans les journaux. Le résultat revient par l'adresse (liste fermée).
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
  changerPhotoApporteur,
  retirerPhotoParLaPersonne,
  revenirPhotoPrecedente,
  type DossierPhoto,
  type ResultatPhotoAuto,
} from "@/server/equipe/photo-auto/circuit";

import { adresseResultat } from "./resultat";

/** Au-delà, ce n'est plus une photo de profil (le navigateur la réduit avant l'envoi). */
const OCTETS_MAX = 12 * 1024 * 1024;

type Acces = { dossier: DossierPhoto; base: string; jeton: string };

/** Lien, signature, mode restreint, V10 : sinon `null` (l'action ne fait rien et ne dit rien). */
async function acces(fd: FormData): Promise<Acces | null> {
  const id = String(fd.get("id") ?? "").slice(0, 100);
  const jeton = String(fd.get("jeton") ?? "").slice(0, 100);
  if (id === "" || id.toLowerCase() === ID_DOSSIER_EXEMPLE) return null;
  const d = await lireDossierParLien(id, jeton);
  if (!d || d.restreint || etatDeLaPage(d.statut) !== "signe") return null;
  if (!espaceV10Pour(d.id)) return null;
  return {
    dossier: { id: d.id, prenom: d.prenom, nom: d.nom },
    base: `/apporteur/dossier/${encodeURIComponent(d.id)}/${encodeURIComponent(jeton)}`,
    jeton,
  };
}

/** La photo et son accord sont ceux de l'apporteur : même garde que « Ma page » (rien n'est écrit). */
async function refuserEnEmprunt(a: Acces): Promise<void> {
  if (await refusActeEnEmprunt(a.dossier.id, a.jeton, "consentement_publication"))
    redirect(adresseResultat(a.base, { etat: "verification_indisponible", note: "emprunt" }));
}

async function tropDeDemandes(dossierId: string): Promise<boolean> {
  const r = await checkRateLimit(`apporteur-photo:id:${dossierId}`, {
    limit: 30,
    windowSec: 3600,
    surPanne: "refuser",
  });
  return !r.allowed;
}

function versLeResultat(base: string, r: ResultatPhotoAuto, note?: "retour"): never {
  const etat = r.etat;
  if (etat === "sans_photo") redirect(`${base}/photo`);
  if (r.code === "sans_fiche") redirect(adresseResultat(base, { etat, note: "sans_fiche" }));
  if (r.code === "aucune_precedente")
    redirect(adresseResultat(base, { etat, note: "aucune_precedente" }));
  redirect(adresseResultat(base, { etat, motif: r.motif, note }));
}

export async function changerPhotoAction(fd: FormData): Promise<void> {
  const a = await acces(fd);
  if (!a) redirect("/apporteur/dossier/retrouver");
  await refuserEnEmprunt(a);
  // « Choisir » (galerie) et « Prendre » (appareil photo) : le fichier non vide, l'un ou l'autre.
  const fichiers = [fd.get("photo"), fd.get("photo_prise")].filter(
    (f): f is File => f instanceof File && f.size > 0,
  );
  const fichier = fichiers[0];
  if (!fichier) redirect(adresseResultat(a.base, { etat: "a_refaire" }));
  if (fichier.size > OCTETS_MAX)
    redirect(adresseResultat(a.base, { etat: "a_refaire", note: "trop_lourde" }));
  // Le limiteur technique (30 par heure, refus en cas de panne Redis) n'est PAS la limite de 3 par jour : celle-là est
  // comptée par le circuit. Quand il refuse, on dit « réessayez dans quelques minutes » (G-07), jamais « 3 fois ».
  if (await tropDeDemandes(a.dossier.id))
    redirect(adresseResultat(a.base, { etat: "verification_indisponible" }));
  const octets = Buffer.from(await fichier.arrayBuffer());
  let r: ResultatPhotoAuto;
  try {
    r = await changerPhotoApporteur({ dossier: a.dossier, octets, origine: "espace" });
  } catch (e) {
    console.error("[ds18] changement impossible", (e as Error)?.name ?? "inconnue");
    r = { etat: "verification_indisponible", message: "" };
  }
  return versLeResultat(a.base, r); // redirect lève : hors de tout try/catch
}

export async function revenirPhotoAction(fd: FormData): Promise<void> {
  const a = await acces(fd);
  if (!a) redirect("/apporteur/dossier/retrouver");
  await refuserEnEmprunt(a);
  if (await tropDeDemandes(a.dossier.id))
    redirect(adresseResultat(a.base, { etat: "verification_indisponible" }));
  let r: ResultatPhotoAuto;
  try {
    r = await revenirPhotoPrecedente({ dossier: a.dossier });
  } catch (e) {
    console.error("[ds18] retour impossible", (e as Error)?.name ?? "inconnue");
    r = { etat: "verification_indisponible", message: "" };
  }
  return versLeResultat(a.base, r, r.etat === "mise_a_jour_partout" ? "retour" : undefined);
}

/** Idempotent : retirer une photo déjà retirée (ou absente) ramène à l'écran sans rien changer. */
export async function retirerPhotoAction(fd: FormData): Promise<void> {
  const a = await acces(fd);
  if (!a) redirect("/apporteur/dossier/retrouver");
  await refuserEnEmprunt(a);
  if (await tropDeDemandes(a.dossier.id))
    redirect(adresseResultat(a.base, { etat: "verification_indisponible" }));
  let r: ResultatPhotoAuto;
  try {
    r = await retirerPhotoParLaPersonne({ dossier: a.dossier });
  } catch (e) {
    console.error("[ds18] retrait impossible", (e as Error)?.name ?? "inconnue");
    r = { etat: "verification_indisponible", message: "" };
  }
  return versLeResultat(a.base, r);
}
