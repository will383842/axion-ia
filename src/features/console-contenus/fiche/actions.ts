"use server";
// Fiche d'un contenu : enveloppes minces autour des actions EXISTANTES de relecture
// (`approveReview`, `requestEdits`, `rejectReview`, `corrigerPassageRelecture`,
// `restaurerVersionPrecedente`). Aucune logique d'écriture ici : la clé, le rôle et le préfixe sont contrôlés,
// puis l'action existante fait (et revérifie) le reste.
// Une exception de l'action existante : renvoi vers la fiche avec un message neutre (rien n'est publié).
// Retour : redirection vers la fiche avec `?fait=…` (succès). Refus : `?erreur=…` pour les deux
// formulaires simples, message RENVOYÉ (saisie gardée) pour ceux de `FormulaireAvecRefus`.

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import {
  approveReview,
  rejectReview,
  requestEdits,
  restaurerVersionPrecedente,
} from "@/server/actions/content-gen/review";
import { corrigerPassageRelecture } from "@/server/actions/content-gen/corriger-passage";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import { lireIndexVersion } from "@/server/content-gen/correction/versions";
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
  if (!session?.user || !peutLancerCampagne(session.user.role)) {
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

/**
 * Comme `executer`, mais le refus REVIENT dans le formulaire (saisie gardée, `role="alert"`).
 * Le message de succès de l'action (« Il reste à corriger : … ») suit dans `?info=`.
 */
async function rendre(
  c: Contexte,
  faire: (idRelecture: string) => Promise<ResultatAction>,
  fait: string,
): Promise<ResultatAction> {
  let r: ResultatAction;
  try {
    const id = await idRelecture(c.jobId);
    if (!id) return { ok: false, message: "Aucune relecture en attente pour ce contenu." };
    r = await faire(id);
  } catch {
    return { ok: false, message: MESSAGE_PANNE };
  }
  rafraichir(c);
  if (!r.ok) return r;
  const info = r.message ? `&info=${encodeURIComponent(r.message.slice(0, 300))}` : "";
  return redirect(`${c.retour}?fait=${fait}${info}`);
}

const champ = (formData: FormData, nom: string): string => String(formData.get(nom) ?? "");

export async function corrigerDepuisFiche(
  _etat: ResultatAction | null,
  formData: FormData,
): Promise<ResultatAction> {
  const c = await contexte(formData);
  return rendre(
    c,
    (id) =>
      corrigerPassageRelecture(
        id,
        champ(formData, "ancien"),
        champ(formData, "nouveau"),
        champ(formData, "endroit") || undefined,
        champ(formData, "empreinteTexte") || undefined,
        {
          toutes: champ(formData, "toutes") === "oui",
          retirerCaches: champ(formData, "retirerCaches") === "oui",
        },
      ),
    "passage",
  );
}

export async function ecarterDepuisFiche(
  _etat: ResultatAction | null,
  formData: FormData,
): Promise<ResultatAction> {
  const c = await contexte(formData);
  const motif = champ(formData, "motif").trim();
  if (motif.length < 5) {
    return { ok: false, message: "Indiquez le motif (5 caractères au moins)." };
  }
  return rendre(c, (id) => rejectReview(id, motif), "ecarte");
}

export async function restaurerDepuisFiche(
  _etat: ResultatAction | null,
  formData: FormData,
): Promise<ResultatAction> {
  const c = await contexte(formData);
  // Champ absent ou non numérique : refus lisible, jamais 0 par défaut.
  const index = lireIndexVersion(formData.get("index"));
  if (index === null) {
    return {
      ok: false,
      message: "Aucune version choisie : rechargez la page et choisissez-en une.",
    };
  }
  return rendre(
    c,
    (id) => restaurerVersionPrecedente(id, index, champ(formData, "versionDu")),
    "version",
  );
}
