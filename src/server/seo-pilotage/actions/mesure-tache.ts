/**
 * Tâche `mesure-effets` (P15 branché, lot 4). INJECTÉE dans le worker comme le panel GEO : le
 * worker garde la garde d'interrupteur (`CONTENT_PILOTAGE_SEO`) et le saut « table absente ».
 *
 * Pour chaque modification appliquée d'un article (`SeoModification`), deux relevés (trois, J+7,
 * J+14 et J+28, avec `SEO_VERIFICATEUR_ENABLED` : cf. `verificateur.ts`) :
 *   - J+21 puis J+28 (plus 3 jours : la Search Console publie avec du retard) ;
 *   - fenêtre « avant » = [J−31, J−3], fenêtre « après » = [J+3, J+21] ou [J+3, J+28] ;
 *   - témoins = pages jamais modifiées récemment, tirées par `tirerGroupe` (même hachage que le
 *     reste du pilotage), figées au premier relevé pour que J+28 compare la même population.
 * Le verdict vient de `verdict()` (module pur). Le retour arrière n'a lieu que si
 * `retourAutomatique(verdict, retour_auto)` : réglage `retour_auto` de `ContentGenConfig`,
 * ÉTEINT par défaut (seul `true` ou `{ "actif": true }` l'allume).
 *
 * Idempotent : un relevé déjà écrit n'est jamais refait ; une mesure finale n'est jamais reprise.
 * Aucune migration : les colonnes `mesure_avant`, `mesure_apres` et `groupe` existent déjà.
 * Jamais de requête de recherche ni d'URL complète dans les journaux : des nombres seulement.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { normaliserChemin } from "../donnees";
import { exigerColonnesRegistre } from "./registre";
import { typePageDepuisChemin } from "../donnees/types-page";
import { ajouterJours, enDate, enJour } from "../ingestion/dates";
import { MISES_A_JOUR_GOOGLE, type MiseAJourGoogle } from "../donnees/mises-a-jour-google";
import { lireClicsGoogleParChemin, type SommeClics } from "../lecture-unique/clics-google";
import { annulerModification, type TxAnnulation } from "./annuler";
import { envoyerTelegramOuLever } from "./telegram-sur";
import {
  calendrierReleves,
  fenetrePerturbee,
  verdictChiffre,
  verificateurActif,
  RELEVES_HISTORIQUES,
  type VerdictChiffre,
} from "./verificateur";
import {
  estAnnulable,
  JOURS_ATTENTE_REEXPLORATION,
  NON_REEXPLOREE,
  TYPE_PAGE_CORRIGEE,
  TYPES_HORS_REGISTRE_RECETTES,
  TYPES_MESURES,
} from "./types-mesures";
import {
  retourAutomatique,
  tirerGroupe,
  verdict,
  type Fenetre,
  type PageTemoin,
  type Releve,
  type Verdict,
} from "./mesure";

export type BaseMesure = Pick<
  PrismaClient,
  "seoModification" | "gscPageJour" | "gscInspection" | "contentGenConfig" | "$transaction"
>;

export type ResultatRetour = { readonly ok: true } | { readonly ok: false; readonly motif: string };

export interface DepsMesure {
  readonly prisma: BaseMesure;
  readonly maintenant?: () => Date;
  /** Retour arrière d'une modification (par défaut : `annulerModification` en transaction). */
  readonly annuler?: (modificationId: string) => Promise<ResultatRetour>;
  /**
   * Alerte d'une perte confirmée sur une page statique (lot 23). Par défaut : Telegram, sans
   * URL complète ni requête (chemin relatif et champ seulement).
   */
  readonly alerter?: (a: { readonly chemin: string; readonly champ: string }) => Promise<void>;
  /** Chemins du registre des pages statiques (par défaut : le registre versionné). */
  readonly cheminsRegistre?: ReadonlyArray<string>;
  /** Premier passage du robot de Google sur `chemin` à partir de `depuis` (par défaut : `gsc_inspections`). */
  readonly reexploration?: (chemin: string, depuis: Date) => Promise<Date | null>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** Calendrier des mises à jour de Google (verdict « perturbé » du vérificateur). */
  readonly misesAJour?: ReadonlyArray<MiseAJourGoogle>;
}

