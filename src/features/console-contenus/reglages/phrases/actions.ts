"use server";
// Enveloppes minces de la page Phrases interdites : contrôle préfixe et rôle, actions EXISTANTES,
// puis rafraîchissement. Les refus LEVÉS sont rendus en phrase française.

import {
  createBannedPhrase,
  deleteBannedPhrase,
  toggleBannedPhrase,
} from "@/server/actions/content-gen/banned-phrases";
import { refusDeSaisie } from "@/server/actions/content-gen/_refus-saisie";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import { rafraichirReglage, refusAcces } from "../sources/commun";

export async function ajouterPhrase(
  _etat: ResultatAction | null,
  form: FormData,
): Promise<ResultatAction> {
  const interdit = await refusAcces();
  if (interdit) return interdit;
  try {
    await createBannedPhrase({
      pattern: String(form.get("pattern") ?? ""),
      // Tout choix inconnu avertit seulement : jamais de blocage par accident.
      severity: form.get("severity") === "block" ? "block" : "warn",
    });
  } catch (e) {
    const doublon = (e as { code?: unknown }).code === "P2002";
    return {
      ok: false,
      message: doublon ? "Cette expression est déjà dans la liste." : refusDeSaisie(e),
    };
  }
  rafraichirReglage("phrases");
  return { ok: true, message: "Phrase ajoutée." };
}

async function agir(geste: () => Promise<ResultatAction>): Promise<ResultatAction> {
  const interdit = await refusAcces();
  if (interdit) return interdit;
  try {
    const r = await geste();
    if (!r.ok) return r;
  } catch (e) {
    return { ok: false, message: refusDeSaisie(e) };
  }
  rafraichirReglage("phrases");
  return { ok: true };
}

export async function basculerPhrase(
  _etat: ResultatAction | null,
  form: FormData,
): Promise<ResultatAction> {
  return agir(() =>
    toggleBannedPhrase(String(form.get("id") ?? ""), form.get("isActive") === "true"),
  );
}

export async function supprimerPhrase(
  _etat: ResultatAction | null,
  form: FormData,
): Promise<ResultatAction> {
  return agir(() => deleteBannedPhrase(String(form.get("id") ?? "")));
}
