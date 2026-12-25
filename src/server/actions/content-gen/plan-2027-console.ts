"use server";

/**
 * Plan 2027 piloté depuis la console : interrupteur, plafonds, article test, lecture de l'écran.
 * Les écritures sont réservées au super_admin, vérifié ICI côté serveur (jamais seulement à l'écran).
 * Une valeur hors bornes renvoie `{ ok: false, message }` et n'écrit rien. Jamais de correction muette.
 */

import { revalidatePath } from "next/cache";

import { requireAdmin, requireSuperAdminWriteRateLimited, type AdminSession } from "./_auth";
import {
  changerChaineConsole,
  changerInterrupteurPlan2027,
  changerPlafondsPlan2027,
  genererArticleTest2027,
  lireEcranPlan2027,
  type EcranPlan2027,
  type ResultatReglage,
  type SaisieRenvoyee,
} from "@/server/content-gen/plan-365/reglages-console-io";

const MESSAGE_REFUS_DROITS = "Réservé au super administrateur. Rien n'a été enregistré.";

/** Super_admin ou refus rendu en message (les autres erreurs, dont le rate-limit, remontent). */
async function superAdmin(
  actionId: string,
  limite?: { limit?: number; windowSec?: number },
): Promise<AdminSession | ResultatReglage> {
  try {
    return await requireSuperAdminWriteRateLimited(actionId, limite);
  } catch (e) {
    if (e instanceof Error && (e.message === "forbidden" || e.message === "unauthorized")) {
      return { ok: false, message: MESSAGE_REFUS_DROITS };
    }
    if (e instanceof Error && e.message.startsWith("rate_limited")) {
      return { ok: false, message: "Trop de demandes : réessayez dans une minute." };
    }
    throw e;
  }
}

function estRefus(r: AdminSession | ResultatReglage): r is ResultatReglage {
  return "ok" in r;
}

/** Un refus renvoie la saisie (texte) pour que le formulaire la garde à l'écran. */
function texte(v: FormDataEntryValue | null): string | undefined {
  return typeof v === "string" ? v : undefined;
}
function avecSaisie(r: ResultatReglage, saisie: SaisieRenvoyee): ResultatReglage {
  return r.ok ? r : { ...r, saisie };
}

function rafraichir(): void {
  revalidatePath(`/fr/${process.env["ADMIN_URL_PREFIX"] ?? "admin"}/content-gen/plan-2027`);
}

/** Lecture : tout administrateur de la console (la page applique en plus sa garde). */
export async function getEcranPlan2027(): Promise<EcranPlan2027> {
  await requireAdmin();
  return lireEcranPlan2027();
}

export async function changerInterrupteurPlan2027Action(
  _etat: ResultatReglage | null,
  formData: FormData,
): Promise<ResultatReglage> {
  const s = await superAdmin("plan2027-interrupteur");
  if (estRefus(s)) return s;
  const valeur = formData.get("allume");
  if (valeur !== "true" && valeur !== "false") {
    return { ok: false, message: "Interrupteur : valeur invalide. Rien n'a été enregistré." };
  }
  const r = await changerInterrupteurPlan2027(
    { userId: s.userId, email: s.email },
    valeur === "true",
  );
  if (r.ok) rafraichir();
  return r;
}

export async function changerPlafondsPlan2027Action(
  _etat: ResultatReglage | null,
  formData: FormData,
): Promise<ResultatReglage> {
  const saisie: { -readonly [K in keyof SaisieRenvoyee]: string } = {};
  for (const champ of ["parJour", "generation", "budgetUsd"] as const) {
    const v = texte(formData.get(champ));
    if (v !== undefined) saisie[champ] = v;
  }
  const s = await superAdmin("plan2027-plafonds");
  if (estRefus(s)) return avecSaisie(s, saisie);
  const r = await changerPlafondsPlan2027(
    { userId: s.userId, email: s.email },
    {
      parJour: formData.get("parJour"),
      generation: formData.get("generation"),
      budgetUsd: formData.get("budgetUsd"),
      origine: {
        parJour: formData.get("origineParJour"),
        generation: formData.get("origineGeneration"),
        budgetUsd: formData.get("origineBudgetUsd"),
      },
    },
  );
  if (r.ok) rafraichir();
  return avecSaisie(r, saisie);
}

export async function changerChaineAction(
  _etat: ResultatReglage | null,
  formData: FormData,
): Promise<ResultatReglage> {
  const apiTexte = texte(formData.get("contenusApiParJour"));
  const saisie: SaisieRenvoyee = apiTexte !== undefined ? { contenusApiParJour: apiTexte } : {};
  const s = await superAdmin("plan2027-chaine");
  if (estRefus(s)) return avecSaisie(s, saisie);
  const acteur = { userId: s.userId, email: s.email };
  const actif = formData.get("actif");
  const api = formData.get("contenusApiParJour");
  if (actif !== null && actif !== "true" && actif !== "false") {
    return avecSaisie(
      { ok: false, message: "Chaîne : valeur invalide. Rien n'a été enregistré." },
      saisie,
    );
  }
  const r = await changerChaineConsole(acteur, {
    ...(actif !== null ? { actif: actif === "true" } : {}),
    ...(api !== null ? { contenusApiParJour: api } : {}),
  });
  if (r.ok) rafraichir();
  return avecSaisie(r, saisie);
}

export async function genererArticleTest2027Action(
  _etat: ResultatReglage | null,
): Promise<ResultatReglage> {
  const s = await superAdmin("plan2027-essai", { limit: 3, windowSec: 600 });
  if (estRefus(s)) return s;
  const r = await genererArticleTest2027();
  if (r.ok) rafraichir();
  return r;
}