/** Seul l'article est annulable (cf. `types-mesures.ts`) ; tout autre type est mesuré seulement. */
export const TYPE_PAGE_STATIQUE_MESURE = "page_statique";
export const RAISON_A_REVENIR = "a_revenir";

async function alerterParDefaut(a: {
  readonly chemin: string;
  readonly champ: string;
}): Promise<void> {
  await envoyerTelegramOuLever(
    `*[📉 META_STATIQUE_A_REVENIR]* Perte confirmée (deux relevés de suite) après ` +
      (a.champ === "correction"
        ? "une correction du registre des recettes sur "
        : `la réécriture du champ ${a.champ} de `) +
      `\`${a.chemin}\`. Aucun retour arrière automatique : à reprendre à la main.`,
  );
}

export type IssueMesure =
  { readonly issue: "saute"; readonly motif: string } | { readonly issue: "fait" };

export const CLE_RETOUR_AUTO = "retour_auto";
export const DECIDE_PAR_MESURE = "mesure_auto";
export const RELEVES_JOURS = [21, 28] as const;
/** Retard de publication des données de la Search Console. */
export const DELAI_DONNEES_JOURS = 3;
const TYPE_RECHERCHE = "web";
const MODIFICATIONS_MAX = 50;
const TEMOINS_MAX = 30;
const CANDIDATS_TEMOINS_MAX = 500;
const HISTORIQUE_JOURS = 90;
/** Une page modifiée depuis ce délai n'est jamais un témoin. */
const EXCLUSION_TEMOIN_JOURS = 60;

/** `retour_auto` : seul `true` ou `{ actif: true }` allume. Tout le reste est éteint. */
export function retourAutoDepuisValeur(valeur: unknown): boolean {
  if (valeur === true) return true;
  return (
    typeof valeur === "object" &&
    valeur !== null &&
    !Array.isArray(valeur) &&
    (valeur as Record<string, unknown>)["actif"] === true
  );
}

interface MesureAvantStockee {
  readonly avant: Fenetre;
  readonly temoins: ReadonlyArray<{ readonly chemin: string; readonly avant: Fenetre }>;
}
interface ReleveStocke {
  readonly jour: number;
  readonly apres: Fenetre;
  readonly temoins: ReadonlyArray<{ readonly chemin: string; readonly apres: Fenetre }>;
}
export interface MesureApresStockee {
  readonly releves: ReadonlyArray<ReleveStocke>;
  readonly verdict: Verdict | typeof NON_REEXPLOREE;
  readonly final: boolean;
  readonly retour?: string;
  /** Date du dernier relevé (ISO), lue par le disjoncteur (P-autonomie-10). Absente des anciennes lignes. */
  readonly mesureeLe?: string;
  /** Lot 28 : premier passage du robot à partir de la mise en ligne (ISO). Absent des anciennes lignes. */
  readonly reexploreeLe?: string | null;
  /** Page statique : l'alerte de perte est-elle partie ? */
  readonly alerte?: boolean;
  /** Fermée avant l'heure : la page est partie en 301 (fusion ou redirection), ses clics ne disent plus rien. */
  readonly fermee?: "fusion";
  /** O6 : verdict chiffré (calendrier J+7 / J+14 / J+28 seulement). */
  readonly verificateur?: VerdictChiffre;
}

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function lireAvant(v: unknown): MesureAvantStockee | null {
  if (!estObjet(v) || !estObjet(v["avant"]) || !Array.isArray(v["temoins"])) return null;
  return v as unknown as MesureAvantStockee;
}
function lireApres(v: unknown): MesureApresStockee | null {
  if (!estObjet(v) || !Array.isArray(v["releves"])) return null;
  return v as unknown as MesureApresStockee;
}

