"use server";
// Action de la page `/avis/donner/<id>/<jeton>` (formulaire serveur, fonctionne sans JS).
// Succès ou refus : on revient sur la même page, qui sait expliquer chaque état.

import { redirect } from "next/navigation";
import { deposerAvisInvitation } from "./depot-invitation";

export async function donnerAvisParInvitationAction(formData: FormData): Promise<void> {
  const id = String(formData.get("invitationId") ?? "");
  const jeton = String(formData.get("jeton") ?? "");
  const r = await deposerAvisInvitation(formData);
  const base = `/fr/avis/donner/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}`;
  if (r.ok) redirect(`${base}?merci=1`);
  // `utilisee`, `revoquee`… : la page relit l'état et l'explique. Sinon on revient au formulaire.
  redirect(`${base}?erreur=${encodeURIComponent(r.code)}`);
}
