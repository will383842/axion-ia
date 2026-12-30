"use server";
// Enveloppes minces de la page « À relire » (lot L2 de F156).
//
// Aucune logique nouvelle : tout le contrôle (refus sous le seuil, course entre deux relecteurs,
// texte changé depuis l'affichage) reste dans `approveReview` / `rejectReview` / `requestEdits`.
// Ces enveloppes lisent le formulaire, appellent l'action existante, rafraîchissent la page et les
// pastilles du menu (`rafraichirCompteurs`), et passent le message rendu TEL QUEL à la page par un
// petit cookie (20 s) : un formulaire sans JavaScript ne reçoit pas de valeur de retour.
// Le cookie du coup précédent est effacé au début de chaque action.
//
// ⚠️ "use server" : seuls des exports `async` sont permis ici. Les constantes sont dans `message.ts`.

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import {
  approveReview,
  approveReviewEnForcant,
  rejectReview,
  requestEdits,
} from "@/server/actions/content-gen/review";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import { rafraichirCompteurs } from "../contrat-serveur";
import { lienConsole } from "../liens";
import {
  CONSIGNE_MAX,
  CONSIGNE_MIN,
  COOKIE_MESSAGE,
  MESSAGE_ECHEC,
  MESSAGE_PART_EN_PUBLICATION,
  MESSAGE_ROLE_LECTURE,
  type MessageRelire,
} from "./message";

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

/** Début de chaque action : le message du coup précédent ne survit pas. */
async function effacerMessage(): Promise<void> {
  (await cookies()).set(COOKIE_MESSAGE, "", { maxAge: 0, path: "/" });
}

/**
 * Après un refus : amène l'utilisateur sur la fiche concernée (ancre `#fiche-<id>`), où le message
 * est affiché et prend le focus. Sans JavaScript client. Un succès ne redirige pas (la fiche part).
 */
function aller(m: MessageRelire): void {
  const prefixe = prefixeAdminAttendu();
  if (m.ok || !m.id || !prefixe) return;
  redirect(lienConsole(prefixe, "relire", undefined, `fiche-${m.id}`));
}

async function refuser(m: MessageRelire): Promise<void> {
  await poserMessage(m);
  aller(m);
}

function rafraichir(): void {
  const prefixe = prefixeAdminAttendu();
  if (prefixe) revalidatePath(lienConsole(prefixe, "relire"));
  rafraichirCompteurs();
}

async function roleEcrit(): Promise<boolean> {
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  return peutLancerCampagne(session?.user?.role);
}

/**
 * Exécute l'action existante et range son résultat. Une exception (réseau, base, validation)
 * ne s'affiche jamais brute : message propre, détail dans les journaux de l'action elle-même.
 */
async function decider(
  id: string,
  appel: () => Promise<{ ok: true; message?: string } | { ok: false; message: string }>,
  succes: string,
): Promise<void> {
  let m: MessageRelire;
  try {
    const r = await appel();
    m = r.ok
      ? { ok: true, message: r.message ?? succes, id }
      : { ok: false, message: r.message, id };
  } catch {
    m = { ok: false, message: MESSAGE_ECHEC, id };
  }
  await poserMessage(m);
  rafraichir();
  aller(m);
}

/** « Approuver » : l'empreinte du texte affiché part avec le formulaire (champ caché). */
export async function approuverDepuisConsole(formData: FormData): Promise<void> {
  await effacerMessage();
  const id = texte(formData, "id");
  if (!(await roleEcrit())) return refuser({ ok: false, message: MESSAGE_ROLE_LECTURE, id });
  const empreinte = texte(formData, "empreinteTexte");
  await decider(id, () => approveReview(id, undefined, empreinte || undefined), "Fiche approuvée.");
}

/** « Écarter » : le motif est obligatoire (contrôlé aussi par `rejectReview`). */
export async function ecarterDepuisConsole(formData: FormData): Promise<void> {
  await effacerMessage();
  const id = texte(formData, "id");
  if (!(await roleEcrit())) return refuser({ ok: false, message: MESSAGE_ROLE_LECTURE, id });
  const motif = texte(formData, "motif").trim();
  if (motif.length < 5) {
    return refuser({ ok: false, message: "Indiquez le motif (5 caractères au moins).", id });
  }
  await decider(id, () => rejectReview(id, motif), "Fiche écartée.");
}

/** « Demander des modifications » : consigne de 10 à 5 000 caractères, contrôlée ici aussi. */
export async function demanderModifsDepuisConsole(formData: FormData): Promise<void> {
  await effacerMessage();
  const id = texte(formData, "id");
  if (!(await roleEcrit())) return refuser({ ok: false, message: MESSAGE_ROLE_LECTURE, id });
  const consigne = texte(formData, "consigne").trim();
  if (consigne.length < CONSIGNE_MIN || consigne.length > CONSIGNE_MAX) {
    return refuser({
      ok: false,
      message: `La consigne doit faire entre ${CONSIGNE_MIN} et ${CONSIGNE_MAX} caractères.`,
      id,
    });
  }
  await decider(id, () => requestEdits(id, consigne), "Consigne envoyée : la fiche sera réécrite.");
}

/**
 * « Approuver quand même » (C52) : approuve et publie en ignorant la porte qualité. Le contrôle d'accès
 * est celui d'`approveReview` (+ rôle qui peut écrire, vérifié ici et dans l'action) ; le refus restant
 * (réécriture en cours, texte changé, interdit de publication) s'affiche sous la fiche.
 */
export async function approuverEnForcantDepuisConsole(formData: FormData): Promise<void> {
  await effacerMessage();
  const id = texte(formData, "id");
  if (!(await roleEcrit())) return refuser({ ok: false, message: MESSAGE_ROLE_LECTURE, id });
  const empreinte = texte(formData, "empreinteTexte");
  // « Publier quand même » (super_admin, rôle revérifié par l'action) : la case est exigée ici aussi.
  const derogation = texte(formData, "derogation") === "oui";
  if (derogation && texte(formData, "confirme") !== "oui") {
    return refuser({ ok: false, message: "Cochez la case de confirmation avant d'envoyer.", id });
  }
  const motif = texte(formData, "motifForcage");
  await decider(
    id,
    () =>
      derogation
        ? approveReviewEnForcant(id, motif, empreinte || undefined, true)
        : approveReviewEnForcant(id, motif, empreinte || undefined),
    derogation
      ? MESSAGE_PART_EN_PUBLICATION
      : "Fiche approuvée en forçant : elle part en publication.",
  );
}
