/**
 * Pilotage SEO — décisions de l'administrateur sur l'écran « Propositions » / « En mesure » (lot 3).
 * Trois actions de formulaire : Valider, Refuser, Annuler. Chacune revérifie le rôle (super_admin,
 * admin, editor) AVANT toute lecture. Elles n'écrivent rien elles-mêmes : elles appellent
 * `appliquerProposition`, `refuserProposition` et `annulerModificationSeo`, qui portent toutes les
 * gardes (mode, arrêt d'urgence, liste blanche, verrou 28 jours, slug, conflit).
 *
 * `decidePar` = identifiant de l'administrateur : c'est ce qui fait compter la validation pour le
 * seuil « 20 validations humaines » de P16 (`compterValidationsHumaines`).
 */
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { detecterInterdits } from "@/lib/contenu/interdits-publication";
import { prisma } from "@/lib/prisma";
import { pilotageSeoActif } from "@/server/seo-pilotage/interrupteur";
import {
  appliquerProposition,
  refuserProposition,
  SlugModifieError,
  type TxApplication,
} from "@/server/seo-pilotage/actions/appliquer";
import { requireAdminWriteRateLimited } from "./_auth";
import { annulerModificationSeo } from "./pilotage-annuler";

const ID_MAX = 60;

function lireId(formData: FormData): string | null {
  const v = formData.get("modificationId");
  return typeof v === "string" && v.length > 0 && v.length <= ID_MAX ? v : null;
}

function base(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/pilotage`;
}

/** Retour à l'écran avec le résultat en clair (le redirect lève : toujours en dernier). */
function retour(onglet: "propositions" | "en_mesure", resultat: string): never {
  return redirect(`${base()}?onglet=${onglet}&resultat=${encodeURIComponent(resultat)}`);
}

/** Arrêt d'urgence relu à l'instant de l'écriture. Lecture impossible = arrêt (jamais ouvert). */
async function arretUrgenceActif(): Promise<boolean> {
  try {
    const ligne = await prisma.contentGenConfig.findUnique({ where: { key: "kill_switch" } });
    return (ligne?.value as { active?: unknown } | null)?.active === true;
  } catch {
    return true;
  }
}

const conforme = async (texte: string): Promise<boolean> =>
  detecterInterdits(texte, { actualite: false, financementPublicAutorise: false }).length === 0;

/**
 * Double clic : le second envoi trouve la ligne déjà traitée PAR LA MÊME PERSONNE. L'écran redit
 * alors le résultat du premier au lieu de « déjà traitée ». Lecture impossible = « déjà traitée ».
 */
async function dejaFaitParMoi(
  id: string,
  qui: "decidePar" | "annulePar",
  etats: ReadonlyArray<string>,
  moi: string,
): Promise<boolean> {
  try {
    const l = await prisma.seoModification.findUnique({
      where: { id },
      select: { etat: true, decidePar: true, annulePar: true },
    });
    return !!l && etats.includes(l.etat) && l[qui] === moi;
  } catch {
    return false;
  }
}

/** Les mêmes chemins pour Valider et Annuler : la page publique (ISR 1 h) ne garde pas l'ancien texte. */
function revaliderChemins(chemins: ReadonlyArray<string>): void {
  for (const chemin of chemins) {
    if (chemin.startsWith("/")) revalidatePath(chemin);
  }
}

export async function validerPropositionSeo(formData: FormData): Promise<void> {
  const session = await requireAdminWriteRateLimited("seo-decider");
  const id = lireId(formData);
  if (!id) return retour("propositions", "introuvable");
  let resultat: string;
  try {
    const r = await prisma.$transaction((tx) =>
      appliquerProposition(tx as unknown as TxApplication, {
        modificationId: id,
        decidePar: session.userId.slice(0, 80),
        maintenant: new Date(),
        killSwitchActif: arretUrgenceActif,
        conforme,
      }),
    );
    if (r.ok) {
      revaliderChemins(r.cheminsARevalider);
      resultat = "valide";
    } else {
      const moi = session.userId.slice(0, 80);
      resultat =
        r.motif === "deja_traitee" &&
        (await dejaFaitParMoi(id, "decidePar", ["appliquee", "mesuree"], moi))
          ? "valide"
          : r.motif;
    }
  } catch (e) {
    if (!(e instanceof SlugModifieError)) throw e;
    resultat = "slug_modifie";
  }
  return retour("propositions", resultat);
}

export async function refuserPropositionSeo(formData: FormData): Promise<void> {
  const session = await requireAdminWriteRateLimited("seo-decider");
  const id = lireId(formData);
  if (!id) return retour("propositions", "introuvable");
  const r = await prisma.$transaction((tx) =>
    refuserProposition(
      tx as unknown as Pick<TxApplication, "seoModification">,
      id,
      session.userId.slice(0, 80),
    ),
  );
  const refusee =
    r.ok || (await dejaFaitParMoi(id, "decidePar", ["refusee"], session.userId.slice(0, 80)));
  return retour("propositions", refusee ? "refuse" : "deja_traitee");
}

export async function annulerEnMesureSeo(formData: FormData): Promise<void> {
  const session = await requireAdminWriteRateLimited("seo-decider");
  const id = lireId(formData);
  if (!id) return retour("en_mesure", "introuvable");
  // Comme Valider : pilotage éteint = aucune écriture sur le site, même pour un retour arrière.
  if (!pilotageSeoActif()) return retour("en_mesure", "eteint");
  const r = await annulerModificationSeo(id);
  if (r.ok) revaliderChemins(r.cheminsARevalider);
  if (r.ok) return retour("en_mesure", "annule");
  const moi = session.userId.slice(0, 80);
  const parMoi =
    r.motif === "deja_traitee" && (await dejaFaitParMoi(id, "annulePar", ["annulee"], moi));
  return retour("en_mesure", parMoi ? "annule" : r.motif);
}
