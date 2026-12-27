/**
 * Les gestes de « Ma liste » (lot 10-D4) : lien contrôlé, puis écriture pour l'apporteur de ce lien.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { notFound, redirect } from "next/navigation";

import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";
import {
  ajouterALaListe,
  carnetActif,
  LONGUEUR_NOM,
  LONGUEUR_NOTE,
  LONGUEUR_VILLE,
  modifierNote,
  retirerDeLaListe,
} from "@/features/apporteurs-reseau/ma-liste";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature";
import { checkRateLimit } from "@/lib/rate-limit";

import type { ReponseMaListe as Reponse } from "./MaListe";

const champ = (fd: FormData, nom: string, max = 200) => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.slice(0, max) : "";
};

/**
 * Un geste de l'apporteur sur sa liste : interrupteur, lien personnel, contrat signé et non restreint,
 * nouvel espace ouvert pour lui, jamais en emprunt. La réponse revient dans l'adresse (`?liste=`).
 */
async function geste(
  fd: FormData,
  agir: (apporteurId: string) => Promise<Reponse>,
): Promise<never> {
  if (!carnetActif()) notFound();
  const jeton = champ(fd, "jeton");
  if (jeton === JETON_EMPRUNT) notFound();
  const dossier = await lireDossierParLien(champ(fd, "id"), jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();
  if (!espaceV10Pour(dossier.id)) notFound();
  let reponse: Reponse = "indisponible";
  try {
    // Plafond technique contre l'écriture en rafale ; jamais montré comme un quota.
    const debit = await checkRateLimit(`apporteur-ma-liste:${dossier.id}`, {
      limit: 200,
      windowSec: 86_400,
      surPanne: "refuser",
    });
    if (debit.allowed) reponse = await agir(dossier.id);
  } catch (e) {
    // Le nom de l'erreur seulement : ni saisie ni identifiant.
    const nom = e instanceof Error ? e.name : "inconnue";
    Sentry.captureException(new Error(`apporteur-ma-liste : échec (${nom})`), {
      tags: { service: "apporteur-ma-liste" },
    });
  }
  redirect(`/apporteur/dossier/${dossier.id}/${jeton}/entreprises?liste=${reponse}#ma-liste`);
}

export async function ajouterLigneAction(fd: FormData): Promise<void> {
  await geste(fd, async (apporteurId) =>
    (await ajouterALaListe(apporteurId, {
      nom: champ(fd, "nom", 2 * LONGUEUR_NOM),
      ville: champ(fd, "ville", 2 * LONGUEUR_VILLE),
      note: champ(fd, "note", 2 * LONGUEUR_NOTE),
    }))
      ? "ajoutee"
      : "nom",
  );
}

export async function noterLigneAction(fd: FormData): Promise<void> {
  await geste(fd, async (apporteurId) =>
    (await modifierNote(apporteurId, champ(fd, "ligne"), champ(fd, "note", 2 * LONGUEUR_NOTE)))
      ? "notee"
      : "indisponible",
  );
}

export async function retirerLigneAction(fd: FormData): Promise<void> {
  await geste(fd, async (apporteurId) =>
    (await retirerDeLaListe(apporteurId, champ(fd, "ligne"))) ? "retiree" : "indisponible",
  );
}
