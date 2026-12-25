"use server";
// Action de la page `/avis/donner/<id>/<jeton>` (le formulaire fonctionne aussi sans JS).
// Envoi réussi, ou lien qui ne sert plus : retour sur la page, qui relit l'état et l'explique.
// Refus corrigible : l'erreur est RENDUE avec la saisie, sans redirection, rien n'est perdu.
// Même chose si le dépôt refuse alors que l'invitation reste ouverte : la page réafficherait un formulaire vide.

import * as Sentry from "@sentry/nextjs";
import { redirect } from "next/navigation";
import {
  estCorrigible,
  etatDeRefus,
  type EtatFormulaireAvis,
} from "@/components/reviews/etat-formulaire";
import { lireInvitation } from "@/server/reviews/invitation-lecture";
import { deposerAvisInvitation } from "./depot-invitation";

/** Refus prononcés par le dépôt alors que la page, elle, juge le lien encore bon : le message à montrer. */
const REFUS_LIEN_OUVERT: Readonly<Record<string, string>> = {
  revoquee:
    "Votre avis n'a pas pu être enregistré : cette demande d'avis n'est plus d'actualité. Si vous pensez que c'est une erreur, écrivez-nous depuis notre page Contact.",
};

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
  const messageLienOuvert = r.ok ? undefined : REFUS_LIEN_OUVERT[r.code];
  if (messageLienOuvert) {
    const lecture = await lireInvitation(id, jeton, "client");
    if (lecture.ok) return etatDeRefus("erreur", messageLienOuvert, formData);
  }
  const base = `/fr/avis/donner/${encodeURIComponent(id)}/${encodeURIComponent(jeton)}`;
  redirect(r.ok ? `${base}?merci=1` : base);
}
