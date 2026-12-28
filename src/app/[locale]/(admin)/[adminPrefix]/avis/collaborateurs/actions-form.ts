// Adaptateurs `<form action={…}>` des avis collaborateurs : l'erreur d'une action repart dans l'URL
// de la page appelante (`?erreur=…`), comme pour les avis clients — jamais d'échec silencieux.

"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import {
  archiverAvisCollaborateurAction,
  masquerAvisCollaborateurAction,
  publierAvisCollaborateurAction,
  refuserAvisCollaborateurAction,
  repondreAvisCollaborateurAction,
} from "@/features/admin-avis-collaborateurs/actions";
import { retourApresAction } from "@/lib/reviews/publication-sans-photo";

type Resultat = { ok: boolean; error?: string; photoEcartee?: true };

const VIDE = { ok: false as const, error: "" };

async function executer(travail: () => Promise<Resultat>): Promise<void> {
  const r = await travail();
  const referer = (await headers()).get("referer");
  if (r.ok) {
    const retour = retourApresAction(referer, r.photoEcartee === true);
    if (retour !== null) redirect(retour);
    return;
  }
  const message = r.error?.trim() || "L'opération a échoué.";
  if (referer === null) throw new Error(message);
  const url = new URL(referer);
  url.searchParams.set("erreur", message);
  redirect(`${url.pathname}${url.search}`);
}

export async function publierForm(fd: FormData): Promise<void> {
  await executer(() => publierAvisCollaborateurAction(VIDE, fd));
}
export async function masquerForm(fd: FormData): Promise<void> {
  await executer(() => masquerAvisCollaborateurAction(VIDE, fd));
}
export async function refuserForm(fd: FormData): Promise<void> {
  await executer(() => refuserAvisCollaborateurAction(VIDE, fd));
}
export async function repondreForm(fd: FormData): Promise<void> {
  await executer(() => repondreAvisCollaborateurAction(VIDE, fd));
}
export async function archiverForm(fd: FormData): Promise<void> {
  await executer(() => archiverAvisCollaborateurAction(VIDE, fd));
}
