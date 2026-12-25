/**
 * Mesure avant/après des PR de CODE SEO (P-mesure-8). ÉTEINTE par défaut :
 * `SEO_MESURE_PR_ENABLED="true"` exact. Suppose le journal des déploiements alimenté
 * (`SEO_JOURNAL_DEPLOIEMENTS_ENABLED`).
 *
 * - Une ligne `SeoModification` par PR et par gabarit (`cibleType="pr"`, `cibleId`=`numéro:gabarit`,
 *   `champ`=gabarit, `appliqueeLe`=mise en ligne). Aucune migration : l'index unique partiel
 *   (cible_type, cible_id) interdit deux lignes ouvertes pour le même identifiant.
 * - Relevés J+7, J+14, J+28, faits 3 jours plus tard (retard de la Search Console), sur deux
 *   fenêtres de même longueur : [J−k, J−1] et [J+1, J+k]. Témoins : pages hors gabarit.
 * - Part indexée : seules les inspections dont le robot est passé APRÈS la mise en ligne comptent.
 * - Verdict à J+28 seulement. « nuisible » = alerte, jamais de retour arrière.
 *
 * Fichiers des PR : API publique de GitHub (dépôt public). Journaux : des nombres seulement.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { exigerColonnesRegistre } from "../actions/registre";
import { lireDeploiementsEntre } from "../adaptateur/axion-server-deploiement-journal";
import { tirerGroupe, verdict, type Fenetre, type Releve } from "../actions/mesure";
import { envoyerTelegramOuLever } from "../actions/telegram-sur";
import { ajouterJours, enDate, enJour } from "../ingestion/dates";
import { lireSommesGoogleParChemin } from "../lecture-unique/clics-google";
import { estDansGabarit, gabaritsDeFichiers, GABARIT_SITE } from "./gabarits";

export const CIBLE_PR = "pr";
export const RELEVES_PR = [7, 14, 28] as const;
const DELAI_DONNEES_JOURS = 3;
const HISTORIQUE_JOURS = 45;
/** PR lues par passage : GitHub accepte 60 appels par heure sans jeton, 5 000 avec. */
const PR_PAR_PASSAGE = 50;
const PR_PAR_PASSAGE_AVEC_JETON = 150;
/** Lectures en échec DE SUITE avant d'arrêter le passage (GitHub en panne ou quota atteint). */
const ECHECS_DE_SUITE_MAX = 5;
const TEMOINS_MAX = 30;
export const CLE_PR_VUES = "seo:mesure-pr:vues";

/** Numéro de PR d'un `cibleId` « numéro:gabarit ». */
export const numeroPr = (cibleId: string): string => cibleId.split(":")[0]!;

export type VerdictPr = "efficace" | "neutre" | "nuisible" | "indetermine";

export type BaseMesurePr = Pick<
  PrismaClient,
  "seoDeploiement" | "seoModification" | "gscPageJour" | "gscInspection" | "contentGenConfig"
>;

export interface AlertePr {
  readonly prs: ReadonlyArray<string>;
  readonly gabarit: string;
}

export interface DepsMesurePr {
  readonly prisma: BaseMesurePr;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
  /** Fichiers touchés par une PR ; `null` = illisible (reprise au passage suivant). */
  readonly fichiersPr?: (numero: number) => Promise<ReadonlyArray<string> | null>;
  /** Un message par gabarit et par passage. Lève si rien n'est parti. */
  readonly alerter?: (a: AlertePr) => Promise<void>;
}

export function mesurePrActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_MESURE_PR_ENABLED"] === "true";
}

async function fichiersGitHub(numero: number): Promise<string[] | null> {
  const jeton = process.env["GITHUB_READ_TOKEN"];
  const fichiers: string[] = [];
  try {
    for (let page = 1; page <= 3; page += 1) {
      const r = await fetch(
        `https://api.github.com/repos/will383842/axion-ia/pulls/${numero}/files?per_page=100&page=${page}`,
        {
          headers: {
            accept: "application/vnd.github+json",
            "user-agent": "seo-mesure",
            ...(jeton ? { authorization: `Bearer ${jeton}` } : {}),
          },
          signal: AbortSignal.timeout(8_000),
        },
      );
      if (!r.ok) return null;
      const lot = (await r.json()) as Array<{ filename?: unknown }>;
      for (const f of lot) if (typeof f.filename === "string") fichiers.push(f.filename);
      if (lot.length < 100) break;
    }
    return fichiers;
  } catch {
    return null;
  }
}

async function alerterTelegram(a: AlertePr) {
  await envoyerTelegramOuLever(
    `*[📉 PR_SEO_NUISIBLE]* Perte confirmée (J+14 / J+28) sur le gabarit \`${a.gabarit}\` après ` +
      `${a.prs.length} PR : ${a.prs.map((pr) => `#${pr}`).join(", ")}. Aucun retour arrière automatique.`,
  );
}

