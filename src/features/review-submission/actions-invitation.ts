"use server";
// Action de la page `/avis/donner/<id>/<jeton>` (le formulaire fonctionne aussi sans JS).
// Envoi réussi, ou lien qui ne sert plus : retour sur la page, qui relit l'état et l'explique.
// Refus corrigible : l'erreur est RENDUE avec la saisie, sans redirection, rien n'est perdu.

import * as Sentry from "@sentry/nextjs";
import { redirect } from "next/navigation";
import {
  estCorrigible,
  etatDeRefus,
  type EtatFormulaireAvis,
} from "@/components/reviews/etat-formulaire";
import { deposerAvisInvitation } from "./depot-invitation";

export async function donnerAvisParInvitationAction(
  _etat: EtatFormulaireAvis,
  formData: FormData,
): Promise<EtatFormulaireAvis> {
  const id = String(formData.get("invitationId") ?? "");
  const jeton = String(formData.get("jeton") ?? "");
  const r = await deposerAvisInvitation(formData).catch((e: unknown) => {
    // Panne inattendue (base coupée en cours d'envoi) : la personne garde ce qu'elle a écrit.
    Sentry.captureException(e, { tags: { action: "donnerAvisParInvitationAction" } });
    return {
      ok: false as const,
      code: "erreur" as const,
      message: "Une erreur est survenue. Réessayez.",
    };
  });
  if (!r.ok && estCorrigible(r.code)) return etatDeRefus(r.code, r.message, formData);
  const base = `/fr/avis/donner/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}`;
  redirect(r.ok ? `${base}?merci=1` : base);
}
