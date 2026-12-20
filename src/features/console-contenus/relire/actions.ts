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
import { revalidatePath, revalidateTag } from "next/cache";
import { auth } from "@/auth";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import { approveReview, rejectReview } from "@/server/actions/content-gen/review";
import { peutEcrire } from "@/server/auth/habilitations";
import { ETIQUETTE_COMPTEURS } from "../compteurs";
import { lienConsole } from "../liens";
import { COOKIE_MESSAGE, MESSAGE_ROLE_LECTURE, type MessageRelire } from "./message";

function texte(formData: FormData, nom: string): string {
  const v = formData.get(nom);
  return typeof v === "string" ? v : "";
}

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
  revalidateTag(ETIQUETTE_COMPTEURS, EXPIRATION_IMMEDIATE);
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