const enFenetre = (s: SommeClics | undefined): Fenetre => ({
  clics: s?.clics ?? 0,
  impressions: s?.impressions ?? 0,
  positionSum: s?.positionSum ?? 0,
});

async function sommer(
  prisma: BaseMesure,
  debut: string,
  fin: string,
  chemins?: ReadonlyArray<string>,
  limite?: number,
): Promise<Map<string, Fenetre>> {
  const lignes = await lireClicsGoogleParChemin(prisma, {
    debut: enDate(debut),
    fin: enDate(fin),
    typeRecherche: TYPE_RECHERCHE,
    chemins,
    limite,
  });
  return new Map(lignes.map((l) => [l.chemin, enFenetre(l)]));
}

async function annulerParDefaut(
  prisma: BaseMesure,
  modificationId: string,
): Promise<ResultatRetour> {
  return prisma.$transaction(async (tx) => {
    // Verrouille la ligne et la relit : fermée entre-temps par une fusion, son texte n'est pas rendu.
    const ouverte = await tx.seoModification.updateMany({
      where: { id: modificationId, verdict: null },
      data: { groupe: "traite" },
    });
    if (ouverte.count !== 1) return { ok: false, motif: "deja_fermee" } as const;
    return annulerModification(tx as unknown as TxAnnulation, modificationId, DECIDE_PAR_MESURE);
  });
}

/**
 * Écrit un relevé seulement si la mesure est encore ouverte (`verdict` vide). Une fusion d'article a pu la
 * fermer depuis sa lecture : sa fermeture n'est jamais écrasée.
 */
async function ecrireReleve(
  prisma: BaseMesure,
  id: string,
  data: Parameters<BaseMesure["seoModification"]["update"]>[0]["data"],
): Promise<void> {
  try {
    await prisma.seoModification.update({ where: { id, verdict: null }, data });
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code !== "P2025") throw e;
  }
}

async function reexplorationParDefaut(
  prisma: BaseMesure,
  chemin: string,
  depuis: Date,
): Promise<Date | null> {
  const l = await prisma.gscInspection.findFirst({
    where: { chemin, dernierPassageRobot: { gte: depuis } },
    orderBy: { dernierPassageRobot: "asc" },
    select: { dernierPassageRobot: true },
  });
  return l?.dernierPassageRobot ?? null;
}

/**
 * La page a-t-elle reçu une redirection 301 qui touche ses fenêtres de mesure ? Ses clics comptent
 * alors ceux de l'ancienne adresse. Une redirection annulée depuis compte aussi : elle en a apporté.
 */
async function aRecuUneRedirection(
  prisma: BaseMesure,
  chemin: string,
  debut: string,
  fin: string,
): Promise<boolean> {
  const r = await prisma.seoModification.findFirst({
    where: {
      cibleType: "redirection_301",
      url: chemin,
      appliqueeLe: { gte: enDate(debut), lt: enDate(ajouterJours(fin, 1)) },
    },
    select: { id: true },
  });
  return r !== null;
}

/**
 * Fenêtre « après » du relevé `jourK` : elle démarre 3 jours après la réexploration (retard de
 * publication de la Search Console), jamais avant ; sa fin est J+k, repoussée pour garder au moins
 * 7 jours de données. Sans réexploration connue (ancienne ligne) : départ à J+3 comme avant.
 */
export function fenetreApres(
  jourModif: string,
  jourK: number,
  reexploreeJour: string | null,
): { readonly debut: string; readonly fin: string } {
  const debut = ajouterJours(reexploreeJour ?? jourModif, DELAI_DONNEES_JOURS);
  const finNominale = ajouterJours(jourModif, jourK);
  const finMin = ajouterJours(debut, 6);
  return { debut, fin: finNominale >= finMin ? finNominale : finMin };
}

