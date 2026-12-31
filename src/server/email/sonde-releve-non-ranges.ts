/**
 * Relevé des e-mails « non rangés » arrêté ou bloqué : UN message interne après plus de 3 h, UN au retour.
 *
 * Le relevé n'a pas le droit de prévenir (`aucun-envoi-possible.spec.ts`) : cette sonde est à part et lit son
 * compte rendu. Appelée toutes les heures par `content-monitoring-worker`, une AUTRE file que celle du relevé.
 * Sa mémoire est une ligne de `settings` ; « signalé » n'est retenu qu'après un envoi réussi.
 */
import type { CompteRendu } from "@/features/emails-non-ranges/compte-rendu";
import { chargerCompteRendu } from "@/features/emails-non-ranges/compte-rendu-lecture";
import { modeReleve } from "@/features/emails-non-ranges/releve";
import { DOSSIERS_NON_RANGES, type DossierNonRange } from "@/features/emails-non-ranges/valeurs";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { notify, type NotifyResult } from "@/server/notifications";

export const CLE_SONDE = "emails-non-ranges.sonde";
const SEUIL_MS = 3 * 60 * 60 * 1000;

export interface MemoireSonde {
  /** Premier passage de la sonde, relevé allumé : un arrêt ne se compte pas d'avant. */
  readonly observeDepuis?: string;
  readonly bloqueDepuis?: Partial<Record<DossierNonRange, string>>;
  /** Arrêt déjà annoncé. */
  readonly signaleDepuis?: string;
}

export interface Decision {
  readonly message: "arret" | "retour" | null;
  /** Début de l'arrêt annoncé ou refermé. */
  readonly depuis: string | null;
  /** À écrire tout de suite. */
  readonly memoire: MemoireSonde;
  /** À écrire seulement si le message est parti. */
  readonly apresEnvoi: MemoireSonde;
}

export function deciderSonde(cr: CompteRendu, avant: MemoireSonde, maintenant: Date): Decision {
  const ms = maintenant.getTime();
  const observeDepuis = avant.observeDepuis ?? maintenant.toISOString();
  const bloqueDepuis: Partial<Record<DossierNonRange, string>> = {};
  const debuts: number[] = [];
  let sain = true;
  for (const d of DOSSIERS_NON_RANGES) {
    const etat = cr[d];
    const passe = etat ? Date.parse(etat.passeLe) : NaN;
    if (!(ms - passe <= SEUIL_MS)) {
      sain = false;
      const debut = Math.max(Number.isFinite(passe) ? passe : 0, Date.parse(observeDepuis));
      if (ms - debut > SEUIL_MS) debuts.push(debut);
    }
    if (etat?.bloque) {
      sain = false;
      const depuis = avant.bloqueDepuis?.[d] ?? maintenant.toISOString();
      bloqueDepuis[d] = depuis;
      if (ms - Date.parse(depuis) > SEUIL_MS) debuts.push(Date.parse(depuis));
    }
  }
  const memoire: MemoireSonde = {
    observeDepuis,
    bloqueDepuis,
    ...(avant.signaleDepuis ? { signaleDepuis: avant.signaleDepuis } : {}),
  };
  if (!avant.signaleDepuis && debuts.length > 0) {
    const depuis = new Date(Math.min(...debuts)).toISOString();
    return {
      message: "arret",
      depuis,
      memoire,
      apresEnvoi: { ...memoire, signaleDepuis: depuis },
    };
  }
  if (avant.signaleDepuis && sain) {
    return {
      message: "retour",
      depuis: avant.signaleDepuis,
      memoire,
      apresEnvoi: { observeDepuis, bloqueDepuis },
    };
  }
  return { message: null, depuis: null, memoire, apresEnvoi: memoire };
}

function quand(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "short",
    timeStyle: "short",
  });
}

function texte(sens: "arret" | "retour", depuis: string): string {
  const page = `${process.env["NEXT_PUBLIC_SITE_URL"] ?? "https://axion-ia.com"}${adminPath("fr", "contacts/emails-non-ranges")}`;
  return sens === "arret"
    ? `Le relevé des e-mails reçus est arrêté ou bloqué depuis le ${quand(depuis)}. Des messages peuvent manquer dans la console : regardez la boîte Zoho. ${page}`
    : `Le relevé des e-mails reçus a repris. Il était arrêté ou bloqué depuis le ${quand(depuis)}. ${page}`;
}

async function lireMemoire(): Promise<MemoireSonde> {
  const ligne = await prisma.setting.findUnique({
    where: { key: CLE_SONDE },
    select: { value: true },
  });
  const v = ligne?.value;
  return v && typeof v === "object" && !Array.isArray(v) ? (v as MemoireSonde) : {};
}

async function ecrireMemoire(value: MemoireSonde): Promise<void> {
  const json = JSON.parse(JSON.stringify(value)) as object;
  await prisma.setting.upsert({
    where: { key: CLE_SONDE },
    create: {
      key: CLE_SONDE,
      value: json,
      description: "Sonde du relevé des e-mails non rangés : arrêt en cours (écrit par le worker).",
    },
    update: { value: json },
  });
}

/** Telegram porte le message : s'il est configuré, lui seul dit si l'équipe a été prévenue. */
function estParti(r: NotifyResult): boolean {
  if (r.deduped) return true;
  return r.channels.telegram === "sent";
}

/** Un passage. Lève si la base est illisible : l'appelant journalise, rien n'est envoyé. */
export async function surveillerReleveNonRanges(
  maintenant: Date = new Date(),
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<void> {
  const avant = await lireMemoire();
  // Éteint ou à l'essai : le relevé n'écrit rien, c'est voulu.
  if (modeReleve(env) !== "actif") {
    if (Object.keys(avant).length > 0) await ecrireMemoire({});
    return;
  }
  const decision = deciderSonde(await chargerCompteRendu(), avant, maintenant);
  await ecrireMemoire(decision.memoire);
  if (!decision.message || !decision.depuis) return;
  const r = await notify({
    category: "MONITORING_ALERT",
    payload: {
      kind: decision.message === "arret" ? "releve_emails_arrete" : "releve_emails_repris",
      details: { legacyBody: texte(decision.message, decision.depuis) },
    },
    sync: true,
    dedupKey: `releve-non-ranges:${decision.message}:${decision.depuis}`,
    dedupTtlSec: 24 * 60 * 60,
  });
  if (estParti(r)) await ecrireMemoire(decision.apresEnvoi);
}
