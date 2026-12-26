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
 * Double clic : le second envoi trouve la ligne déjà traitée PAR LA MÊME PERSONNE, dans l'état que
 * cette action produit. L'écran redit alors le résultat du premier, sans rien rejouer. Autre
 * personne, autre décision ou lecture impossible : le motif d'origine est gardé.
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

/**
 * Motifs qu'un second envoi peut recevoir à cause du premier. Parti APRÈS lui : `deja_traitee`. Parti
 * EN MÊME TEMPS, il a lu la ligne avant l'écriture du premier et bute plus loin : texte déjà changé
 * (`conflit`), article tout juste modifié (`verrou`), journal déjà écrit (`slug_modifie`).
 */
const MOTIFS_DOUBLE_ENVOI: ReadonlyArray<string> = [
  "deja_traitee",
  "conflit",
  "verrou",
  "slug_modifie",
];

/** Une panne se dit à l'écran, elle ne remplace pas la page par une erreur. Le détail va au journal. */
function panne(geste: string, e: unknown): "decision_indisponible" {
  console.error(`[seo-pilotage] ${geste} : stockage en erreur`, e);
  return "decision_indisponible";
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
  const moi = session.userId.slice(0, 80);
  let resultat: string;
  try {
    const r = await prisma.$transaction((tx) =>
      appliquerProposition(tx as unknown as TxApplication, {
        modificationId: id,
        decidePar: moi,
        maintenant: new Date(),
        killSwitchActif: arretUrgenceActif,
        conforme,
      }),
    );
    if (r.ok) {
      revaliderChemins(r.cheminsARevalider);
      resultat = "valide";
    } else {
      resultat = r.motif;
    }
  } catch (e) {
    resultat = e instanceof SlugModifieError ? "slug_modifie" : panne("valider", e);
  }
  if (
    MOTIFS_DOUBLE_ENVOI.includes(resultat) &&
    (await dejaFaitParMoi(id, "decidePar", ["appliquee", "mesuree"], moi))
  ) {
    resultat = "valide";
  }
  return retour("propositions", resultat);
}

export async function refuserPropositionSeo(formData: FormData): Promise<void> {
  const session = await requireAdminWriteRateLimited("seo-decider");
  const id = lireId(formData);
  if (!id) return retour("propositions", "introuvable");
  const moi = session.userId.slice(0, 80);
  let resultat: string;
  try {
    const r = await prisma.$transaction((tx) =>
      refuserProposition(tx as unknown as Pick<TxApplication, "seoModification">, id, moi),
    );
    const refusee = r.ok || (await dejaFaitParMoi(id, "decidePar", ["refusee"], moi));
    resultat = refusee ? "refuse" : "deja_traitee";
  } catch (e) {
    resultat = panne("refuser", e);
  }
  return retour("propositions", resultat);
}

export async function annulerEnMesureSeo(formData: FormData): Promise<void> {
  const session = await requireAdminWriteRateLimited("seo-decider");
  const id = lireId(formData);
  if (!id) return retour("en_mesure", "introuvable");
  // Comme Valider : pilotage éteint = aucune écriture sur le site, même pour un retour arrière.
  if (!pilotageSeoActif()) return retour("en_mesure", "eteint");
  let r: Awaited<ReturnType<typeof annulerModificationSeo>>;
  try {
    r = await annulerModificationSeo(id);
  } catch (e) {
    return retour("en_mesure", panne("annuler", e));
  }
  if (r.ok) revaliderChemins(r.cheminsARevalider);
  if (r.ok) return retour("en_mesure", "annule");
  const moi = session.userId.slice(0, 80);
  const parMoi =
    MOTIFS_DOUBLE_ENVOI.includes(r.motif) &&
    (await dejaFaitParMoi(id, "annulePar", ["annulee"], moi));
  return retour("en_mesure", parMoi ? "annule" : r.motif);
}
