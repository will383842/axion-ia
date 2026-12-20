"use server";
// Enveloppes minces de la page « À relire » (lot L2 de F156).
//
// Aucune logique nouvelle : tout le contrôle (refus sous le seuil, course entre deux relecteurs,
// texte changé depuis l'affichage) reste dans `approveReview` / `rejectReview`. Ces enveloppes
// lisent le formulaire, appellent l'action existante, rafraîchissent la page et les pastilles du
// menu, et passent le message rendu TEL QUEL à la page par un petit cookie (20 s) : un formulaire
// sans JavaScript ne reçoit pas de valeur de retour.
//
// ⚠️ "use server" : seuls des exports `async` sont permis ici. Les constantes sont dans `message.ts`.

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { approveReview, rejectReview, requestEdits } from "@/server/actions/content-gen/review";
import { peutEcrire } from "@/server/auth/habilitations";
import { SUCCES_DEMANDE_ENVOYEE } from "@/server/content-gen/quality/demande-humaine";
import { rafraichirCompteurs } from "../contrat-serveur";
import { lienConsole } from "../liens";
import {
  CONSIGNE_MAX,
  CONSIGNE_MIN,
  COOKIE_MESSAGE,
  MESSAGE_ROLE_LECTURE,
  type MessageRelire,
} from "./message";

function texte(formData: FormData, nom: string): string {
  const v = formData.get(nom);
  return typeof v === "string" ? v : "";
}

// Le cookie ne s'efface pas au rendu (un Server Component n'écrit pas les cookies) : il expire en
// 20 s, et chaque action le REMPLACE (jamais deux messages empilés).
async function poserMessage(m: MessageRelire): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE_MESSAGE, JSON.stringify(m), {
    maxAge: 20,
    path: "/",
    httpOnly: true,
    sameSite: "lax",
  });
}

function rafraichir(): void {
  const prefixe = prefixeAdminAttendu();
  if (prefixe) revalidatePath(lienConsole(prefixe, "relire"));
  rafraichirCompteurs();
}

async function roleEcrit(): Promise<boolean> {
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  return peutEcrire(session?.user?.role ?? null);
}

/** « Approuver » : l'empreinte du texte affiché part avec le formulaire (champ caché). */
export async function approuverDepuisConsole(formData: FormData): Promise<void> {
  if (!(await roleEcrit())) {
    await poserMessage({ ok: false, message: MESSAGE_ROLE_LECTURE });
    return;
  }
  const id = texte(formData, "id");
  const empreinte = texte(formData, "empreinteTexte");
  const r = await approveReview(id, undefined, empreinte || undefined);
  await poserMessage(
    r.ok
      ? { ok: true, message: r.message ?? "Fiche approuvée." }
      : { ok: false, message: r.message },
  );
  rafraichir();
}

/** « Écarter » : le motif est obligatoire (contrôlé aussi par `rejectReview`). */
export async function ecarterDepuisConsole(formData: FormData): Promise<void> {
  if (!(await roleEcrit())) {
    await poserMessage({ ok: false, message: MESSAGE_ROLE_LECTURE });
    return;
  }
  const id = texte(formData, "id");
  const motif = texte(formData, "motif").trim();
  if (motif.length < 5) {
    await poserMessage({ ok: false, message: "Indiquez le motif (5 caractères au moins)." });
    return;
  }
  const r = await rejectReview(id, motif);
  await poserMessage(
    r.ok ? { ok: true, message: r.message ?? "Fiche écartée." } : { ok: false, message: r.message },
  );
  rafraichir();
}

/** « Demander des modifications » : consigne obligatoire, contrôlée ici côté serveur. */
export async function demanderModifsDepuisConsole(formData: FormData): Promise<void> {
  if (!(await roleEcrit())) {
    await poserMessage({ ok: false, message: MESSAGE_ROLE_LECTURE });
    return;
  }
  const id = texte(formData, "id");
  const consigne = texte(formData, "consigne").trim();
  if (consigne.length < CONSIGNE_MIN || consigne.length > CONSIGNE_MAX) {
    await poserMessage({
      ok: false,
      message: `La consigne doit faire entre ${CONSIGNE_MIN} et ${CONSIGNE_MAX} caractères.`,
    });
    return;
  }
  let message: MessageRelire;
  try {
    const r = await requestEdits(id, consigne);
    message = r.ok
      ? { ok: true, message: SUCCES_DEMANDE_ENVOYEE }
      : { ok: false, message: r.message };
  } catch {
    message = {
      ok: false,
      message: "La demande n'a pas pu être envoyée. Réessayez dans un instant.",
    };
  }
  await poserMessage(message);
  rafraichir();
}