export async function tacheMesureEffets(deps: DepsMesure): Promise<IssueMesure> {
  const { prisma } = deps;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const annuler = deps.annuler ?? ((id: string) => annulerParDefaut(prisma, id));
  const alerter = deps.alerter ?? alerterParDefaut;
  const actif = verificateurActif(deps.env);
  const misesAJour = deps.misesAJour ?? MISES_A_JOUR_GOOGLE;
  const reexploration =
    deps.reexploration ?? ((c: string, d: Date) => reexplorationParDefaut(prisma, c, d));

  await exigerColonnesRegistre(prisma);
  const config = await prisma.contentGenConfig.findUnique({ where: { key: CLE_RETOUR_AUTO } });
  const retourAuto = retourAutoDepuisValeur(config?.value);

  const plusTot = new Date(maintenant.getTime() - HISTORIQUE_JOURS * 24 * 3600 * 1000);
  const lireMods = (cibleType: string | { in: string[] }) =>
    prisma.seoModification.findMany({
      where: {
        cibleType,
        etat: { in: ["appliquee", "mesuree"] },
        appliqueeLe: { not: null, gte: plusTot },
      },
      orderBy: { appliqueeLe: "asc" },
      take: MODIFICATIONS_MAX * 4,
      select: {
        id: true,
        cibleType: true,
        champ: true,
        url: true,
        appliqueeLe: true,
        mesureAvant: true,
        mesureApres: true,
      },
    });
  // Les lignes du registre des recettes passent APRÈS : elles ne retardent aucun autre type.
  const historiques = await lireMods({ in: [...TYPES_HORS_REGISTRE_RECETTES] });
  const corrigees = await lireMods(TYPE_PAGE_CORRIGEE);
  const mods = [...new Map([...historiques, ...corrigees].map((m) => [m.id, m])).values()];

  // Pages modifiées récemment (toutes causes) : jamais des témoins.
  const recentes = await prisma.seoModification.findMany({
    where: {
      cibleType: { in: [...TYPES_MESURES] },
      proposeeLe: {
        gte: new Date(maintenant.getTime() - EXCLUSION_TEMOIN_JOURS * 24 * 3600 * 1000),
      },
    },
    select: { url: true },
  });
  const exclus = new Set<string>();
  for (const r of recentes) {
    const c = r.url ? normaliserChemin(r.url) : null;
    if (c) exclus.add(c);
  }
  for (const m of mods) {
    const c = m.url ? normaliserChemin(m.url) : null;
    if (c) exclus.add(c);
  }
  // Les pages statiques du registre ne servent jamais de témoins, quel que soit l'âge de la ligne.
  const { cheminsDuRegistre } = await import("../mesure-meta/registre");
  for (const c of deps.cheminsRegistre ?? cheminsDuRegistre()) exclus.add(c);

  let traitees = 0;
  let retours = 0;
  let pertesStatiques = 0;
  let nonReexplorees = 0;
  for (const m of mods) {
    if (traitees >= MODIFICATIONS_MAX) break;
    const chemin = m.url ? normaliserChemin(m.url) : null;
    if (!chemin || !m.appliqueeLe) continue;
    const deja = lireApres(m.mesureApres);
    if (deja?.final) {
      // Alerte de perte non partie (Telegram en panne) : la mesure est close, seul le message repart.
      if (deja.alerte === false && deja.retour === RAISON_A_REVENIR) {
        try {
          await alerter({ chemin, champ: m.champ });
          const stocke: MesureApresStockee = { ...deja, alerte: true };
          await prisma.seoModification.update({
            where: { id: m.id },
            data: { mesureApres: stocke as never },
          });
        } catch {
          // Toujours en panne : nouvel essai au passage suivant.
        }
      }
      continue;
    }
    const faits = new Set((deja?.releves ?? []).map((r) => r.jour));
    const jourModif = enJour(m.appliqueeLe);

    // Lot 28 : le point de départ est la réexploration, pas la mise en ligne. Une ligne déjà
    // entamée avant ce lot (relevés sans `reexploreeLe`) garde l'ancien départ (J+3).
    const ancienne = (deja?.releves.length ?? 0) > 0 && deja?.reexploreeLe === undefined;
    let reexploreeLe: Date | null = null;
    if (!ancienne) {
      if (typeof deja?.reexploreeLe === "string") {
        reexploreeLe = new Date(deja.reexploreeLe);
      } else {
        try {
          reexploreeLe = await reexploration(chemin, m.appliqueeLe);
        } catch {
          continue; // lecture indisponible : on réessaie au prochain passage, jamais « neutre »
        }
      }
      if (!reexploreeLe) {
        if (maintenant.getTime() >= m.appliqueeLe.getTime() + JOURS_ATTENTE_REEXPLORATION * 864e5) {
          nonReexplorees += 1;
          traitees += 1;
          const stocke: MesureApresStockee = {
            releves: [],
            verdict: NON_REEXPLOREE,
            final: true,
            reexploreeLe: null,
          };
          await ecrireReleve(prisma, m.id, {
            mesureApres: stocke as never,
            verdict: NON_REEXPLOREE,
            indicateur: "clics",
            pool: typePageDepuisChemin(chemin),
          });
        }
        continue;
      }
    }
    const reexploreeJour = reexploreeLe ? enJour(reexploreeLe) : null;
    const fin = (k: number) => fenetreApres(jourModif, k, reexploreeJour).fin;
    // Tous les relevés échus, dans l'ordre : une tâche en retard rattrape J+21 puis J+28.
    const calendrier = calendrierReleves(faits, actif);
    const dus = calendrier.filter(
      (k) =>
        !faits.has(k) &&
        maintenant.getTime() >= enDate(ajouterJours(fin(k), DELAI_DONNEES_JOURS)).getTime(),
    );
    if (dus.length === 0) continue;
    // Jamais un relevé sans les précédents (deux relevés consécutifs exigés).
    if (dus[0] !== calendrier.find((k) => !faits.has(k))) continue;
    traitees += 1;

    // Fenêtre « avant » et témoins : figés au premier relevé.
    let avantStocke = lireAvant(m.mesureAvant);
    const debutAvant = ajouterJours(jourModif, -31);
    const finAvant = ajouterJours(jourModif, -3);
    if (!avantStocke) {
      const pages = await sommer(prisma, debutAvant, finAvant, undefined, CANDIDATS_TEMOINS_MAX);
      const temoins = [...pages.entries()]
        .filter(([c]) => c !== chemin && !exclus.has(c) && tirerGroupe(c) === "temoin")
        .slice(0, TEMOINS_MAX)
        .map(([c, avant]) => ({ chemin: c, avant }));
      const avantPage = (await sommer(prisma, debutAvant, finAvant, [chemin])).get(chemin) ?? {
        clics: 0,
        impressions: 0,
        positionSum: 0,
      };
      avantStocke = { avant: avantPage, temoins };
      await prisma.seoModification.update({
        where: { id: m.id },
        data: { groupe: "traite", mesureAvant: avantStocke as never },
      });
    }

    const vide: Fenetre = { clics: 0, impressions: 0, positionSum: 0 };
    const stockeAvant = avantStocke;
    const chemins = [chemin, ...stockeAvant.temoins.map((t) => t.chemin)];
    let releves: ReleveStocke[] = [...(deja?.releves ?? [])];
    for (const jourK of dus) {
      const f = fenetreApres(jourModif, jourK, reexploreeJour);
      const apres = await sommer(prisma, f.debut, f.fin, chemins);
      releves.push({
        jour: jourK,
        apres: apres.get(chemin) ?? vide,
        temoins: stockeAvant.temoins.map((t) => ({
          chemin: t.chemin,
          apres: apres.get(t.chemin) ?? vide,
        })),
      });
    }
    releves = releves.sort((a, b) => a.jour - b.jour);

    const pourVerdict: Releve[] = releves.map((r) => ({
      avant: stockeAvant.avant,
      apres: r.apres,
      temoins: r.temoins.map((t): PageTemoin => ({
        avant: stockeAvant.temoins.find((x) => x.chemin === t.chemin)?.avant ?? vide,
        apres: t.apres,
      })),
    }));
    let v = verdict(pourVerdict);
    const final = calendrier.every((k) => releves.some((r) => r.jour === k));
    let chiffre: VerdictChiffre | undefined;
    const dernier = releves[releves.length - 1];
    if (calendrier !== RELEVES_HISTORIQUES && dernier) {
      chiffre = verdictChiffre({
        jour: dernier.jour,
        final,
        releve: pourVerdict[pourVerdict.length - 1]!,
        verdict: v,
        perturbe: fenetrePerturbee(debutAvant, fin(dernier.jour), misesAJour),
      });
      // Perturbé ou porté par les témoins : jamais compté comme succès ni échec, jamais annulé.
      if (chiffre.etat === "perturbe" || (final && chiffre.etat === "indetermine"))
        v = "non_concluant";
    }

    // Page d'arrivée d'une 301 : une hausse (ou une stabilité) peut venir de l'ancienne adresse. Elle
    // n'est donc jamais une preuve du mode automatique. Une baisse, elle, reste une baisse.
    if (
      final &&
      (v === "neutre" || v === "amelioration") &&
      (m.cibleType === "article" || m.cibleType === TYPE_PAGE_CORRIGEE) &&
      (await aRecuUneRedirection(prisma, chemin, debutAvant, fin(calendrier.at(-1)!)))
    ) {
      v = "non_concluant";
      if (chiffre) chiffre = { ...chiffre, etat: "indetermine" };
    }

    let retour: string | undefined;
    let alerte: boolean | undefined;
    const nonAnnulable = !estAnnulable(m.cibleType);
    if (nonAnnulable) {
      // Type non annulable : JAMAIS de retour arrière (le texte vit dans le code). Une perte
      // confirmée est marquée « à revenir » et signalée ; un humain la reprend dans le code.
      if (final && v === "degradation_confirmee") {
        retour = RAISON_A_REVENIR;
        pertesStatiques += 1;
        try {
          await alerter({ chemin, champ: m.champ });
          alerte = true;
        } catch {
          alerte = false;
        }
      }
    } else if (final && retourAutomatique(v, retourAuto)) {
      try {
        const r = await annuler(m.id);
        retour = r.ok ? "annulee" : r.motif;
        if (r.ok) retours += 1;
      } catch {
        retour = "erreur";
      }
    }

    const stocke: MesureApresStockee = {
      releves,
      verdict: v,
      final,
      mesureeLe: maintenant.toISOString(),
      ...(retour ? { retour } : {}),
      ...(alerte !== undefined ? { alerte } : {}),
      ...(chiffre ? { verificateur: chiffre } : {}),
      ...(reexploreeLe ? { reexploreeLe: reexploreeLe.toISOString() } : {}),
    };
    await ecrireReleve(prisma, m.id, {
      mesureApres: stocke as never,
      ...(nonAnnulable && retour === RAISON_A_REVENIR ? { raison: RAISON_A_REVENIR } : {}),
      temoinGele: { chemins: stockeAvant.temoins.map((t) => t.chemin) },
      ...(final ? { verdict: v, indicateur: "clics", pool: typePageDepuisChemin(chemin) } : {}),
    });
  }

  // eslint-disable-next-line no-console -- des nombres seulement, aucun texte ni URL
  console.log(
    `[seo-pilotage] mesure-effets : ${traitees} modification(s) mesurée(s), ${retours} retour(s) arrière, ` +
      `${pertesStatiques} perte(s) signalée(s) (types non annulables), ${nonReexplorees} non réexplorée(s)` +
      (retourAuto ? "" : " (retour_auto éteint)"),
  );
  return { issue: "fait" };
}
