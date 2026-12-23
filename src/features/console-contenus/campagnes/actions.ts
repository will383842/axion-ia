"use server";
// Enveloppes minces autour des actions existantes `pauseCampaign` / `resumeCampaign`
// (lot L4 de F156). Aucune logique d'écriture nouvelle : on contrôle le rôle, on appelle
// l'action, on rafraîchit, puis on revient sur la page. Un refus ou une erreur revient
// dans `?erreur=` et la page l'affiche (rien n'est jeté en silence).

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { peutEcrire } from "@/server/auth/habilitations";
import {
  launchCampaign,
  pauseCampaign,
  resumeCampaign,
} from "@/server/actions/content-gen/coverage";
import { createCampaignFromWizard } from "@/server/actions/content-gen/campaign-wizard";
import { traduireErreurAction } from "@/server/actions/content-gen/_roles";
import { rafraichirCompteurs } from "../contrat-serveur";
import { lienCampagneAxion, lienConsole } from "../liens";
import { lireContexteNouvelle } from "./lire-nouvelle";
import {
  assainirChamps,
  champsDepuisPaires,
  lireEntrees,
  planifierNouvelle,
  refusBudget,
  rythmeSimultaneDuPlan,
  type ChampsBruts,
  type EntreesNouvelle,
  type Plan,
} from "./nouvelle-pure";

type Retour = { ok: boolean; message?: string };

async function appliquer(
  formData: FormData,
  action: (id: string) => Promise<Retour>,
): Promise<void> {
  const prefixe = prefixeAdminAttendu();
  if (prefixe === null) return;
  const page = lienConsole(prefixe, "campagnes");
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  if (!peutEcrire(session?.user?.role ?? null)) {
    redirect(
      lienConsole(prefixe, "campagnes", { erreur: "Votre rôle ne permet pas cette action." }),
    );
  }
  const id = formData.get("id");
  if (typeof id !== "string" || id === "") return;
  let erreur: string | undefined;
  try {
    const r = await action(id);
    if (!r.ok) erreur = r.message ?? "L'action n'a pas abouti.";
  } catch (e) {
    erreur = traduireErreurAction(e);
  }
  revalidatePath(page);
  rafraichirCompteurs();
  redirect(erreur ? lienConsole(prefixe, "campagnes", { erreur: erreur.slice(0, 300) }) : page);
}

export async function mettreEnPause(formData: FormData): Promise<void> {
  await appliquer(formData, pauseCampaign);
}

export async function reprendre(formData: FormData): Promise<void> {
  await appliquer(formData, resumeCampaign);
}

// ─── Nouvelle campagne (F159) ────────────────────────────────────────────────
// Trois boutons du récapitulatif : lancer, garder en brouillon, affiner dans l'assistant complet.
// L'action RECALCULE tout à partir des 5 champs (thème, familles, nombre, rythme, début) : aucune
// valeur du récapitulatif n'est crue. Les deux campagnes (Guides + Villes) sont d'abord créées en
// BROUILLON (aucune dépense) ; seulement si les deux existent, chacune est lancée.

type ModeNouvelle = "lancer" | "brouillon" | "affiner";

const DUREE_JETON_S = 600;
const FENETRE_DOUBLON_MS = 10 * 60_000;

/**
 * Consomme le jeton du récapitulatif (Redis SET NX, 10 min) : un second envoi du même récapitulatif
 * (double clic, rechargement, « Affiner » répété) est refusé. Redis en panne : refus en mode
 * « lancer », le contrôle de doublon en base suffit pour un brouillon.
 */
async function consommerJeton(
  jeton: string | undefined,
): Promise<"ok" | "absent" | "deja" | "panne"> {
  if (jeton === undefined || !/^[A-Za-z0-9-]{16,64}$/.test(jeton)) return "absent";
  try {
    const r = await redis.set(`f159:jeton:${jeton}`, "1", "EX", DUREE_JETON_S, "NX");
    return r === "OK" ? "ok" : "deja";
  } catch {
    // Redis en panne : un lancement est refusé (jamais deux fois la dépense) ; un brouillon passe.
    return "panne";
  }
}

function versFormulaire(prefixe: string, c: ChampsBruts, erreur: string, recap = false): never {
  // Valeurs recopiées dans l'URL : bornées et revalidées par liste blanche (jamais le brut).
  const sur = assainirChamps(c);
  const q = new URLSearchParams({ nouvelle: "1" });
  if (recap) q.set("recap", "1");
  for (const k of ["theme", "region", "nombre", "rythme", "debut"] as const) {
    const v = sur[k];
    if (v) q.set(k, v);
  }
  for (const f of sur.famille ?? []) q.append("famille", f);
  q.set("erreur", erreur.slice(0, 300));
  redirect(`${lienConsole(prefixe, "campagnes")}?${q.toString()}#nouvelle`);
}

