"use server";
// Liste de titres d'une campagne « Journée IA » : créer le brouillon, corriger sa liste. Rien n'est
// lancé ni payé ici. Droits EN PREMIER (comme pour lancer), puis sous le verrou de lancement.

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { peutEcrire } from "@/server/auth/habilitations";
import { requireAdmin, type AdminSession } from "@/server/actions/content-gen/_auth";
import { createCampaignFromWizard } from "@/server/actions/content-gen/campaign-wizard";
import { traduireErreurAction } from "@/server/actions/content-gen/_roles";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import { avecVerrouLancement } from "@/server/content-gen/campaigns/lancement";
import {
  ecrireTitres,
  lireEtatTitres,
  OFFRE_JOURNEE_IA,
  poidsBlogFromTitreSeul,
} from "@/server/content-gen/campaigns/titres-campagne";
import { coutAfficheUsd } from "@/server/content-gen/shared/cout-affiche";
import { rafraichirCompteurs } from "../contrat-serveur";
import { lienConsole } from "../liens";
import { campagneDejaCreee, consommerJeton, MESSAGE_JETON_DEJA_PRIS } from "./garde-envoi";
import { garderSaisie } from "./garde-saisie";
import {
  assainirChamps,
  champsDepuisPaires,
  lireEntrees,
  planifierJourneeIA,
  type ChampsBruts,
} from "./nouvelle-pure";
import { decouperTitres, empreinteTitres, listeTropLongue } from "./titres-pure";

const REFUS_ROLE = "Votre rôle ne permet pas cette action.";
const AUCUN_TITRE = "Ajoutez au moins un titre.";
const ZONE_REINITIALISEE =
  "La zone est revenue aux sujets proposés : vérifiez-la avant d'enregistrer.";
const ID = /^[A-Za-z0-9_-]{10,64}$/;

/** Préfixe et droits : `requireAdmin` (session du journal) ET `peutEcrire`. */
async function garder(): Promise<{ prefixe: string; admin: AdminSession } | null> {
  let admin: AdminSession | null;
  try {
    admin = await requireAdmin();
  } catch {
    admin = null;
  }
  const prefixe = prefixeAdminAttendu();
  if (prefixe === null) return null;
  if (!admin || !peutEcrire(admin.role)) {
    // Sans session : aucune redirection, elle révélerait le préfixe de la console.
    if (!(await auth())?.user) return null;
    redirect(lienConsole(prefixe, "campagnes", { erreur: REFUS_ROLE }));
  }
  return { prefixe, admin };
}

const texte = (f: FormData, cle: string): string => {
  const v = f.get(cle);
  return typeof v === "string" ? v : "";
};

function versFormulaire(prefixe: string, c: ChampsBruts, erreur: string, gardee: boolean): never {
  const sur = assainirChamps(c);
  const q = new URLSearchParams({ nouvelle: "1", recap: "1" });
  for (const k of ["theme", "region", "nombre", "rythme", "debut"] as const) {
    const v = sur[k];
    if (v) q.set(k, v);
  }
  for (const f of sur.famille ?? []) q.append("famille", f);
  // La saisie ne voyage pas par l'adresse. Non gardée : le dire, pour qu'on ne valide pas la
  // mauvaise liste.
  if (gardee) q.set("saisie", "1");
  q.set("erreur", gardee ? erreur.slice(0, 300) : `${erreur.slice(0, 200)} ${ZONE_REINITIALISEE}`);
  redirect(`${lienConsole(prefixe, "campagnes")}?${q.toString()}#nouvelle`);
}

function versLancer(prefixe: string, id: string, retour: Record<string, string>): never {
  redirect(lienConsole(prefixe, "campagnes", { lancer: id, ...retour }, "lancer"));
}

