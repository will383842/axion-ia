"use server";
// Enveloppe mince de « Poser les photos » : contrôle préfixe et rôle, action EXISTANTE, puis
// rafraîchissement. Seuls les articles SANS photo sont touchés : aucune photo n'est remplacée.

import { runHeroBackfill } from "@/server/actions/content-gen/hero-backfill";
import { traduireErreurAction, type ResultatAction } from "@/server/actions/content-gen/_roles";
import { rafraichirReglage, refusAcces } from "../sources/commun";

function refus(erreur: string): ResultatAction {
  return {
    ok: false,
    message: erreur.startsWith("UNSPLASH_ACCESS_KEY")
      ? "La banque de photos Unsplash n’est pas branchée sur le serveur."
      : traduireErreurAction(new Error(erreur)),
  };
}

const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? "s" : ""}`;

export async function poserPhotos(): Promise<ResultatAction> {
  const interdit = await refusAcces();
  if (interdit) return interdit;
  const r = await runHeroBackfill({ replaceBank: false }).catch((e: unknown) => ({
    error: e instanceof Error ? e.message : "",
  }));
  if ("error" in r) return refus(r.error);
  rafraichirReglage("photos");
  return {
    ok: true,
    message:
      `${pluriel(r.updated, "article")} avec une nouvelle photo, ${r.skipped} sans photo trouvée. ` +
      `Il en reste ${r.remaining} sans photo.`,
  };
}
