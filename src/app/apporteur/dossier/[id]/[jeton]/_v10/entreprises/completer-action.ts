/**
 * « Compléter une entreprise » : la proposition de l'apporteur. L'identité vient du lien contrôlé, jamais
 * du formulaire ; les règles, la propriété de la présentation et le plafond du jour sont dans
 * `proposerComplement`. La réponse revient par un cookie d'une minute. Rien ne part d'ici.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { proposerComplement } from "@/features/apporteurs-reseau/completer/complements";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
import { completerActif } from "@/features/apporteurs-reseau/interrupteur-completer";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature";

import {
  COOKIE_COMPLEMENT,
  COOKIE_COMPLEMENT_SECONDES,
  TEXTES_COMPLETER as T,
  type RetourComplement,
} from "./textes-completer";

const champ = (fd: FormData, nom: string) => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.slice(0, 1000) : "";
};

export async function proposerComplementAction(fd: FormData): Promise<void> {
  if (!completerActif()) notFound();
  const jeton = champ(fd, "jeton");
  const dossier = await lireDossierParLien(champ(fd, "id"), jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();
  if (!espaceV10Pour(dossier.id)) notFound();
  const presentation = champ(fd, "presentation").slice(0, 40);
  const type = champ(fd, "type").slice(0, 20);
  const valeur = champ(fd, "valeur");

  let message: string | null;
  try {
    message = await refusActeEnEmprunt(dossier.id, jeton, "complement_entreprise");
    if (!message) {
      const r = await proposerComplement({
        apporteurId: dossier.id,
        presentationId: presentation,
        type,
        valeur,
      });
      message = r.ok ? null : r.message;
    }
  } catch (e) {
    // Le nom de l'erreur seul, jamais la valeur saisie.
    const nom = e instanceof Error ? e.name : "inconnue";
    Sentry.captureException(new Error(`apporteur-completer : échec (${nom})`), {
      tags: { service: "apporteur-completer" },
    });
    message = T.erreur;
  }

  const retour: RetourComplement = message
    ? { presentation, issue: "erreur", message, type, valeur: valeur.slice(0, 300) }
    : { presentation, issue: "envoye", message: T.envoye, type, valeur: "" };
  const page = `/apporteur/dossier/${dossier.id}/${jeton}/entreprises`;
  (await cookies()).set(COOKIE_COMPLEMENT, JSON.stringify(retour), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: page,
    maxAge: COOKIE_COMPLEMENT_SECONDES,
  });
  redirect(`${page}#completer-${encodeURIComponent(presentation)}`);
}
