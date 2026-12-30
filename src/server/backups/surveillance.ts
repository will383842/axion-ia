/**
 * Sauvegardes arrêtées : prévenir UNE fois par arrêt, puis une fois au retour.
 *
 * Appelée toutes les heures par `content-monitoring-worker`. La mémoire des arrêts déjà signalés est une
 * ligne de `settings` (durable : un redémarrage de Redis ne fait pas répéter le message). Elle n'est écrite
 * qu'APRÈS un envoi réussi : un message non parti est retenté au passage suivant. Si elle ne peut pas
 * s'écrire, la clé anti-doublon de l'envoi évite de répéter le même message à chaque heure.
 */

import { prisma } from "@/lib/prisma";
import { notify } from "@/server/notifications";
import type { NotifyResult } from "@/server/notifications";
import { lireEtatsTaches } from "./queries";
import { CADENCES, type EtatTache } from "./taches";
import { COMPONENT_LABELS_FR } from "./types";

export const CLE_ARRETS_SIGNALES = "sauvegardes.arrets_signales";

/** Par tâche (`composant:cadence`) : le dernier passage connu quand l'arrêt a été signalé. */
export type ArretsSignales = Record<string, { dernierLe: string; signaleLe: string }>;

const cleDe = (t: EtatTache): string => `${t.component}:${t.cadence}`;

const DOUBLON_TTL_SEC = 24 * 60 * 60;

/** Même liste de tâches, mêmes derniers passages : même message. */
const cleDoublon = (sens: "arret" | "retour", reperes: readonly string[]): string =>
  `sauvegardes:${sens}:${[...reperes].sort().join("|")}`;

/** Décision PURE : que dire, et quoi oublier sans rien dire. */
export function deciderSignalements(
  etats: readonly EtatTache[],
  signales: ArretsSignales,
): { arrets: EtatTache[]; retours: EtatTache[]; aOublier: string[] } {
  const arrets: EtatTache[] = [];
  const retours: EtatTache[] = [];
  const connues = new Map(etats.map((t) => [cleDe(t), t]));
  for (const t of etats) {
    const signale = signales[cleDe(t)];
    if (t.situation === "arretee") {
      // Un passage plus récent que celui signalé : la tâche avait repris, c'est un nouvel arrêt.
      if (!signale || (t.dernier && t.dernier.startedAt.getTime() > Date.parse(signale.dernierLe)))
        arrets.push(t);
    } else if (signale && t.situation === "a_l_heure") {
      // Un passage en échec n'est pas un retour : l'échec prévient par ailleurs.
      if (t.dernier?.status === "success" || t.dernier?.status === "warning") retours.push(t);
    }
  }
  const aOublier = Object.keys(signales).filter((cle) => {
    const t = connues.get(cle);
    return !t || t.situation === "suspendue" || t.situation === "jamais_vue";
  });
  return { arrets, retours, aOublier };
}

function quand(d: Date): string {
  return d.toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "short",
    timeStyle: "short",
  });
}

function decrire(t: EtatTache): string {
  const { nom, attendu } = CADENCES[t.cadence];
  const dernier = t.dernier ? `, dernier compte rendu le ${quand(t.dernier.startedAt)}` : "";
  return `${COMPONENT_LABELS_FR[t.component]}, ${nom.toLowerCase()} (${attendu} attendu)${dernier}`;
}

/** Telegram porte le message : s'il est configuré, lui seul dit si l'équipe a été prévenue. */
function estParti(r: NotifyResult): boolean {
  if (r.deduped) return true;
  const telegram = r.channels.telegram;
  if (telegram && telegram !== "skipped") return telegram === "sent";
  return Object.values(r.channels).some((v) => v === "sent" || v === "queued");
}

async function lireSignales(): Promise<ArretsSignales> {
  const ligne = await prisma.setting.findUnique({
    where: { key: CLE_ARRETS_SIGNALES },
    select: { value: true },
  });
  const v = ligne?.value;
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(
    Object.entries(v as Record<string, unknown>).filter(
      ([, e]) =>
        typeof (e as { dernierLe?: unknown } | null)?.dernierLe === "string" &&
        !Number.isNaN(Date.parse((e as { dernierLe: string }).dernierLe)),
    ),
  ) as ArretsSignales;
}

async function ecrireSignales(value: ArretsSignales): Promise<void> {
  await prisma.setting.upsert({
    where: { key: CLE_ARRETS_SIGNALES },
    create: {
      key: CLE_ARRETS_SIGNALES,
      value,
      description: "Sauvegardes à l'arrêt déjà signalées (écrit par le worker).",
    },
    update: { value },
  });
}

/** Un passage. Lève si la base est illisible : l'appelant journalise, rien n'est envoyé. */
export async function surveillerSauvegardes(now: Date = new Date()): Promise<void> {
  const [etats, signales] = await Promise.all([lireEtatsTaches(now), lireSignales()]);
  const { arrets, retours, aOublier } = deciderSignalements(etats, signales);

  if (aOublier.length > 0) {
    for (const cle of aOublier) delete signales[cle];
    await ecrireSignales(signales);
  }

  if (arrets.length > 0) {
    const r = await notify({
      category: "BACKUP_FAILED",
      payload: {
        type: `À l'arrêt : ${arrets.map(decrire).join(" ; ")}`,
        error:
          "La tâche ne tourne plus, ou son compte rendu n'arrive plus. Détail dans la console, page Sauvegardes.",
      },
      sync: true,
      dedupKey: cleDoublon(
        "arret",
        arrets.map((t) => `${cleDe(t)}@${t.dernier?.startedAt.toISOString()}`),
      ),
      dedupTtlSec: DOUBLON_TTL_SEC,
    });
    if (estParti(r)) {
      for (const t of arrets) {
        if (!t.dernier) continue;
        signales[cleDe(t)] = {
          dernierLe: t.dernier.startedAt.toISOString(),
          signaleLe: now.toISOString(),
        };
      }
      await ecrireSignales(signales);
    }
  }

  if (retours.length > 0) {
    const r = await notify({
      category: "BACKUP_SUCCESS",
      payload: { type: `De retour : ${retours.map(decrire).join(" ; ")}` },
      sync: true,
      // Le repère est l'arrêt que l'on referme : il ne change pas tant que la mémoire n'est pas écrite.
      dedupKey: cleDoublon(
        "retour",
        retours.map((t) => `${cleDe(t)}@${signales[cleDe(t)]!.dernierLe}`),
      ),
      dedupTtlSec: DOUBLON_TTL_SEC,
    });
    if (estParti(r)) {
      for (const t of retours) delete signales[cleDe(t)];
      await ecrireSignales(signales);
    }
  }
}
