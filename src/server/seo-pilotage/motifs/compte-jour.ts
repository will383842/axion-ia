/**
 * Tâche `motifs-jour` (V2-3, K5) : le nombre d'adresses par motif d'exclusion de Google, CHAQUE JOUR, depuis
 * l'inventaire des adresses connues (`SeoUrlConnue`, alimenté par la rotation et l'inspection hors liste).
 *
 * ÉTEINTE PAR DÉFAUT : sans `SEO_MOTIFS_JOUR_ENABLED="true"` EXACT (et `CONTENT_PILOTAGE_SEO="true"`), elle
 * saute AVANT toute lecture (aucun appel Prisma, Redis ni réseau). Table absente (fenêtre « deux conteneurs ») :
 * « saute : table absente ». Aucune migration : les tables viennent de K1.
 *
 * Écriture : `SeoMotifJour` source `inspection`, un total par code (famille "") et un compte par (code, famille).
 * Idempotent : même jour = mêmes lignes (upsert). Seules les adresses inspectées depuis ≤ 30 jours sont
 * comptées : au-delà, l'état est trop vieux.
 *
 * Alertes (comparées à la veille, deux sources confondues pour « nouveau ») : nouveau motif, +20 % (≥ 5 adresses),
 * adresse entrée en exclusion. Premier jour : UNE alerte « état initial ». L'envoi Telegram (une alerte groupée
 * par jour au plus, 5 exemples) est derrière `SEO_MOTIFS_ALERTE_ENABLED`, distinct de la mesure.
 * Journaux : des compteurs et des codes ; des chemins publics seulement dans l'alerte.
 */
import { LIGNES_ENRICHIES } from "../import-gsc/ameliorations";
import type { PrismaClient } from "../../../../prisma/generated/client";
import { alertesMotifs, type AlerteMotif } from "../ecran/tendances-indexation";
import { buildStub, estTableAbsente, pilotageSeoActif } from "../interrupteur";
import { CODES_MOTIF } from "./codes";

export const CLE_JOURNAL_MOTIFS = "seo:motifs-jour";
export const FENETRE_INSPECTION_JOURS = 30;
export const FENETRE_NOUVEAU_JOURS = 28;
/** Exemples calculés (journal) et exemples montrés dans l'alerte. */
export const EXEMPLES_CALCULES = 20;
export const EXEMPLES_ALERTE = 5;
const MS_JOUR = 86_400_000;

export function motifsJourActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_MOTIFS_JOUR_ENABLED"] === "true" && pilotageSeoActif(env);
}

export function alerteMotifsActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_MOTIFS_ALERTE_ENABLED"] === "true";
}

export type Comptes = Readonly<Record<string, number>>;

export interface AlerteMotifsJour {
  readonly etatInitial: boolean;
  readonly nouveaux: ReadonlyArray<{ readonly code: string; readonly nombre: number }>;
  readonly hausses: ReadonlyArray<AlerteMotif>;
  readonly entrees: { readonly nombre: number; readonly exemples: ReadonlyArray<string> };
}

/** PUR : ce qu'il y a à dire aujourd'hui. `veille === null` ou aucun code vu ⇒ premier jour. */
export function calculerAlertes(o: {
  readonly aujourdhui: Comptes;
  readonly veille: Comptes | null;
  readonly codesVus: ReadonlySet<string>;
  readonly entrees: { readonly nombre: number; readonly exemples: ReadonlyArray<string> };
}): AlerteMotifsJour {
  if (o.veille === null || o.codesVus.size === 0) {
    return { etatInitial: true, nouveaux: [], hausses: [], entrees: { nombre: 0, exemples: [] } };
  }
  const nouveaux = Object.entries(o.aujourdhui)
    .filter(([code, n]) => n > 0 && !o.codesVus.has(code))
    .map(([code, nombre]) => ({ code, nombre }))
    .sort((a, b) => a.code.localeCompare(b.code));
  const nouveauxCodes = new Set(nouveaux.map((n) => n.code));
  const hausses = alertesMotifs(o.veille, o.aujourdhui).filter((h) => !nouveauxCodes.has(h.motif));
  return { etatInitial: false, nouveaux, hausses, entrees: o.entrees };
}

