/**
 * Archive jour × type des « apparences dans les résultats » (P-mesure-2), recherche WEB.
 *
 * ÉTEINTE PAR DÉFAUT : sans `GSC_APPARENCES_ARCHIVE_ENABLED="true"` exact, aucune lecture ni écriture.
 * Jours définitifs (`provisoire = false`) jusqu'à J-3, puis un second appel `dataState: "all"` pour les
 * jours récents (`provisoire = true`). Un type sans ligne un jour où le site a des données vaut 0 (l'API
 * n'envoie pas les zéros) ; un type disparu ne vaut 0 que pour les jours pas encore définitifs.
 * Idempotent (unique jour × type). Table absente : saut. Totaux refusés par Google ou écriture en panne :
 * la tâche échoue (le battement ne la compte pas comme passée).
 * Repère P-gsc-3 : le dernier jour récent COMPLET est noté dans `ContentGenConfig` (jamais un jour que
 * Google dit incomplet ; sans indication, pas plus récent que J-2).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import type {
  GscLotDeps,
  GscLotResultat,
  GscSearchAnalyticsParams,
} from "../adaptateur/axion-server-content-gen-seo-gsc-client";
import { estTableAbsente } from "../interrupteur";
import { CLE_APPARENCES_COMPLET } from "../lecture-unique/apparences";
import { ajouterJours, enDate, enJour } from "./dates";

export function archiveApparencesActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["GSC_APPARENCES_ARCHIVE_ENABLED"] === "true";
}

export interface ReleveWeb {
  readonly apparence: string;
  readonly r: GscLotResultat;
}

export interface EntreeArchive {
  readonly prisma: Partial<Pick<PrismaClient, "gscApparenceJour" | "contentGenConfig">>;
  readonly recherche: (p: GscSearchAnalyticsParams, d?: GscLotDeps) => Promise<GscLotResultat>;
  /** Bornes des jours définitifs (AAAA-MM-JJ). */
  readonly debut: string;
  readonly fin: string;
  readonly maintenant: Date;
  readonly releves: ReadonlyArray<ReleveWeb>;
  /** Faux quand la liste des apparences a été coupée : aucun zéro pour les types non interrogés. */
  readonly listeComplete: boolean;
}

interface LigneArchive {
  jour: string;
  type: string;
  clics: number;
  impressions: number;
  ctr: number;
  position: number;
  provisoire: boolean;
}

const nombre = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;

function joursAvecDonnees(r: GscLotResultat): string[] {
  return r.rows
    .map((l) => l?.keys?.[0])
    .filter((x): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x))
    .sort();
}

/** Une ligne par jour et par type, de `debut` au dernier jour où le site a des données. */
function construire(
  releves: ReadonlyArray<ReleveWeb>,
  typesZero: ReadonlyArray<string>,
  debut: string,
  dernier: string | undefined,
  provisoire: boolean,
): LigneArchive[] {
  const lignes = new Map<string, LigneArchive>();
  const poser = (l: LigneArchive) => lignes.set(`${l.jour}|${l.type}`, l);
  const types = new Set([...typesZero, ...releves.map((x) => x.apparence.slice(0, 80))]);
  if (dernier) {
    for (let jour = debut; jour <= dernier; jour = ajouterJours(jour, 1)) {
      for (const type of types) {
        poser({ jour, type, clics: 0, impressions: 0, ctr: 0, position: 0, provisoire });
      }
    }
  }
  for (const { apparence, r } of releves) {
    for (const l of r.rows) {
      const jour = l?.keys?.[0];
      if (typeof jour !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(jour)) continue;
      poser({
        jour,
        type: apparence.slice(0, 80),
        clics: Math.round(nombre(l.clicks)),
        impressions: Math.round(nombre(l.impressions)),
        ctr: nombre(l.ctr),
        position: nombre(l.position),
        provisoire,
      });
    }
  }
  return [...lignes.values()];
}