export function verdictPr(releves: ReadonlyArray<Releve>): VerdictPr {
  const v = verdict(releves);
  if (v === "non_concluant") return "indetermine";
  if (v === "amelioration") return "efficace";
  return v === "degradation_confirmee" ? "nuisible" : "neutre";
}

async function creerLignes(deps: DepsMesurePr, maintenant: Date): Promise<number> {
  const { prisma } = deps;
  const lireFichiers = deps.fichiersPr ?? fichiersGitHub;
  const { lignes: deploiements } = await lireDeploiementsEntre(
    prisma,
    new Date(maintenant.getTime() - HISTORIQUE_JOURS * 864e5),
    maintenant,
  );
  const memoire = await prisma.contentGenConfig.findUnique({ where: { key: CLE_PR_VUES } });
  const stocke = memoire?.value as { prs?: unknown; echecs?: unknown } | undefined;
  const vues = new Set<number>(Array.isArray(stocke?.prs) ? (stocke.prs as number[]) : []);
  const echecs = new Map<number, number>(
    Object.entries((stocke?.echecs ?? {}) as Record<string, number>).map(([k, n]) => [+k, n]),
  );

  const existantes = await prisma.seoModification.findMany({
    where: { cibleType: CIBLE_PR },
    select: { cibleId: true },
  });
  for (const l of existantes) vues.add(Number(numeroPr(l.cibleId)));

  // Première mise en ligne de chaque PR du journal ; les lectures déjà ratées passent en dernier, sinon
  // quelques PR illisibles bloqueraient toutes les autres.
  const duJournal = new Map<number, (typeof deploiements)[number]>();
  for (const d of deploiements) {
    for (const pr of d.prs) if (!duJournal.has(pr)) duJournal.set(pr, d);
  }
  const aLire = [...duJournal]
    .filter(([pr]) => !vues.has(pr))
    .sort(([a], [b]) => (echecs.get(a) ?? 0) - (echecs.get(b) ?? 0))
    .slice(0, process.env["GITHUB_READ_TOKEN"] ? PR_PAR_PASSAGE_AVEC_JETON : PR_PAR_PASSAGE);

  let deSuite = 0;
  let creees = 0;
  for (const [pr, d] of aLire) {
    const fichiers = await lireFichiers(pr);
    if (fichiers === null) {
      echecs.set(pr, (echecs.get(pr) ?? 0) + 1);
      deSuite += 1;
      if (deSuite >= ECHECS_DE_SUITE_MAX) break;
      continue;
    }
    deSuite = 0;
    vues.add(pr);
    const gabarits = gabaritsDeFichiers(fichiers);
    if (gabarits.length === 0) continue;
    await prisma.seoModification.createMany({
      data: gabarits.map((champ) => ({
        cibleType: CIBLE_PR,
        cibleId: `${pr}:${champ}`,
        champ,
        origine: "deploiement",
        etat: "appliquee",
        appliqueeLe: d.creeLe,
        prNumero: pr,
        shaDeploye: d.sha.slice(0, 40),
        pool: champ,
        indicateur: "clics",
      })),
    });
    creees += gabarits.length;
  }
  if (aLire.length > 0) {
    // Bornée par le journal (45 jours), jamais par un nombre : une PR oubliée serait relue sans fin.
    const value = {
      prs: [...vues].filter((pr) => duJournal.has(pr)),
      echecs: Object.fromEntries([...echecs].filter(([pr]) => duJournal.has(pr) && !vues.has(pr))),
    };
    await prisma.contentGenConfig.upsert({
      where: { key: CLE_PR_VUES },
      create: { key: CLE_PR_VUES, value },
      update: { value },
    });
  }
  return creees;
}

const vide: Fenetre = { clics: 0, impressions: 0, positionSum: 0 };

function cumuler(pages: Map<string, Fenetre>, gabarit: string): Fenetre {
  let total = vide;
  for (const [chemin, f] of pages) {
    if (!estDansGabarit(chemin, gabarit)) continue;
    total = {
      clics: total.clics + f.clics,
      impressions: total.impressions + f.impressions,
      positionSum: total.positionSum + f.positionSum,
    };
  }
  return total;
}

/** Part indexée de l'échantillon inspecté dont le robot est repassé après la mise en ligne. */
async function indexation(prisma: BaseMesurePr, gabarit: string, depuis: Date) {
  const lignes = await prisma.gscInspection.findMany({
    where: {
      dernierPassageRobot: { gte: depuis },
      ...(gabarit === GABARIT_SITE ? {} : { chemin: { startsWith: `/fr/${gabarit}` } }),
    },
    orderBy: { inspecteLe: "desc" },
    select: { chemin: true, verdict: true, dernierPassageRobot: true },
  });
  const dernier = new Map<string, boolean>();
  for (const l of lignes) {
    if (!l.dernierPassageRobot || l.dernierPassageRobot < depuis) continue;
    if (!estDansGabarit(l.chemin, gabarit) || dernier.has(l.chemin)) continue;
    dernier.set(l.chemin, l.verdict === "PASS");
  }
  return { inspectees: dernier.size, indexees: [...dernier.values()].filter(Boolean).length };
}