export async function creerBrouillonTitres(formData: FormData): Promise<void> {
  const garde = await garder();
  if (!garde) return;
  const { prefixe, admin } = garde;
  const gardee = await garderSaisie(admin.userId, "nouvelle", texte(formData, "titres"));
  const champs = champsDepuisPaires(formData.entries());
  const maintenant = new Date();
  const lecture = lireEntrees(champs, maintenant);
  if (!lecture.ok) versFormulaire(prefixe, champs, lecture.erreurs.join(" "), gardee);
  const titres = decouperTitres(texte(formData, "titres"));
  if (titres.length === 0) versFormulaire(prefixe, champs, AUCUN_TITRE, gardee);
  const trop = listeTropLongue(titres);
  if (trop !== null) versFormulaire(prefixe, champs, trop, gardee);
  const plan = planifierJourneeIA(lecture.entrees, titres);
  if (!plan.ok) versFormulaire(prefixe, champs, plan.message, gardee);

  let erreur: string | undefined;
  let id: string | undefined;
  try {
    erreur = await avecVerrouLancement(async (tx) => {
      // Redis en panne : un brouillon (rien n'est payé) passe, le doublon reste contrôlé en base.
      const jeton = await consommerJeton(texte(formData, "jeton"));
      if (jeton === "absent" || jeton === "deja") return MESSAGE_JETON_DEJA_PRIS;
      if (await campagneDejaCreee(tx, [plan.input], maintenant)) {
        return "Une campagne du même nom et de la même date de début vient d'être créée : rien n'a été recréé. Vérifiez la liste des campagnes.";
      }
      const r = await createCampaignFromWizard({ ...plan.input, action: "draft" });
      if (!r.ok) return r.message;
      id = r.campaignId;
      return undefined;
    });
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "creerBrouillonTitres" } });
    // La création passe hors de la transaction du verrou : si elle est faite, on ouvre le brouillon.
    if (!id) erreur = traduireErreurAction(e);
  }
  revalidatePath(lienConsole(prefixe, "campagnes"));
  rafraichirCompteurs();
  if (!id) versFormulaire(prefixe, champs, erreur ?? "L'action n'a pas abouti.", gardee);
  versLancer(prefixe, id, {});
}

export async function enregistrerTitres(formData: FormData): Promise<void> {
  const garde = await garder();
  if (!garde) return;
  const { prefixe, admin } = garde;
  const id = texte(formData, "id");
  if (!ID.test(id)) {
    redirect(
      lienConsole(prefixe, "campagnes", { erreur: "Demande invalide : rien n'a été fait." }),
    );
  }
  const gardee = await garderSaisie(admin.userId, id, texte(formData, "titres"));
  const refuser = (message: string): never =>
    versLancer(
      prefixe,
      id,
      gardee
        ? { erreur: message, saisie: "1" }
        : { erreur: `${message} La zone montre à nouveau la liste enregistrée.` },
    );
  const titres = decouperTitres(texte(formData, "titres"));
  if (titres.length === 0) refuser(AUCUN_TITRE);
  const trop = listeTropLongue(titres);
  if (trop !== null) refuser(trop);

  const affichee = texte(formData, "titresEmpreinte");
  let erreur: string | null;
  try {
    erreur = await avecVerrouLancement(async (tx) => {
      const c = await tx.coverageCampaign.findUnique({
        where: { id },
        select: { status: true, archivedAt: true, contentTypeWeights: true },
      });
      if (!c) return "Cette campagne n'existe plus.";
      if (c.status !== "draft" || c.archivedAt !== null) {
        return "Les titres ne se modifient plus après le lancement.";
      }
      const etat = poidsBlogFromTitreSeul(c) ? await lireEtatTitres(id, tx) : null;
      if (!etat || etat.etat === "absente") {
        return "Cette campagne n'a pas de liste de titres : rien n'a été enregistré.";
      }
      // Une autre personne a enregistré entre-temps : sa liste n'est pas écrasée en silence.
      if (affichee && etat.etat === "ok" && affichee !== empreinteTitres(etat.liste.titres)) {
        return "La liste a été modifiée entre-temps : vérifiez-la avant d'enregistrer.";
      }
      // Total et liste dans la MÊME transaction : jamais l'un sans l'autre.
      const ecrit = await tx.coverageCampaign.updateMany({
        where: { id, status: "draft", archivedAt: null },
        data: { totalTargetCount: titres.length, estimatedCostUsd: coutAfficheUsd(titres.length) },
      });
      if (ecrit.count === 0) throw new Error("campaign_changed");
      await ecrireTitres(
        tx,
        id,
        { offre: etat.etat === "ok" ? etat.liste.offre : OFFRE_JOURNEE_IA, titres },
        admin.userId,
      );
      return null;
    });
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "enregistrerTitres" } });
    erreur = traduireErreurAction(e);
  }
  if (erreur !== null) refuser(erreur.slice(0, 300));

  await logActivity({
    session: admin,
    action: "content-gen.campaign.titres",
    targetType: "CoverageCampaign",
    targetId: id,
    changes: { nbTitres: titres.length },
  });
  revalidatePath(lienConsole(prefixe, "campagnes"));
  rafraichirCompteurs();
  versLancer(prefixe, id, {
    fait: `Titres enregistrés : ${titres.length} article${titres.length > 1 ? "s" : ""}.`,
  });
}