/** Rend le nombre de lignes écrites ; 0 si la table est absente. Lève si les totaux ne sont pas lus. */
export async function archiverApparences(e: EntreeArchive): Promise<number> {
  const table = e.prisma.gscApparenceJour;
  if (!table) return 0;
  let connus: string[];
  try {
    const deja = await table.findMany({ select: { type: true }, distinct: ["type"] });
    connus = deja.map((l) => l.type);
  } catch (err) {
    if (!estTableAbsente(err)) throw err;
    console.warn("[apparences-gsc] table d'archive absente : rien d'archivé");
    return 0;
  }
  const noms = e.releves.map((x) => x.apparence);
  const typesZero = e.listeComplete ? connus : [];
  const base = { type: "web" as const, dimensions: ["date" as const], rowLimit: 5000 };

  const totaux = await e.recherche({
    ...base,
    startDate: e.debut,
    endDate: e.fin,
    dataState: "final",
  });
  if (totaux.etat !== "ok") {
    console.warn(`[apparences-gsc] archive non écrite : totaux refusés (${totaux.etat})`);
    // La tâche ne doit pas se dire faite : le relevé `gsc:apparences` est déjà écrit.
    throw new Error(`[apparences-gsc] archive non écrite (${totaux.etat})`);
  }
  // Type sans aucune ligne sur la fenêtre (retiré par Google, par exemple) : 0 pour les nouveaux jours
  // seulement. Un jour définitif déjà archivé n'est jamais réécrit à 0 : l'historique serait perdu, et
  // l'alerte « tombé à 0 » n'aurait plus de référence.
  const vus = new Set(
    e.releves.filter((x) => x.r.rows.length > 0).map((x) => x.apparence.slice(0, 80)),
  );
  const muets = connus.filter((t) => !vus.has(t));
  const definitifs = new Set<string>();
  if (muets.length > 0) {
    const gardes = await table.findMany({
      where: { type: { in: muets }, provisoire: false, jour: { gte: enDate(e.debut) } },
      select: { jour: true, type: true },
    });
    for (const g of gardes) definitifs.add(`${enJour(g.jour)}|${g.type}`);
  }
  const lignes = construire(
    e.releves,
    typesZero,
    e.debut,
    joursAvecDonnees(totaux).at(-1),
    false,
  ).filter((l) => !definitifs.has(`${l.jour}|${l.type}`));

  // Jours récents : facultatifs, jamais bloquants.
  const recent = {
    ...base,
    startDate: ajouterJours(e.fin, 1),
    endDate: enJour(e.maintenant),
    dataState: "all" as const,
  };
  const totauxRecents = await e.recherche(recent);
  if (totauxRecents.etat !== "ok") {
    console.warn(`[apparences-gsc] jours récents non lus : totaux (${totauxRecents.etat})`);
  }
  const dernierRecent =
    totauxRecents.etat === "ok" ? joursAvecDonnees(totauxRecents).at(-1) : undefined;
  let completJusquau: string | null = null;
  if (dernierRecent) {
    const releves: ReleveWeb[] = [];
    let incomplet = totauxRecents.premierJourIncomplet;
    for (const apparence of noms) {
      const r = await e.recherche({ ...recent, apparenceEquals: apparence });
      if (r.etat !== "ok") {
        console.warn(`[apparences-gsc] jours récents non lus : un type refusé (${r.etat})`);
        break;
      }
      if (r.premierJourIncomplet && (!incomplet || r.premierJourIncomplet < incomplet)) {
        incomplet = r.premierJourIncomplet;
      }
      releves.push({ apparence, r });
    }
    if (releves.length === noms.length) {
      const borne = ajouterJours(incomplet ?? ajouterJours(enJour(e.maintenant), -1), -1);
      completJusquau = borne < dernierRecent ? borne : dernierRecent;
      lignes.push(
        ...construire(releves, [...typesZero, ...noms], recent.startDate, dernierRecent, true),
      );
    }
  }

  for (const l of lignes) {
    const jour = enDate(l.jour);
    const valeurs = {
      clics: l.clics,
      impressions: l.impressions,
      ctr: l.ctr,
      position: l.position,
      provisoire: l.provisoire,
    };
    await table.upsert({
      where: { jour_type: { jour, type: l.type } },
      create: { jour, type: l.type, ...valeurs },
      update: valeurs,
    });
  }
  // Écrit APRÈS les lignes : le repère ne devance jamais l'archive.
  if (completJusquau && e.prisma.contentGenConfig) {
    const value = { jusquau: completJusquau, calculeLe: e.maintenant.toISOString() };
    await e.prisma.contentGenConfig.upsert({
      where: { key: CLE_APPARENCES_COMPLET },
      update: { value },
      create: {
        key: CLE_APPARENCES_COMPLET,
        value,
        description: "Dernier jour récent complet des apparences Google (P-gsc-3)",
      },
    });
  }
  return lignes.length;
}
