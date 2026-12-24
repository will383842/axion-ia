/**
 * Tâche `exploration-dossiers` (lot 26), hebdomadaire, ÉTEINTE par défaut.
 *
 * Interrupteurs : `CONTENT_PILOTAGE_SEO` (worker) et `EXPLORATION_DOSSIERS_ENABLED` (`"true"`
 * exact), lu ICI avant tout appel réseau. Aucune migration : deux clés de `content_gen_config`
 * (`exploration_dossiers` : l'instantané ; `exploration_dossiers_vus` : empreintes de chemins et
 * dernier jour vu, 90 jours, bornées). La tâche ne modifie JAMAIS `robots.ts` : elle propose.
 * Journaux : des nombres seulement.
 */
import { createHash } from "node:crypto";

import type { Prisma, PrismaClient } from "../../../../prisma/generated/client";
import { collecterDossiersCloudflare, type DepsDossiersCloudflare } from "./dossiers-cloudflare";
import { agregerParDossier } from "./dossiers";
import { pagesSansPassage, partGaspillee } from "./gaspillage";
import { construirePropositions } from "./propositions";

export const CLE_EXPLORATION_DOSSIERS = "exploration_dossiers";
export const CLE_DOSSIERS_VUS = "exploration_dossiers_vus";
export const RETENTION_VUS_JOURS = 90;
export const MAX_EMPREINTES = 60_000;
const MAX_SANS_PASSAGE = 200;

const empreinte = (chemin: string): string =>
  createHash("sha1").update(chemin).digest("hex").slice(0, 12);

export type IssueExplorationDossiers =
  | {
      readonly tache: "exploration-dossiers";
      readonly issue: "saute";
      readonly motif: string;
      readonly anormal: boolean;
    }
  | {
      readonly tache: "exploration-dossiers";
      readonly issue: "fait";
      readonly dossiers: number;
      readonly propositions: number;
      readonly ecartes: number;
    };

interface Vus {
  depuis: string;
  chemins: Record<string, string>; // empreinte → dernier jour vu
}

export async function tacheExplorationDossiers(
  deps: DepsDossiersCloudflare & {
    readonly prisma: Pick<PrismaClient, "contentGenConfig" | "siteRoute">;
  },
): Promise<IssueExplorationDossiers> {
  const env = deps.env ?? process.env;
  if (env["EXPLORATION_DOSSIERS_ENABLED"] !== "true") {
    return {
      tache: "exploration-dossiers",
      issue: "saute",
      motif: "exploration_dossiers_eteinte",
      anormal: false,
    };
  }
  const c = await collecterDossiersCloudflare(deps);
  if (c.statut !== "ok") {
    return {
      tache: "exploration-dossiers",
      issue: "saute",
      motif: c.raison,
      anormal: !c.raison.startsWith("Jeton ou zone"),
    };
  }
  // Rien d'exploitable : écrire effacerait le dernier relevé par un faux « zéro passage ».
  if (c.jours.length === 0) {
    return {
      tache: "exploration-dossiers",
      issue: "saute",
      motif:
        c.incomplets > 0
          ? "Réponses de Cloudflare tronquées : aucun jour complet."
          : "Cloudflare ne rend aucun passage de robot.",
      anormal: true,
    };
  }
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const aujourdhui = maintenant.toISOString().slice(0, 10);

  const routes = await deps.prisma.siteRoute.findMany({
    where: {
      visibility: "public",
      status: "live",
      removedAt: null,
      isIndexable: true,
      pathRendered: { not: null },
      NOT: [{ pathRendered: { contains: "[" } }],
    },
    select: { pathRendered: true },
    orderBy: { pathRendered: "asc" },
  });
  const indexables = routes
    .map((r) => (r.pathRendered ?? "").replace(/\/+$/, "") || "/")
    .filter((p) => p !== "");

  const ancien = await deps.prisma.contentGenConfig.findUnique({
    where: { key: CLE_DOSSIERS_VUS },
  });
  const brut = (ancien?.value ?? null) as Partial<Vus> | null;
  const premier = !brut || typeof brut.chemins !== "object" || brut.chemins === null;
  const vusAvant: Vus = premier
    ? { depuis: aujourdhui, chemins: {} }
    : {
        depuis: String(brut.depuis ?? aujourdhui),
        chemins: { ...(brut.chemins as Vus["chemins"]) },
      };

  // « Jamais vue en 90 jours » : empreinte absente du suivi (non évaluée au tout premier passage).
  const nouvellesParDossier: Record<string, number> = {};
  const limite = Date.parse(`${aujourdhui}T00:00:00Z`) - RETENTION_VUS_JOURS * 86_400_000;
  for (const v of c.vus) {
    const e = empreinte(v.chemin);
    const dossierChemin = v.chemin.split("/").slice(0, 3).join("/") || "/";
    if (!premier && vusAvant.chemins[e] === undefined) {
      nouvellesParDossier[dossierChemin] = (nouvellesParDossier[dossierChemin] ?? 0) + 1;
    }
    const d = vusAvant.chemins[e];
    if (d === undefined || d < v.jour) vusAvant.chemins[e] = v.jour;
  }
  const gardes = Object.entries(vusAvant.chemins)
    .filter(([, j]) => Date.parse(`${j}T00:00:00Z`) >= limite)
    .sort((a, b) => (a[1] < b[1] ? 1 : -1))
    .slice(0, MAX_EMPREINTES);
  const vusApres: Vus = { depuis: vusAvant.depuis, chemins: Object.fromEntries(gardes) };

  const dossiers = agregerParDossier(c.lignes);
  const { propositions, refusees } = construirePropositions(dossiers, indexables);
  const dernierParChemin = new Map(
    indexables.map((p) => [p, vusApres.chemins[empreinte(p)] ?? ""] as const),
  );
  const vusParChemin = new Map([...dernierParChemin].filter(([, j]) => j !== ""));
  const sans = pagesSansPassage(indexables, vusParChemin, vusApres.depuis, aujourdhui);

  const valeur = {
    mesureLe: maintenant.toISOString(),
    jours: [...c.jours],
    joursIncomplets: c.incomplets,
    verifieParDnsInverse: true,
    robotsIaComptes: false, // non vérifiables : voir dossiers-cloudflare.ts
    passagesEcartes: c.ecartes,
    partGaspillee: Math.round(partGaspillee(dossiers) * 1000) / 1000,
    dossiers,
    nouvellesUrlParDossier: premier ? null : nouvellesParDossier,
    pagesIndexablesSansPassage28j: sans
      ? { total: sans.length, exemples: sans.slice(0, MAX_SANS_PASSAGE) }
      : null,
    propositions,
    propositionsRefusees: refusees,
  };
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_EXPLORATION_DOSSIERS },
    create: {
      key: CLE_EXPLORATION_DOSSIERS,
      value: valeur as unknown as Prisma.InputJsonValue,
      description: "Exploration par dossier et budget gaspillé (lot 26)",
    },
    update: { value: valeur as unknown as Prisma.InputJsonValue },
  });
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_DOSSIERS_VUS },
    create: {
      key: CLE_DOSSIERS_VUS,
      value: vusApres as unknown as Prisma.InputJsonValue,
      description: "Empreintes de chemins vus par Googlebot vérifié (lot 26)",
    },
    update: { value: vusApres as unknown as Prisma.InputJsonValue },
  });
  return {
    tache: "exploration-dossiers",
    issue: "fait",
    dossiers: dossiers.length,
    propositions: propositions.length,
    ecartes: c.ecartes,
  };
}