interface RelevePr extends Releve {
  readonly jour: number;
  readonly indexation: { readonly inspectees: number; readonly indexees: number };
}
interface MesurePr {
  readonly releves: ReadonlyArray<RelevePr>;
  readonly verdict: VerdictPr | null;
  readonly final: boolean;
}

async function mesurer(deps: DepsMesurePr, maintenant: Date): Promise<number> {
  const { prisma } = deps;
  const alerter = deps.alerter ?? alerterTelegram;
  const lignes = await prisma.seoModification.findMany({
    where: { cibleType: CIBLE_PR, etat: "appliquee" },
    orderBy: { appliqueeLe: "asc" },
    select: { id: true, cibleId: true, champ: true, appliqueeLe: true, mesureApres: true },
  });
  const sommes = new Map<string, Promise<Map<string, Fenetre>>>();
  const lire = (debut: string, fin: string) => {
    const cle = `${debut}|${fin}`;
    let s = sommes.get(cle);
    if (!s) {
      s = lireSommesGoogleParChemin(prisma, { debut: enDate(debut), fin: enDate(fin) });
      sommes.set(cle, s);
    }
    return s;
  };

  let releves = 0;
  const nuisibles = new Map<
    string,
    Array<{ pr: string; fermeture: { id: string; data: { mesureApres: never } } }>
  >();
  for (const l of lignes) {
    const deja = l.mesureApres as unknown as MesurePr | null;
    if (!l.appliqueeLe || deja?.final) continue;
    const jour = enJour(l.appliqueeLe);
    const faits = new Set((deja?.releves ?? []).map((r) => r.jour));
    const dus = RELEVES_PR.filter(
      (k) =>
        !faits.has(k) &&
        maintenant.getTime() >= enDate(ajouterJours(jour, k + DELAI_DONNEES_JOURS)).getTime(),
    );
    if (dus.length === 0) continue;

    const tous: RelevePr[] = [...(deja?.releves ?? [])];
    for (const k of dus) {
      const avant = await lire(ajouterJours(jour, -k), ajouterJours(jour, -1));
      const apres = await lire(ajouterJours(jour, 1), ajouterJours(jour, k));
      const temoins = [...avant.entries()]
        .filter(([c]) => !estDansGabarit(c, l.champ) && tirerGroupe(c) === "temoin")
        .sort(([, a], [, b]) => b.impressions - a.impressions)
        .slice(0, TEMOINS_MAX)
        .map(([c, f]) => ({ avant: f, apres: apres.get(c) ?? vide }));
      tous.push({
        jour: k,
        avant: cumuler(avant, l.champ),
        apres: cumuler(apres, l.champ),
        temoins,
        indexation: await indexation(prisma, l.champ, l.appliqueeLe),
      });
      releves += 1;
    }

    const final = tous.length >= RELEVES_PR.length;
    // Le relevé J+7 (fenêtre trop courte) informe mais ne pèse pas dans le verdict.
    const v = final ? verdictPr(tous.filter((r) => r.jour >= 14)) : null;
    const fermeture = {
      id: l.id,
      data: {
        mesureApres: { releves: tous, verdict: v, final } satisfies MesurePr as never,
        ...(final ? { etat: "mesuree", verdict: v } : {}),
      },
    };
    if (v === "nuisible") {
      const groupe = nuisibles.get(l.champ) ?? [];
      nuisibles.set(l.champ, [...groupe, { pr: numeroPr(l.cibleId), fermeture }]);
      continue;
    }
    await prisma.seoModification.update({ where: { id: fermeture.id }, data: fermeture.data });
  }

  // Une seule perte touche toutes les PR récentes du gabarit : un message par gabarit, pas un par PR.
  for (const [gabarit, lot] of nuisibles) {
    try {
      await alerter({ prs: lot.map((x) => x.pr), gabarit });
    } catch {
      continue; // alerte non partie : les lignes restent ouvertes, reprise au passage suivant
    }
    for (const { fermeture } of lot) {
      await prisma.seoModification.update({ where: { id: fermeture.id }, data: fermeture.data });
    }
  }
  return releves;
}

export async function tacheMesurePr(
  deps: DepsMesurePr,
): Promise<{ issue: "saute"; motif: string } | { issue: "fait" }> {
  if (!mesurePrActive(deps.env)) return { issue: "saute", motif: "interrupteur_eteint" };
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  await exigerColonnesRegistre(deps.prisma);
  const creees = await creerLignes(deps, maintenant);
  const releves = await mesurer(deps, maintenant);
  // eslint-disable-next-line no-console -- des nombres seulement
  console.log(`[seo-pilotage] mesure-pr : ${creees} ligne(s) créée(s), ${releves} relevé(s)`);
  return { issue: "fait" };
}
