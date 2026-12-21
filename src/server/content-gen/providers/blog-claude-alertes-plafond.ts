/**
 * Alertes Telegram « plafond Claude du jour / du mois » : 80 % puis 100 %.
 *
 * Au plus UN message par seuil et par période (la période fait partie de la clé Redis :
 * jour de Paris / mois de Paris). Redis (SET NX EX) ET mémoire de processus en secours.
 * Les montants viennent des valeurs lues au moment de l'envoi, jamais écrits ici.
 * Fail-open : ne lève JAMAIS (Redis ou Telegram en panne = simple avertissement sans donnée
 * personnelle) et ne change aucun plafond ni aucun blocage.
 */

import { redis } from "@/lib/redis";
import { sendTelegram } from "@/lib/telegram";
import { safeTelegramContext } from "../lib/pii-safe";
import { jourParis } from "./blog-claude-ledger";

export type PeriodePlafond = "jour" | "mois";
export type SeuilPlafond = 80 | 100;

/** Durée de vie des marqueurs : un peu plus que la période. */
const TTL_SEC: Record<PeriodePlafond, number> = {
  jour: 36 * 60 * 60,
  mois: 35 * 24 * 60 * 60,
};

const memoire = new Map<string, boolean>();

/** Test uniquement. */
export function __resetAlertesPlafondMemoire(): void {
  memoire.clear();
}

function clePeriode(periode: PeriodePlafond, maintenant: Date): string {
  const jour = jourParis(maintenant);
  return periode === "jour" ? jour : jour.slice(0, 7);
}

function formater(v: number): string {
  return `${v.toFixed(2)} $`;
}

function texte(
  periode: PeriodePlafond,
  seuil: SeuilPlafond,
  depenseUsd: number,
  plafondUsd: number,
): string {
  const chiffres = `(${formater(depenseUsd)} / ${formater(plafondUsd)})`;
  const nom = periode === "jour" ? "du jour" : "du mois";
  if (seuil === 80) {
    return `Générateur : 80 % du plafond Claude ${nom} consommés ${chiffres}`;
  }
  const suite = periode === "jour" ? "demain" : "le 1er";
  return `Générateur : plafond Claude ${nom} atteint ${chiffres}, la génération reprend ${suite}`;
}

/** Clé Redis du marqueur d'un seuil (partagée avec les alertes C33 : un seul message par seuil). */
export function clePlafondAlerte(
  periode: PeriodePlafond,
  seuil: SeuilPlafond,
  maintenant: Date,
): string {
  return `blog-claude:plafond-alerte:${periode}:${seuil}:${clePeriode(periode, maintenant)}`;
}

/** @returns true si un message vient d'être envoyé. Ne lève jamais. */
export async function alerterSeuilPlafond(p: {
  readonly periode: PeriodePlafond;
  readonly seuil: SeuilPlafond;
  readonly depenseUsd: number;
  readonly plafondUsd: number;
  readonly maintenant?: Date;
}): Promise<boolean> {
  try {
    if (!(Number.isFinite(p.depenseUsd) && Number.isFinite(p.plafondUsd) && p.plafondUsd > 0)) {
      return false;
    }
    const cle = clePlafondAlerte(p.periode, p.seuil, p.maintenant ?? new Date());
    if (memoire.get(cle) === true) return false;

    try {
      const ok = await redis.set(cle, "1", "EX", TTL_SEC[p.periode], "NX");
      if (ok !== "OK") {
        memoire.set(cle, true);
        return false;
      }
    } catch {
      console.warn("[blog-claude] alerte plafond : Redis indisponible, mémoire de processus seule");
    }
    memoire.set(cle, true);

    const depense = p.seuil === 100 ? Math.min(p.depenseUsd, p.plafondUsd) : p.depenseUsd;
    let envoye = false;
    try {
      envoye = await sendTelegram({
        tag: "MONITORING",
        body:
          `${texte(p.periode, p.seuil, depense, p.plafondUsd)}\n` +
          safeTelegramContext({ provider: "anthropic" }),
        silent: p.seuil === 80,
      });
    } catch {
      envoye = false;
    }
    if (!envoye) {
      // Échec d'envoi : on libère le marqueur pour permettre un nouvel essai.
      memoire.set(cle, false);
      await redis.del(cle).catch(() => undefined);
      console.warn("[blog-claude] alerte plafond : envoi Telegram impossible");
    }
    return envoye;
  } catch {
    console.warn("[blog-claude] alerte plafond : erreur ignorée");
    return false;
  }
}

/**
 * Évalue les deux périodes d'après les cumuls lus : 100 % si le plafond est atteint,
 * sinon 80 % si le seuil est franchi. Ne lève jamais.
 */
export async function evaluerAlertesPlafond(p: {
  readonly cumulJourUsd: number;
  readonly plafondJourUsd: number;
  readonly cumulMoisUsd: number;
  readonly plafondMoisUsd: number;
  readonly maintenant?: Date;
}): Promise<void> {
  const lignes: Array<[PeriodePlafond, number, number]> = [
    ["jour", p.cumulJourUsd, p.plafondJourUsd],
    ["mois", p.cumulMoisUsd, p.plafondMoisUsd],
  ];
  for (const [periode, depenseUsd, plafondUsd] of lignes) {
    if (!(plafondUsd > 0)) continue;
    const seuil: SeuilPlafond | null =
      depenseUsd >= plafondUsd ? 100 : depenseUsd >= 0.8 * plafondUsd ? 80 : null;
    if (seuil === null) continue;
    await alerterSeuilPlafond({
      periode,
      seuil,
      depenseUsd,
      plafondUsd,
      ...(p.maintenant ? { maintenant: p.maintenant } : {}),
    });
  }
}
