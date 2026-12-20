"use server";
// Fiche d'un contenu (lot L5) : enveloppes minces autour des actions EXISTANTES `approveReview` et
// `requestEdits`. Aucune logique d'écriture ici : la clé, le rôle et le préfixe sont contrôlés,
// puis l'action existante fait (et revérifie) le reste.
// Retour : redirection vers la fiche avec `?fait=…` (succès) ou `?erreur=…` (message tel quel).

import { revalidatePath, revalidateTag } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { peutEcrire } from "@/server/auth/habilitations";
import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import { approveReview, requestEdits } from "@/server/actions/content-gen/review";
import { ETIQUETTE_COMPTEURS } from "../compteurs";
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

async function idRelecture(jobId: string): Promise<string | null> {
  const ligne = await prisma.reviewQueue
    .findUnique({ where: { jobId }, select: { id: true } })
    .catch(() => null);
  return ligne?.id ?? null;
}

function rafraichir(c: Contexte): void {
  revalidatePath(c.retour);
  revalidateTag(ETIQUETTE_COMPTEURS, EXPIRATION_IMMEDIATE);
}

export async function approuverDepuisFiche(formData: FormData): Promise<void> {
  const c = await contexte(formData);
  const id = await idRelecture(c.jobId);
  if (!id)
    redirect(
      `${c.retour}?erreur=${encodeURIComponent("Aucune relecture en attente pour ce contenu.")}`,
    );
  const empreinte = String(formData.get("empreinteTexte") ?? "");
  const r = await approveReview(id, undefined, empreinte || undefined);
  rafraichir(c);
  redirect(
    r.ok ? `${c.retour}?fait=approuve` : `${c.retour}?erreur=${encodeURIComponent(r.message)}`,
  );
}

export async function demanderModificationsDepuisFiche(formData: FormData): Promise<void> {
  const c = await contexte(formData);
  const id = await idRelecture(c.jobId);
  if (!id)
    redirect(
      `${c.retour}?erreur=${encodeURIComponent("Aucune relecture en attente pour ce contenu.")}`,
    );
  const consigne = String(formData.get("consigne") ?? "");
  const r = await requestEdits(id, consigne);
  rafraichir(c);
  redirect(
    r.ok ? `${c.retour}?fait=modifications` : `${c.retour}?erreur=${encodeURIComponent(r.message)}`,
  );
}
