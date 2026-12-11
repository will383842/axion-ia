"use server";
// Action de la page `/avis/collaborateur/<id>/<jeton>` (formulaire serveur, fonctionne sans JS).
// Succès ou refus : retour sur la même page, qui sait expliquer chaque état.

import { redirect } from "next/navigation";
import { deposerAvisCollaborateur } from "./depot";

export async function donnerAvisCollaborateurAction(formData: FormData): Promise<void> {
  const id = String(formData.get("invitationId") ?? "");
  const jeton = String(formData.get("jeton") ?? "");
  const r = await deposerAvisCollaborateur(formData);
  const base = `/fr/avis/collaborateur/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}`;
  if (r.ok) redirect(`${base}?merci=1`);
  redirect(`${base}?erreur=${encodeURIComponent(r.code)}`);
}
