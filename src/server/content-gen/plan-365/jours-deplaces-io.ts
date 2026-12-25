/**
 * Plan 365 : jours déplacés, entrées-sorties (F156 L8). Prisma, sans `"use server"`.
 * Le site écrit, le worker lit à chaque tick : PAS de cache.
 */

import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "../audit-log";
import {
  appliquerJoursDeplaces,
  avecDeplacement,
  CLE_JOURS_DEPLACES_PLAN_365,
  lireJoursDeplaces,
  sujetsLeJour,
  validerDeplacement,
} from "./jours-deplaces";
import { cleIdempotencePlan365, jourParis } from "./plan-365";
import { PLAN_COMPLET } from "./plan-complet";
import type { ResultatRemise } from "./vue-console-io";
import type { SujetPlan365 } from "./types";

export async function lireJoursDeplacesBase(): Promise<ReadonlyMap<string, string>> {
  const ligne = await prisma.contentGenConfig.findUnique({
    where: { key: CLE_JOURS_DEPLACES_PLAN_365 },
    select: { value: true },
  });
  return lireJoursDeplaces(ligne?.value, PLAN_COMPLET);
}

export async function lirePlanEffectif(): Promise<ReadonlyArray<SujetPlan365>> {
  return appliquerJoursDeplaces(PLAN_COMPLET, await lireJoursDeplacesBase());
}

const MESSAGE_CONCURRENCE = "La date a été changée par quelqu'un d'autre : rechargez la page";

const MESSAGE_DEJA_ECRIT = "Ce sujet est déjà écrit ou en cours : sa date ne se change plus";

type Tentative = "ecrit" | "conflit";

async function ecrireUneFois(
  jours: (courant: ReadonlyMap<string, string>) => Record<string, string>,
): Promise<Tentative> {
  const lu = await prisma.contentGenConfig.findUnique({
    where: { key: CLE_JOURS_DEPLACES_PLAN_365 },
    select: { value: true, updatedAt: true },
  });
  const nouveau = jours(lireJoursDeplaces(lu?.value, PLAN_COMPLET));
  const value = { v: 1, jours: nouveau };
  if (!lu) {
    try {
      await prisma.contentGenConfig.create({
        data: { key: CLE_JOURS_DEPLACES_PLAN_365, value, updatedBy: "console-contenus" },
      });
      return "ecrit";
    } catch (e) {
      if ((e as { code?: unknown } | null)?.code === "P2002") return "conflit";
      throw e;
    }
  }
  const r = await prisma.contentGenConfig.updateMany({
    where: { key: CLE_JOURS_DEPLACES_PLAN_365, updatedAt: lu.updatedAt },
    data: { value, updatedBy: "console-contenus" },
  });
  return r.count === 0 ? "conflit" : "ecrit";
}

export async function deplacerSujet(
  idSujet: string,
  nouveauJour: string,
  acteur: { readonly userId: string; readonly email: string },
  maintenant: Date = new Date(),
): Promise<ResultatRemise & { ancienJour?: string; nouveauJour?: string; chargeDuJour?: number }> {
  const sujet = PLAN_COMPLET.find((s) => s.id === idSujet);
  const enfile = sujet
    ? (await prisma.contentGenJob.findFirst({
        where: { idempotencyKey: cleIdempotencePlan365(idSujet) },
        select: { id: true },
      })) !== null
    : false;
  const verdict = validerDeplacement({
    sujet: sujet ? { titreDate: sujet.titreDate, jourCible: sujet.jourCible } : null,
    nouveauJour,
    aujourdhui: jourParis(maintenant),
    dejaEnfile: enfile,
  });
  if (!verdict.ok || !sujet) {
    return { ok: false, raison: verdict.ok ? "Sujet inconnu" : verdict.raison };
  }

  const ancienJour = (await lireJoursDeplacesBase()).get(idSujet) ?? sujet.jourCible;
  if (ancienJour === nouveauJour) return { ok: true, ancienJour, nouveauJour };

  let ecrit = false;
  for (let essai = 0; essai < 2 && !ecrit; essai++) {
    ecrit =
      (await ecrireUneFois((courant) =>
        avecDeplacement(courant, idSujet, nouveauJour, sujet.jourCible, PLAN_COMPLET),
      )) === "ecrit";
  }
  if (!ecrit) return { ok: false, raison: MESSAGE_CONCURRENCE };

  // Course réduite, pas fermée : le worker a pu enfiler le sujet entre le contrôle et l'écriture, et
  // il peut encore écrire à l'ancienne date (sans doublon, grâce à la clé d'idempotence). On relit le
  // job ; s'il existe, la date déplacée n'a plus de sens : on retire l'entrée.
  const jobApres = await prisma.contentGenJob.findFirst({
    where: { idempotencyKey: cleIdempotencePlan365(idSujet) },
    select: { id: true },
  });
  if (jobApres !== null) {
    for (let essai = 0; essai < 2; essai++) {
      const r = await ecrireUneFois((courant) => {
        const { [idSujet]: _retire, ...reste } = Object.fromEntries(courant);
        return reste;
      });
      if (r === "ecrit") break;
    }
    return { ok: false, raison: MESSAGE_DEJA_ECRIT };
  }

  await writeAuditLog({
    action: "plan365DeplacerSujet",
    settingKey: CLE_JOURS_DEPLACES_PLAN_365,
    oldValue: { id: idSujet, jour: ancienJour },
    newValue: { id: idSujet, jour: nouveauJour },
    actorUserId: acteur.userId,
    actorEmail: acteur.email,
    description: "Changer la date (console contenus)",
  });

  const effectif = await lirePlanEffectif();
  return {
    ok: true,
    ancienJour,
    nouveauJour,
    chargeDuJour: sujetsLeJour(effectif, nouveauJour, new Set()),
  };
}
