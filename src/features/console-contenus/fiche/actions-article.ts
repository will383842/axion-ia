"use server";
// Gestes sur un article publié ou retiré : enveloppes des actions EXISTANTES de `article.ts`
// (corriger le texte, retirer de Google, retirer du site, remettre en ligne). La suppression
// définitive n'est pas reprise ici.

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import {
  archiveArticle,
  demoteArticle,
  remplacerPassageHorsCorps,
  unarchiveArticle,
  updateArticle,
  type RemplacerPassageInput,
} from "@/server/actions/content-gen/article";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import { rafraichirCompteurs } from "../contrat-serveur";
import { lienFiche, lireCleFiche } from "../liens";

const PANNE = "Action non aboutie : réessayez.";
const CHANGE = "L'article a changé entre-temps : rechargez la page puis recommencez.";

const champ = (formData: FormData, nom: string): string => String(formData.get(nom) ?? "");

interface Contexte {
  readonly id: string;
  readonly retour: string;
}

/** Contrôle commun : préfixe et clé `a-…` (sinon 404), puis rôle (sinon `null`). */
async function contexte(formData: FormData): Promise<Contexte | null> {
  const prefixe = prefixeAdminAttendu();
  if (!prefixe || champ(formData, "adminPrefix") !== prefixe) notFound();
  const cle = champ(formData, "cle");
  const lue = lireCleFiche(cle);
  if (!lue || lue.genre !== "a") notFound();
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  if (!peutLancerCampagne(session?.user?.role)) return null;
  return { id: lue.id, retour: lienFiche(prefixe, cle) };
}

const REFUS_ROLE: ResultatAction = { ok: false, message: "Votre rôle ne permet pas d'écrire." };

async function executer(
  formData: FormData,
  faire: (id: string) => Promise<ResultatAction>,
  fait: string,
): Promise<ResultatAction> {
  const c = await contexte(formData);
  if (!c) return REFUS_ROLE;
  let r: ResultatAction;
  try {
    r = await faire(c.id);
  } catch {
    return { ok: false, message: PANNE };
  }
  if (!r.ok) return r;
  revalidatePath(c.retour);
  rafraichirCompteurs();
  const info = r.message ? `&info=${encodeURIComponent(r.message.slice(0, 300))}` : "";
  return redirect(`${c.retour}?fait=${fait}${info}`);
}

export async function corrigerTexteDepuisFiche(
  _etat: ResultatAction | null,
  formData: FormData,
): Promise<ResultatAction> {
  return executer(
    formData,
    async (id) => {
      // `updateArticle` remplace tous les champs : on refuse si l'article a bougé depuis l'affichage.
      const a = await prisma.article.findUnique({ where: { id }, select: { updatedAt: true } });
      if (!a || a.updatedAt.toISOString() !== champ(formData, "majVue")) {
        return { ok: false, message: CHANGE };
      }
      // Même règle que l'ancien écran : un champ facultatif vide n'est pas envoyé.
      const facultatifs = Object.fromEntries(
        (["slug", "excerpt", "metaTitle", "metaDescription"] as const)
          .map((nom) => [nom, champ(formData, nom).trim()] as const)
          .filter(([, v]) => v !== ""),
      );
      return updateArticle({
        articleId: id,
        title: champ(formData, "title"),
        body: champ(formData, "body"),
        ...facultatifs,
      });
    },
    "texte",
  );
}

export async function remplacerDepuisFiche(
  _etat: ResultatAction | null,
  formData: FormData,
): Promise<ResultatAction> {
  return executer(
    formData,
    (id) =>
      remplacerPassageHorsCorps({
        articleId: id,
        champ: champ(formData, "champ") as RemplacerPassageInput["champ"],
        avant: champ(formData, "avant"),
        apres: champ(formData, "apres"),
        majVue: champ(formData, "majVue"),
      }),
    "remplace",
  );
}

export async function retirerDeGoogleDepuisFiche(
  _etat: ResultatAction | null,
  formData: FormData,
): Promise<ResultatAction> {
  return executer(formData, demoteArticle, "horsGoogle");
}

export async function retirerDuSiteDepuisFiche(
  _etat: ResultatAction | null,
  formData: FormData,
): Promise<ResultatAction> {
  return executer(formData, archiveArticle, "retire");
}

export async function remettreEnLigneDepuisFiche(
  _etat: ResultatAction | null,
  formData: FormData,
): Promise<ResultatAction> {
  return executer(formData, unarchiveArticle, "remis");
}
