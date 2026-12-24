/**
 * Tâche `exploration` (lot 16) : statistiques d'exploration maison, ÉTEINTE par défaut.
 *
 * Deux interrupteurs : `CONTENT_PILOTAGE_SEO` (vérifié par le worker) et `EXPLORATION_MAISON_ENABLED`
 * (`"true"` exact), lu ICI avant tout appel réseau. Aucune migration : un instantané agrégé (robot ×
 * code HTTP, 3 derniers jours finis) est écrit sous la clé `exploration_maison` de
 * `content_gen_config`, remplacé à chaque passage (rejouable).
 *
 * Complément Caddy facultatif : si `EXPLORATION_CADDY_LOG` désigne un fichier lisible, ses
 * dernières lignes (bornées) sont analysées avec vérification DNS inverse. Absent : section vide.
 * Absent en production (Caddy n'est pas sur le chemin du site) : voir `verification-cloudflare.ts`.
 * Journaux : des nombres seulement, jamais une IP, une URL ou un chemin.
 */
import { open } from "node:fs/promises";

import type { PrismaClient } from "../../../../prisma/generated/client";
import { analyserJournalCaddy, type ResultatCaddy } from "./caddy";
import { collecterExplorationCloudflare, type DepsExplorationCloudflare } from "./cloudflare";

export const CLE_EXPLORATION = "exploration_maison";
/** Au-delà, l'écran doit déclarer l'instantané périmé (la tâche saute sans rien écrire si Cloudflare est indisponible). */
export const PEREMPTION_JOURS = 4;

export function instantaneEstPerime(mesureLe: string, maintenant: Date): boolean {
  const t = Date.parse(mesureLe);
  return !Number.isFinite(t) || maintenant.getTime() - t > PEREMPTION_JOURS * 86_400_000;
}

const OCTETS_MAX = 5 * 1024 * 1024;

export type IssueExploration =
  | {
      readonly tache: "exploration";
      readonly issue: "saute";
      readonly motif: string;
      readonly anormal: boolean;
    }
  | {
      readonly tache: "exploration";
      readonly issue: "fait";
      readonly lignes: number;
      readonly ecartes: number;
    };

/** `null` = journal configuré mais illisible (≠ journal vide : « 0 vérifié » serait un faux chiffre). */
export async function lireFinJournal(chemin: string): Promise<string[] | null> {
  try {
    const f = await open(chemin, "r");
    try {
      const { size } = await f.stat();
      const debut = Math.max(0, size - OCTETS_MAX);
      const buf = Buffer.alloc(size - debut);
      await f.read(buf, 0, buf.length, debut);
      const lignes = buf.toString("utf8").split("\n");
      return debut > 0 ? lignes.slice(1) : lignes; // première ligne possiblement coupée
    } finally {
      await f.close();
    }
  } catch {
    return null;
  }
}

export async function tacheExploration(
  deps: DepsExplorationCloudflare & {
    readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  },
): Promise<IssueExploration> {
  const env = deps.env ?? process.env;
  if (env["EXPLORATION_MAISON_ENABLED"] !== "true") {
    return { tache: "exploration", issue: "saute", motif: "exploration_eteinte", anormal: false };
  }
  const c = await collecterExplorationCloudflare(deps);
  if (c.statut !== "ok") {
    return {
      tache: "exploration",
      issue: "saute",
      motif: c.raison,
      anormal: !c.raison.startsWith("Jeton ou zone"),
    };
  }
  // Rien d'exploitable : écrire effacerait le dernier relevé par un faux « zéro passage ».
  if (c.jours.length === 0) {
    return {
      tache: "exploration",
      issue: "saute",
      motif:
        c.incomplets > 0
          ? "Réponses de Cloudflare tronquées : aucun jour complet."
          : "Cloudflare ne rend aucun passage de robot.",
      anormal: true,
    };
  }
  const chemin = env["EXPLORATION_CADDY_LOG"];
  const lignesCaddy = chemin ? await lireFinJournal(chemin) : null;
  const caddy: ResultatCaddy | null =
    lignesCaddy === null ? null : await analyserJournalCaddy(lignesCaddy);
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const valeur = {
    mesureLe: maintenant.toISOString(),
    jours: [...c.jours],
    joursIncomplets: c.incomplets,
    cloudflareDeclare: c.lignes.map((l) => ({ ...l })),
    caddyVerifie: caddy ? caddy.verifies.map((v) => ({ ...v })) : null,
    caddyEcartes: caddy?.ecartes ?? null,
  };
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_EXPLORATION },
    create: {
      key: CLE_EXPLORATION,
      value: valeur,
      description: "Exploration maison (lot 16) : agrégats robot × code HTTP",
    },
    update: { value: valeur },
  });
  return {
    tache: "exploration",
    issue: "fait",
    lignes: c.lignes.length,
    ecartes: caddy?.ecartes ?? 0,
  };
}