/** Vrai si une campagne de même nom et même début, brouillon/programmée/en cours, date de moins de 10 min. */
async function campagneDejaCreee(
  db: Pick<typeof prisma, "coverageCampaign">,
  inputs: ReadonlyArray<{ name: string; startDate?: string | undefined }>,
  maintenant: Date,
): Promise<boolean> {
  const depuis = new Date(maintenant.getTime() - FENETRE_DOUBLON_MS);
  for (const i of inputs) {
    const trouvee = await db.coverageCampaign.findFirst({
      where: {
        name: i.name,
        ...(i.startDate ? { startDate: new Date(i.startDate) } : {}),
        status: { in: ["draft", "scheduled", "running"] },
        createdAt: { gte: depuis },
      },
      select: { id: true },
    });
    if (trouvee) return true;
  }
  return false;
}

interface SortieEcriture {
  erreur?: string | undefined;
  message?: string | undefined;
  ouvrir?: string | undefined;
}

/** Tout ce qui écrit : sous le verrou global de `creerNouvelle`. */
async function ecrireNouvelle(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  entrees: EntreesNouvelle,
  planVu: Extract<Plan, { ok: true }>,
  mode: ModeNouvelle,
  jeton: string | undefined,
  prefixe: string,
  maintenant: Date,
  ecrites: string[],
): Promise<SortieEcriture> {
  // Contexte relu SOUS le verrou, dans la transaction : un lancement concurrent a pu consommer le
  // reste du plafond ou du budget depuis le plan montré. Le plan est refait ; s'il est refusé, ou si
  // le rythme réel n'est plus celui que l'écran a montré, on ne crée rien.
  const ctxFrais = await lireContexteNouvelle(maintenant, tx);
  const plan = planifierNouvelle(entrees, ctxFrais, { lancer: mode === "lancer" });
  if (!plan.ok) return { erreur: plan.message };
  if (plan.recap.rythmeReel !== planVu.recap.rythmeReel) {
    return { erreur: "Les chiffres ont changé, vérifiez le récapitulatif." };
  }
  const etatJeton = await consommerJeton(jeton);
  if (etatJeton === "panne" && mode === "lancer") {
    return { erreur: "Service momentané indisponible, réessayez." };
  }
  if (etatJeton === "absent" || etatJeton === "deja") {
    return {
      erreur:
        "Ce récapitulatif a déjà été envoyé (ou a expiré) : rien n'a été recréé. Vérifiez la liste des campagnes, ou recommencez depuis le formulaire.",
    };
  }
  if (
    await campagneDejaCreee(
      tx,
      plan.campagnes.map((c) => c.input),
      maintenant,
    )
  ) {
    return {
      erreur:
        "Une campagne du même nom et de la même date de début vient d'être créée : rien n'a été recréé. Vérifiez la liste des campagnes.",
    };
  }
  const ids: string[] = [];
  for (const c of plan.campagnes) {
    const r = await createCampaignFromWizard({ ...c.input, action: "draft" }).catch(
      (e: unknown) => ({ ok: false as const, message: traduireErreurAction(e) }),
    );
    if (!r.ok) {
      return {
        erreur:
          ids.length > 0
            ? `Une seule des deux campagnes a été créée, rien n'est lancé : elle reste en brouillon. ${r.message}`
            : r.message,
      };
    }
    ids.push(r.campaignId);
    ecrites.push(r.campaignId);
  }
  if (mode === "affiner") return { ouvrir: lienCampagneAxion(prefixe, ids[0]!) };
  if (mode !== "lancer") {
    return {
      message: `${ids.length > 1 ? "Deux brouillons créés" : "Brouillon créé"} : rien n'est lancé.`,
    };
  }
  // Budget : le contexte relu sous le verrou (ci-dessus), UNE fois, sur le rythme SIMULTANÉ maximal du
  // plan (Guides puis Villes à la suite ne comptent qu'un rythme ; en parallèle, la somme).
  const refus = refusBudget(ctxFrais, rythmeSimultaneDuPlan(plan.campagnes));
  if (refus !== null) {
    return { erreur: `Aucune campagne lancée : ${refus} Les brouillons sont dans Campagnes.` };
  }
  const lancees: string[] = [];
  for (const id of ids) {
    try {
      await launchCampaign(id, "draft");
      lancees.push(id);
    } catch (e) {
      const raison = traduireErreurAction(e);
      // Lancement partiel : ce qui est parti est remis en pause, et on le dit.
      const pausees: string[] = [];
      for (const dejaLance of lancees) {
        try {
          const p = await pauseCampaign(dejaLance);
          if (p.ok) pausees.push(dejaLance);
        } catch {
          /* signalé plus bas */
        }
      }
      const reste = lancees.length - pausees.length;
      return {
        erreur:
          lancees.length === 0
            ? `Aucune campagne lancée : ${raison} Les brouillons sont dans Campagnes.`
            : `Une seule des deux campagnes avait démarré : ${raison} ${
                reste === 0
                  ? "Elle a été remise en pause"
                  : "Elle n'a PAS pu être remise en pause : mettez-la en pause à la main"
              }, l'autre reste en brouillon, dans Campagnes.`,
      };
    }
  }
  return {
    message: `${ids.length > 1 ? "Deux campagnes lancées" : "Campagne lancée"} : ${plan.recap.resume}.`,
  };
}

