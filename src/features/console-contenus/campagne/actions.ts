"use server";
// Gestes de la fiche d'une campagne : enveloppes minces autour des actions EXISTANTES. Aucune
// écriture ici : préfixe et rôle sont contrôlés, l'action existante fait (et revérifie) le reste,
// puis on revient sur la fiche avec `?fait=` ou `?erreur=`.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import {
  archiveCampaign,
  cancelCampaign,
  deleteCampaignPermanently,
  incrementCampaignTarget,
  scheduleCampaign,
  unarchiveCampaign,
  type CancelCampaignMode,
} from "@/server/actions/content-gen/coverage";
import { traduireErreurAction } from "@/server/actions/content-gen/_roles";
import { lireReponseConfirmation } from "@/server/content-gen/campaigns/confirmation-depense";
import { peutLancerCampagne } from "../campagnes/droit-lancer";
import { rafraichirCompteurs } from "../contrat-serveur";
import { aujourdhuiParis, minuitParisEnUtc } from "../dates-paris";
import { lienCampagne, lienConsole } from "../liens";

interface Contexte {
  readonly prefixe: string;
  readonly id: string;
}

/** `null` : appel refusé, sans redirection (elle révélerait le préfixe de la console). */
async function contexte(formData: FormData): Promise<Contexte | null> {
  const prefixe = prefixeAdminAttendu();
  if (prefixe === null) return null;
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  if (!peutLancerCampagne(session?.user?.role)) return null;
  const id = formData.get("id");
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
  return { prefixe, id };
}

function rafraichir(c: Contexte): void {
  revalidatePath(lienCampagne(c.prefixe, c.id));
  revalidatePath(lienConsole(c.prefixe, "campagnes"));
  rafraichirCompteurs();
}

/** Revient sur la fiche : un `redirect` ne part jamais d'un `try`. */
function revenir(c: Contexte, query: Record<string, string | number | undefined>): never {
  rafraichir(c);
  redirect(lienCampagne(c.prefixe, c.id, query));
}

async function annuler(formData: FormData, mode: CancelCampaignMode, fait: string): Promise<void> {
  const c = await contexte(formData);
  if (!c) return;
  let erreur: string | undefined;
  try {
    const r = await cancelCampaign(c.id, mode);
    if (r.ok === false) erreur = r.message ?? "Annulation refusée.";
  } catch (e) {
    erreur = traduireErreurAction(e);
  }
  revenir(c, erreur ? { erreur: erreur.slice(0, 300) } : { fait });
}

export async function arreterCampagne(formData: FormData): Promise<void> {
  await annuler(formData, "running_only", "Campagne arrêtée. Les textes écrits restent.");
}

export async function toutAnnulerCampagne(formData: FormData): Promise<void> {
  await annuler(formData, "all", "Tout est annulé. Les articles publiés restent.");
}

async function ranger(
  formData: FormData,
  action: (id: string) => Promise<void>,
  fait: string,
): Promise<void> {
  const c = await contexte(formData);
  if (!c) return;
  let erreur: string | undefined;
  try {
    await action(c.id);
  } catch (e) {
    erreur = traduireErreurAction(e);
  }
  revenir(c, erreur ? { erreur } : { fait });
}

export async function archiverCampagne(formData: FormData): Promise<void> {
  await ranger(formData, archiveCampaign, "Campagne archivée.");
}

export async function desarchiverCampagne(formData: FormData): Promise<void> {
  await ranger(formData, unarchiveCampaign, "Campagne désarchivée.");
}

export async function supprimerCampagne(formData: FormData): Promise<void> {
  const c = await contexte(formData);
  if (!c) return;
  let erreur: string | undefined;
  try {
    // Le refus de l'éditeur est rendu par l'action elle-même.
    const r = await deleteCampaignPermanently(c.id);
    if (!r.ok) erreur = r.message;
  } catch (e) {
    erreur = traduireErreurAction(e);
  }
  if (erreur) revenir(c, { erreur: erreur.slice(0, 300) });
  rafraichir(c);
  redirect(lienConsole(c.prefixe, "campagnes", { fait: "Campagne supprimée." }));
}

export async function ajouterArticles(formData: FormData): Promise<void> {
  const c = await contexte(formData);
  if (!c) return;
  const delta = Number(formData.get("delta"));
  let erreur: string | undefined;
  try {
    const r = await incrementCampaignTarget(c.id, delta, lireReponseConfirmation(formData));
    if (!r.ok) erreur = r.message;
  } catch (e) {
    erreur = traduireErreurAction(e);
  }
  // Après un refus, les montants du moment sont relus. Après un succès, la demande sort de
  // l'adresse : le même ajout ne se renvoie pas.
  revenir(c, erreur ? { ajouter: delta, erreur: erreur.slice(0, 300) } : { ajoute: delta });
}

export async function changerDateDebut(formData: FormData): Promise<void> {
  const c = await contexte(formData);
  if (!c) return;
  const jour = String(formData.get("date") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || !(jour > aujourdhuiParis(new Date()))) {
    revenir(c, { erreur: "Choisissez un jour à venir. Rien n'a été changé." });
  }
  // Seule une campagne programmée change de date : sur un brouillon, la date le programmerait.
  let programmee = false;
  try {
    const campagne = await prisma.coverageCampaign.findUnique({
      where: { id: c.id },
      select: { status: true, archivedAt: true },
    });
    programmee = campagne?.status === "scheduled" && campagne.archivedAt === null;
  } catch (e) {
    revenir(c, { erreur: traduireErreurAction(e).slice(0, 300) });
  }
  if (!programmee) {
    revenir(c, { erreur: "Cette campagne n'est pas programmée. Rien n'a été changé." });
  }
  let erreur: string | undefined;
  try {
    const r = await scheduleCampaign(
      c.id,
      minuitParisEnUtc(jour),
      lireReponseConfirmation(formData),
    );
    if (!r.ok) erreur = r.message;
  } catch (e) {
    erreur = traduireErreurAction(e);
  }
  // Dépense à confirmer : retour sur la confirmation de la même date.
  revenir(c, erreur ? { date: jour, erreur: erreur.slice(0, 300) } : { fait: "Date enregistrée." });
}
