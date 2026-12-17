"use server";
// « Ma page » · demandes de contact : la demande d'effacement du collaborateur (mise à l'écart + alerte,
// JAMAIS de suppression). Interrupteur `equipe.acces_demandes_contact` éteint ou lien faux ⇒ rien n'est écrit.

import { captureException } from "@sentry/nextjs";
import { redirect } from "next/navigation";

import { getClientIp } from "@/lib/client-ip";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import {
  accesDemandesContactAllume,
  demanderEffacementDemandesContact,
} from "@/server/equipe/demandes/acces-collaborateur";

const segment = (v: string): string => encodeURIComponent(v.slice(0, 200));
const txt = (fd: FormData, nom: string): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, 200) : "";
};

export async function demanderEffacementDemandesContactAction(fd: FormData): Promise<void> {
  const id = txt(fd, "id");
  const jeton = txt(fd, "jeton");
  const neutre = `/apporteur/dossier/${segment(id)}/${segment(jeton)}/ma-page`;
  if (!id || !jeton || id.toLowerCase() === ID_DOSSIER_EXEMPLE) redirect(neutre);
  if (!(await accesDemandesContactAllume())) redirect(neutre);
  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || etatDeLaPage(dossier.statut) !== "signe") redirect(neutre);
  const base = `/apporteur/dossier/${dossier.id}/${segment(jeton)}/ma-page/demandes-contact`;
  if (await refusActeEnEmprunt(dossier.id, jeton, "effacement_demandes_contact"))
    redirect(`${base}?e=emprunt`);
  let ok = false;
  try {
    const ip = await getClientIp().catch(() => null);
    ok = (await demanderEffacementDemandesContact(dossier.id, ip)) === "ecartee";
  } catch (e) {
    captureException(e);
  }
  redirect(ok ? `${base}?ok=effacement` : `${base}?e=erreur`);
}