/** Message groupé, ou `null` s'il n'y a rien à dire. Des codes, des nombres et au plus 5 chemins publics. */
export function messageAlerte(a: AlerteMotifsJour): { titre: string; detail: string } | null {
  if (a.etatInitial) {
    return {
      titre: "Motifs d'exclusion Google : état initial",
      detail:
        "Premier relevé quotidien des motifs d'exclusion. Les prochaines alertes seront des changements par rapport à ce jour.",
    };
  }
  const lignes: string[] = [];
  for (const n of a.nouveaux) lignes.push(`Nouveau motif « ${n.code} » : ${n.nombre} adresse(s).`);
  for (const h of a.hausses) {
    lignes.push(`Motif « ${h.motif} » en hausse de plus de 20 % : ${h.avant} → ${h.apres}.`);
  }
  if (a.entrees.nombre > 0) {
    const ex = a.entrees.exemples.slice(0, EXEMPLES_ALERTE).join(", ");
    lignes.push(
      `${a.entrees.nombre} adresse(s) sont entrées en exclusion aujourd'hui${ex ? ` — par exemple ${ex}` : ""}.`,
    );
  }
  if (lignes.length === 0) return null;
  return { titre: "Motifs d'exclusion Google : changement", detail: lignes.join("\n") };
}

/** Journal du jour (ContentGenConfig) : lu par la console et le détecteur d'e-mail, jamais recalculé. */
export interface JournalMotifsJour {
  readonly jour: string;
  readonly majLe: string;
  readonly etatInitial: boolean;
  readonly nouveaux: ReadonlyArray<string>;
  readonly hausses: ReadonlyArray<AlerteMotif>;
  readonly entrees: { readonly nombre: number; readonly exemples: ReadonlyArray<string> };
}

type PrismaMotifs = Pick<PrismaClient, "seoUrlConnue" | "seoMotifJour" | "contentGenConfig">;

export interface DepsMotifsJour {
  readonly prisma: PrismaMotifs;
  readonly alerter: (a: { titre: string; detail: string; cle: string }) => Promise<boolean>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
}

export type IssueMotifsJour =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly codes: number;
      readonly adresses: number;
      readonly alerte: "aucune" | "envoyee" | "non_envoyee" | "eteinte";
    };

const jourDate = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

