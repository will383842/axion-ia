"use server";
// Fiche d'un contenu (lot L5) : enveloppes minces autour des actions EXISTANTES `approveReview` et
// `requestEdits`. Aucune logique d'écriture ici : la clé, le rôle et le préfixe sont contrôlés,
// puis l'action existante fait (et revérifie) le reste.
// Une exception de l'action existante : renvoi vers la fiche avec un message neutre (rien n'est publié).
// Retour : redirection vers la fiche avec `?fait=…` (succès) ou `?erreur=…` (message tel quel).

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { peutEcrire } from "@/server/auth/habilitations";
import {
  approveReview,
  approveReviewFormeSeule,
  requestEdits,
} from "@/server/actions/content-gen/review";
import {
  MOTIF_FORME_MAX,
  MOTIF_FORME_MIN,
} from "@/server/content-gen/porte-qualite/derogation-forme";
import { rafraichirCompteurs } from "../contrat-serveur";
import { lienFiche, lireCleFiche } from "../liens";

interface Contexte {
  readonly adminPrefix: string;
  readonly cle: string;
  readonly jobId: string;
  readonly retour: string;
}

/** Contrôle commun : préfixe, clé `j-…`, rôle. Tout écart : 404 ou renvoi avec message. */
async function contexte(formData: FormData): Promise<Contexte> {
  const adminPrefix = String(formData.get("adminPrefix") ?? "");
  if (prefixeAdminAttendu() === null || adminPrefix !== prefixeAdminAttendu()) notFound();
  const cle = String(formData.get("cle") ?? "");
  const lue = lireCleFiche(cle);
  if (!lue || lue.genre !== "j") notFound();
  const retour = lienFiche(adminPrefix, cle);
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  if (!session?.user || !peutEcrire(session.user.role ?? null)) {
    redirect(`${retour}?erreur=${encodeURIComponent("Votre rôle ne permet pas d'écrire.")}`);
  }
  return { adminPrefix, cle, jobId: lue.id, retour };
}

const MESSAGE_PANNE = "Action non aboutie : rien n'est publié, réessayez.";
const CONSIGNE_MIN = 10;
const CONSIGNE_MAX = 5000;

function versErreur(retour: string, message: string): never {
  redirect(`${retour}?erreur=${encodeURIComponent(message)}`);
}

/** Id de la relecture du job, relu en base. Une panne de lecture remonte à l'appelant. */
async function idRelecture(jobId: string): Promise<string | null> {
  const ligne = await prisma.reviewQueue.findUnique({ where: { jobId }, select: { id: true } });
  return ligne?.id ?? null;
}

function rafraichir(c: Contexte): void {
  revalidatePath(c.retour);
  rafraichirCompteurs();
}

/** Lit la relecture puis lance l'action existante ; un `redirect` ne part JAMAIS du `try`. */
async function executer(
  c: Contexte,
  faire: (idRelecture: string) => Promise<{ ok: boolean; message?: string }>,
  fait: string,
): Promise<never> {
  let id: string | null;
  try {
    id = await idRelecture(c.jobId);
  } catch {
    return versErreur(c.retour, MESSAGE_PANNE);
  }
  if (!id) return versErreur(c.retour, "Aucune relecture en attente pour ce contenu.");
  let r: { ok: boolean; message?: string };
  try {
    r = await faire(id);
  } catch {
    return versErreur(c.retour, MESSAGE_PANNE);
  }
  rafraichir(c);
  if (!r.ok) return versErreur(c.retour, r.message ?? MESSAGE_PANNE);
  return redirect(`${c.retour}?fait=${fait}`);
}

export async function approuverDepuisFiche(formData: FormData): Promise<void> {
  const c = await contexte(formData);
  const empreinte = String(formData.get("empreinteTexte") ?? "");
  await executer(c, (id) => approveReview(id, undefined, empreinte || undefined), "approuve");
}

/** « Publier quand même » (retenue de forme seule) : motif de 30 à 1 000 caractères, refus lisible. */
export async function publierQuandMemeDepuisFiche(formData: FormData): Promise<void> {
  const c = await contexte(formData);
  const motif = String(formData.get("motif") ?? "").trim();
  if (motif.length < MOTIF_FORME_MIN || motif.length > MOTIF_FORME_MAX) {
    versErreur(
      c.retour,
      `Le motif est obligatoire : entre ${MOTIF_FORME_MIN} et ${MOTIF_FORME_MAX} caractères.`,
    );
  }
  const empreinte = String(formData.get("empreinteTexte") ?? "");
  await executer(c, (id) => approveReviewFormeSeule(id, motif, empreinte || undefined), "approuve");
}

export async function demanderModificationsDepuisFiche(formData: FormData): Promise<void> {
  const c = await contexte(formData);
  const consigne = String(formData.get("consigne") ?? "").trim();
  if (consigne.length < CONSIGNE_MIN || consigne.length > CONSIGNE_MAX) {
    versErreur(
      c.retour,
      `La consigne doit faire entre ${CONSIGNE_MIN} et ${CONSIGNE_MAX} caractères.`,
    );
  }
  await executer(c, (id) => requestEdits(id, consigne), "modifications");
}