/** État réel (relu en base) des campagnes créées par une demande qui a échoué en route. */
async function etatReel(ids: ReadonlyArray<string>): Promise<string> {
  try {
    const lignes = await prisma.coverageCampaign.findMany({
      where: { id: { in: [...ids] } },
      select: { name: true, status: true },
    });
    if (lignes.length === 0) return "Aucune campagne n'existe en base pour cette demande.";
    return `État réel en base : ${lignes.map((l) => `« ${l.name} » (${l.status})`).join(", ")}. Vérifiez la liste des campagnes.`;
  } catch {
    return "L'état réel des campagnes n'a pas pu être relu : vérifiez la liste des campagnes.";
  }
}

// LIMITE CONNUE : le verrou `f159-lancement` et le contrôle de budget ne couvrent QUE ce formulaire.
// `launchCampaign` et `resumeCampaign` (coverage.ts, assistant complet, boutons Pause / Reprendre)
// ne prennent pas ce verrou et n'appliquent pas `refusBudget` : trop risqué à modifier dans cette PR
// (écrans partagés). Le budget du jour reste borné à l'exécution par le plafond de dépense.
async function creerNouvelle(formData: FormData, mode: ModeNouvelle): Promise<void> {
  const prefixe = prefixeAdminAttendu();
  if (prefixe === null) return;
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  if (!peutEcrire(session?.user?.role ?? null)) {
    redirect(
      lienConsole(prefixe, "campagnes", { erreur: "Votre rôle ne permet pas cette action." }),
    );
  }
  const champs = champsDepuisPaires(formData.entries());
  const maintenant = new Date();
  const lecture = lireEntrees(champs, maintenant);
  if (!lecture.ok) versFormulaire(prefixe, champs, lecture.erreurs.join(" "));
  const entrees = lecture.entrees;

  let erreur: string | undefined;
  let message: string | undefined;
  let ouvrir: string | undefined;
  let revoirRecap = false;
  const ecrites: string[] = [];
  try {
    const plan = planifierNouvelle(entrees, await lireContexteNouvelle(maintenant), {
      lancer: mode === "lancer",
    });
    if (!plan.ok) {
      erreur = plan.message;
    } else if (
      champs.rythmeAffiche !== undefined &&
      champs.rythmeAffiche !== String(plan.recap.rythmeReel)
    ) {
      erreur = "Les chiffres ont changé, vérifiez le récapitulatif.";
      revoirRecap = true;
    } else {
      // Verrou GLOBAL (deux onglets, deux admins) : doublons, budget et lancements se suivent un par
      // un. Les lectures se font dans la transaction (même connexion que le verrou).
      const sortie = await prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('f159-lancement'))`;
          return ecrireNouvelle(
            tx,
            entrees,
            plan,
            mode,
            champs.jeton,
            prefixe,
            maintenant,
            ecrites,
          );
        },
        { timeout: 120_000, maxWait: 15_000 },
      );
      erreur = sortie.erreur;
      message = sortie.message;
      ouvrir = sortie.ouvrir;
    }
  } catch (e) {
    erreur = traduireErreurAction(e);
    // Erreur APRÈS des écritures (délai de la transaction, connexion perdue) : on ne devine pas,
    // on relit l'état réel des campagnes créées avant de l'écrire à l'écran.
    if (ecrites.length > 0) erreur = `${erreur} ${await etatReel(ecrites)}`;
  }
  revalidatePath(lienConsole(prefixe, "campagnes"));
  rafraichirCompteurs();
  if (erreur) versFormulaire(prefixe, champs, erreur, revoirRecap);
  redirect(ouvrir ?? lienConsole(prefixe, "campagnes", { fait: message }));
}

export async function lancerNouvelleCampagne(formData: FormData): Promise<void> {
  await creerNouvelle(formData, "lancer");
}

export async function brouillonNouvelleCampagne(formData: FormData): Promise<void> {
  await creerNouvelle(formData, "brouillon");
}

/** Crée le brouillon puis ouvre la campagne dans l'assistant complet (la première, si deux). */
export async function affinerNouvelleCampagne(formData: FormData): Promise<void> {
  await creerNouvelle(formData, "affiner");
}