export async function tacheMotifsJour(deps: DepsMotifsJour): Promise<IssueMotifsJour> {
  const env = deps.env ?? process.env;
  if (!motifsJourActif(env)) return { issue: "saute", motif: "eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "stub" };
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const jour = maintenant.toISOString().slice(0, 10);
  const minuit = jourDate(jour);
  const { prisma } = deps;

  try {
    const groupes = await prisma.seoUrlConnue.groupBy({
      by: ["dernierCode", "famille"],
      where: {
        dernierCode: { not: null },
        inspecteLe: { gte: new Date(maintenant.getTime() - FENETRE_INSPECTION_JOURS * MS_JOUR) },
      },
      _count: { _all: true },
    });
    if (groupes.length === 0) return { issue: "saute", motif: "aucune_inspection" };

    const totaux: Record<string, number> = {};
    let adresses = 0;
    for (const g of groupes) {
      if (g.dernierCode === null) continue;
      const n = g._count._all;
      totaux[g.dernierCode] = (totaux[g.dernierCode] ?? 0) + n;
      adresses += n;
    }

    // Historique AVANT d'écrire le jour : la veille et les 28 jours précédents.
    const debut = new Date(minuit.getTime() - FENETRE_NOUVEAU_JOURS * MS_JOUR);
    const passe = await prisma.seoMotifJour.findMany({
      where: { date: { gte: debut, lt: minuit }, famille: "", NOT: LIGNES_ENRICHIES },
      select: { date: true, source: true, motif: true, nombre: true },
    });
    const codesVus = new Set(passe.filter((p) => p.nombre > 0).map((p) => p.motif));
    const insp = passe.filter((p) => p.source === "inspection");
    const dernierJour = insp.reduce((m, p) => Math.max(m, p.date.getTime()), 0);
    const veille: Record<string, number> | null =
      insp.length === 0
        ? null
        : Object.fromEntries(
            insp.filter((p) => p.date.getTime() === dernierJour).map((p) => [p.motif, p.nombre]),
          );

    // Adresses entrées en exclusion aujourd'hui (code changé depuis minuit).
    const filtreEntree = {
      codeChangeLe: { gte: minuit },
      dernierCode: { not: "indexe" },
      OR: [{ codePrecedent: "indexe" }, { etatAttendu: "indexable" }],
    };
    const [nbEntrees, exemplesBruts] = await Promise.all([
      prisma.seoUrlConnue.count({ where: filtreEntree }),
      prisma.seoUrlConnue.findMany({
        where: filtreEntree,
        orderBy: { chemin: "asc" },
        take: EXEMPLES_CALCULES,
        select: { chemin: true, dernierCode: true },
      }),
    ]);

    const alertes = calculerAlertes({
      aujourdhui: totaux,
      veille,
      codesVus,
      entrees: { nombre: nbEntrees, exemples: exemplesBruts.map((e) => e.chemin) },
    });

    // Écriture : total par code (famille "") et compte par (code, famille). Idempotent.
    const ecrire = async (motif: string, famille: string, nombre: number) => {
      const m = motif.slice(0, 120);
      await prisma.seoMotifJour.upsert({
        where: {
          date_source_motif_famille: { date: minuit, source: "inspection", motif: m, famille },
        },
        create: { date: minuit, source: "inspection", motif: m, famille, nombre },
        update: { nombre },
      });
    };
    for (const [code, n] of Object.entries(totaux)) await ecrire(code, "", n);
    for (const g of groupes) {
      if (g.dernierCode !== null) await ecrire(g.dernierCode, g.famille, g._count._all);
    }

    const journal: JournalMotifsJour = {
      jour,
      majLe: maintenant.toISOString(),
      etatInitial: alertes.etatInitial,
      nouveaux: alertes.nouveaux.map((n) => n.code),
      hausses: alertes.hausses,
      entrees: {
        nombre: alertes.entrees.nombre,
        exemples: alertes.entrees.exemples.slice(0, EXEMPLES_ALERTE),
      },
    };
    const valeur = JSON.parse(JSON.stringify(journal)) as object;
    await prisma.contentGenConfig.upsert({
      where: { key: CLE_JOURNAL_MOTIFS },
      create: {
        key: CLE_JOURNAL_MOTIFS,
        value: valeur,
        description: "Motifs d'exclusion Google : dernier relevé quotidien et alertes du jour (K5)",
      },
      update: { value: valeur },
    });

    const message = messageAlerte(alertes);
    let alerte: "aucune" | "envoyee" | "non_envoyee" | "eteinte" = "aucune";
    if (message !== null) {
      if (!alerteMotifsActive(env)) alerte = "eteinte";
      else {
        const ok = await deps.alerter({ ...message, cle: `seo-motifs:${jour}` });
        alerte = ok ? "envoyee" : "non_envoyee";
      }
    }
    return { issue: "fait", codes: Object.keys(totaux).length, adresses, alerte };
  } catch (e) {
    if (estTableAbsente(e)) return { issue: "saute", motif: "table_absente" };
    throw e;
  }
}

/** Les codes canoniques connus (référence pour les tests et la console). */
export const CODES_CONNUS = CODES_MOTIF;
