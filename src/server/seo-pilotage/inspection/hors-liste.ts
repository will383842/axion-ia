/**
 * Tâche `inspection-hors-liste` (K4, V2-4 b) : inspecte, sous le quota PARTAGÉ (usage `hors_liste`, 400 par
 * jour), les adresses de l'inventaire qui ne sont PAS dans nos pages suivies (aucun `siteRouteId`) : celles
 * que Google connaît et que la rotation ne regarde jamais (/en/, http://, /blog/…). ~7 600 adresses en
 * ~19 jours.
 *
 * ÉTEINTE PAR DÉFAUT : sans `SEO_INSPECTION_HORS_LISTE_ENABLED="true"` EXACT (et `CONTENT_PILOTAGE_SEO`), la
 * tâche saute AVANT toute lecture, et la rotation garde ses 1 400. Allumée, la rotation cède 400
 * (`partRotation`).
 *
 * Choix (pur, `choisirHorsListe`) : 1) « à classer » jamais inspectées ; 2) vues récemment dans Search
 * Analytics ; 3) la plus ancienne inspection. Échantillon stratifié par famille (tourniquet), et une famille
 * « voulue » déjà conforme depuis moins de 60 jours ne reprend pas plus de 10 % du lot.
 *
 * Écrit `GscInspection` (`siteRouteId: null`, une ligne seulement si un champ change) ET l'inventaire
 * (motif, code, verdict, date ; ancien code gardé s'il change). Module sans appel direct à Google : le
 * client d'inspection est injecté (`inspecterAvecEtat`, `inspection/tache.ts`).
 *
 * Données : adresses publiques du site, jamais une requête de recherche ni une donnée personnelle ; le
 * journal ne porte que des nombres.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { estConforme } from "../inventaire/conformite";
import { buildStub, estTableAbsente, pilotageSeoActif } from "../interrupteur";
import { derniereLigneInspection, donneesLigneInspection } from "./donnees";
import {
  INTERVALLE_MIN_MS,
  QUOTA_PAR_USAGE,
  reserverInspections,
  type MagasinQuota,
} from "./quota";
import { recopierStatut } from "./recopie-inventaire";
import {
  champsDifferents,
  ERREURS_DE_SUITE_MAX,
  type ArretRotation,
  type LigneInspection,
  type ResultatInspection,
} from "./rotation";
import {
  archiveEnrichisActive,
  archiverEnrichis,
  avertirEchecArchive,
  type PrismaEnrichis,
} from "./enrichis-archive";

export { estConforme };

const JOUR_MS = 86_400_000;
/** Une adresse conforme inspectée depuis moins de 60 jours est « déjà bonne » : peu de place dans le lot. */
export const CONFORME_RECENT_JOURS = 60;
/** Part maximale du lot qu'une famille voulue déjà conforme peut reprendre. */
export const PART_MAX_CONFORME = 0.1;
/** « Vue récemment » dans Search Analytics. */
export const VU_RECENT_JOURS = 28;
/** Une adresse en échec passe en fin de liste pendant ce nombre de jours, puis elle est réessayée. */
export const ECHEC_RECENT_JOURS = 30;
/**
 * Réessais garantis par lot, en FIN de lot : sous le seuil des échecs de suite, un paquet d'adresses
 * toujours refusées ne peut donc pas arrêter la tâche de nouveau chaque mois.
 */
export const REESSAIS_PAR_LOT = ERREURS_DE_SUITE_MAX - 1;
/** Redis : adresse → date (ms) de son dernier échec d'inspection. */
export const CLE_ECHECS_HORS_LISTE = "gsc:inspection:hors-liste:echecs";

export function inspectionHorsListeActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_INSPECTION_HORS_LISTE_ENABLED"] === "true" && pilotageSeoActif(env);
}

export interface CandidatHorsListe {
  readonly adresse: string;
  readonly chemin: string;
  readonly famille: string;
  readonly etatAttendu: string;
  readonly vuGscPerfLe: Date | null;
  readonly inspecteLe: Date | null;
  readonly dernierCode: string | null;
  /** Jamais renseigné ici (la lecture exclut les pages suivies) : garde de sécurité du choix. */
  readonly siteRouteId?: string | null;
}

const plusAncienneDabord = (a: CandidatHorsListe, b: CandidatHorsListe): number => {
  const ta = a.inspecteLe ? a.inspecteLe.getTime() : -Infinity;
  const tb = b.inspecteLe ? b.inspecteLe.getTime() : -Infinity;
  return ta !== tb ? ta - tb : a.adresse < b.adresse ? -1 : a.adresse > b.adresse ? 1 : 0;
};

/** Tourniquet par famille (ordre de première apparition) : aucune famille ne monopolise un palier. */
function tourniquet(liste: readonly CandidatHorsListe[]): CandidatHorsListe[] {
  const seaux = new Map<string, CandidatHorsListe[]>();
  for (const c of liste) {
    const s = seaux.get(c.famille);
    if (s) s.push(c);
    else seaux.set(c.famille, [c]);
  }
  const files = [...seaux.values()];
  const sortie: CandidatHorsListe[] = [];
  for (let i = 0; sortie.length < liste.length; i++) {
    for (const f of files) if (i < f.length) sortie.push(f[i]!);
  }
  return sortie;
}

/** Choisit au plus `taille` adresses, dans l'ordre d'inspection. `echecs` : adresse → dernier échec (ms). PUR. */
export function choisirHorsListe(
  candidats: readonly CandidatHorsListe[],
  maintenant: Date,
  taille: number,
  echecs: ReadonlyMap<string, number> = new Map(),
): CandidatHorsListe[] {
  const limite = Math.floor(taille);
  if (!(limite > 0)) return [];
  const nonSuivies = candidats.filter((c) => !c.siteRouteId);
  const depuisVu = maintenant.getTime() - VU_RECENT_JOURS * JOUR_MS;
  const palier1: CandidatHorsListe[] = [];
  const palier2: CandidatHorsListe[] = [];
  const palier3: CandidatHorsListe[] = [];
  // Sans ce palier, cinq adresses toujours refusées reviendraient en tête chaque jour et arrêteraient
  // la tâche (« erreurs_de_suite ») pour toujours. Une inspection réussie depuis efface le refus.
  const enEchec: CandidatHorsListe[] = [];
  const aReessayer: CandidatHorsListe[] = [];
  const depuisEchec = maintenant.getTime() - ECHEC_RECENT_JOURS * JOUR_MS;
  for (const c of nonSuivies) {
    const echec = echecs.get(c.adresse);
    if (echec !== undefined && !(c.inspecteLe !== null && c.inspecteLe.getTime() >= echec)) {
      (echec >= depuisEchec ? enEchec : aReessayer).push(c);
    } else if (c.etatAttendu === "a_classer" && c.inspecteLe === null) palier1.push(c);
    else if (c.vuGscPerfLe !== null && c.vuGscPerfLe.getTime() >= depuisVu) palier2.push(c);
    else palier3.push(c);
  }
  const ordre = [palier1, palier2, palier3].flatMap((p) =>
    tourniquet([...p].sort(plusAncienneDabord)),
  );
  aReessayer.sort((a, b) => (echecs.get(a.adresse) ?? 0) - (echecs.get(b.adresse) ?? 0));
  const reserves = Math.min(REESSAIS_PAR_LOT, aReessayer.length, limite - 1);
  const plafondConforme = Math.max(1, Math.floor(limite * PART_MAX_CONFORME));
  const depuisConforme = maintenant.getTime() - CONFORME_RECENT_JOURS * JOUR_MS;
  const conformesParFamille = new Map<string, number>();
  const sortie: CandidatHorsListe[] = [];
  // GscInspection est indexée par chemin : une seule adresse par chemin et par lot.
  const cheminsPris = new Set<string>();
  const prendre = (c: CandidatHorsListe, max: number): void => {
    if (sortie.length >= max || cheminsPris.has(c.chemin)) return;
    const dejaBonne =
      c.inspecteLe !== null &&
      c.inspecteLe.getTime() >= depuisConforme &&
      estConforme(c.etatAttendu, c.dernierCode, c.famille);
    if (dejaBonne) {
      const n = conformesParFamille.get(c.famille) ?? 0;
      if (n >= plafondConforme) return;
      conformesParFamille.set(c.famille, n + 1);
    }
    cheminsPris.add(c.chemin);
    sortie.push(c);
  };
  for (const c of ordre) prendre(c, limite - reserves);
  for (const c of [...aReessayer, ...enEchec]) prendre(c, limite);
  return sortie;
}

/** Mémoire des échecs. Best-effort : une panne ici ne casse jamais le passage. */
export interface MemoireEchecs {
  lire(): Promise<ReadonlyMap<string, number>>;
  noter(adresse: string, quand: Date): Promise<void>;
}

export function memoireEchecsRedis(redis: {
  hgetall(cle: string): Promise<Record<string, string>>;
  hset(cle: string, champ: string, valeur: string): Promise<unknown>;
}): MemoireEchecs {
  return {
    lire: async () =>
      new Map(
        Object.entries(await redis.hgetall(CLE_ECHECS_HORS_LISTE)).map(([a, t]) => [a, Number(t)]),
      ),
    noter: async (adresse, quand) => {
      await redis.hset(CLE_ECHECS_HORS_LISTE, adresse, String(quand.getTime()));
    },
  };
}

export interface DepsHorsListe {
  readonly prisma: Pick<PrismaClient, "seoUrlConnue" | "gscInspection"> & PrismaEnrichis;
  readonly magasinQuota: MagasinQuota;
  readonly echecs?: MemoireEchecs;
  readonly inspecter: (url: string) => Promise<ResultatInspection>;
  readonly attendre: (ms: number) => Promise<void>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** Vrai dès que le worker s'arrête : lu avant chaque adresse (chaque adresse faite est déjà écrite). */
  readonly arretDemande?: (() => boolean) | undefined;
}

export type IssueHorsListe =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly inspectees: number;
      readonly ecrites: number;
      readonly inchangees: number;
      readonly echecs: number;
      /** Recopies dans l'inventaire en erreur (l'inspection, elle, a réussi). */
      readonly inventaireEchecs: number;
      /** P-mesure-3 : adresses dont l'archive des résultats enrichis a échoué. */
      readonly enrichisEchecs: number;
      readonly arret: ArretRotation;
    };

export async function tacheInspectionHorsListe(deps: DepsHorsListe): Promise<IssueHorsListe> {
  const env = deps.env ?? process.env;
  if (!inspectionHorsListeActive(env)) return { issue: "saute", motif: "eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "build_stub" };
  const maintenant = deps.maintenant ?? (() => new Date());
  const bilan = {
    inspectees: 0,
    ecrites: 0,
    inchangees: 0,
    echecs: 0,
    inventaireEchecs: 0,
    enrichisEchecs: 0,
  };
  const fin = (arret: ArretRotation): IssueHorsListe => ({ issue: "fait", ...bilan, arret });

  try {
    const [lues, suivies] = await Promise.all([
      deps.prisma.seoUrlConnue.findMany({
        where: { siteRouteId: null },
        select: {
          adresse: true,
          chemin: true,
          famille: true,
          etatAttendu: true,
          vuGscPerfLe: true,
          inspecteLe: true,
          dernierCode: true,
        },
      }),
      // Les variantes http:// et www. d'une page suivie ont le MÊME chemin : les inspecter écrirait leur
      // verdict (« redirection ») dans l'historique de la vraie page. On les laisse à la rotation.
      // ÉCART ASSUMÉ AU PLAN K4 : la famille « http_www » (redirection) n'est donc presque jamais
      // inspectée ici ; la console K6 ne doit pas laisser croire le contraire. Pour la même cause
      // (GscInspection est indexée par chemin, pas par adresse), deux adresses hors liste de même
      // chemin partageraient un historique : on ne les écrit qu'une fois la table portera l'adresse.
      deps.prisma.seoUrlConnue.findMany({
        where: { siteRouteId: { not: null } },
        select: { chemin: true },
      }),
    ]);
    const cheminsSuivis = new Set(suivies.map((s) => s.chemin));
    const candidats = lues.filter((c) => !cheminsSuivis.has(c.chemin));
    const echecs = await deps.echecs?.lire().catch(() => undefined);
    const choisies = choisirHorsListe(candidats, maintenant(), QUOTA_PAR_USAGE.hors_liste, echecs);

    let deSuite = 0;
    let premier = true;
    for (const c of choisies) {
      if (deps.arretDemande?.()) return fin("arret_worker");
      if (
        (await reserverInspections(deps.magasinQuota, "hors_liste", 1, maintenant(), {
          horsListeActif: true,
        })) < 1
      ) {
        return fin("quota_jour");
      }
      if (!premier) await deps.attendre(INTERVALLE_MIN_MS);
      premier = false;
      const r = await deps.inspecter(c.adresse);
      if (r.etat !== "ok") {
        if (r.etat === "quota") return fin("quota_google");
        if (r.etat === "identifiants_absents") return fin("identifiants_absents");
        bilan.echecs++;
        await deps.echecs?.noter(c.adresse, maintenant()).catch(() => undefined);
        if (++deSuite >= ERREURS_DE_SUITE_MAX) return fin("erreurs_de_suite");
        continue;
      }
      deSuite = 0;
      const apres: Omit<LigneInspection, "chemin"> = {
        verdict: r.resultat.verdict ?? null,
        couverture: r.resultat.couverture ?? null,
        canoniqueGoogle: r.resultat.canoniqueGoogle ?? null,
        canoniqueDeclaree: r.resultat.canoniqueDeclaree ?? null,
        dernierPassageRobot: r.resultat.dernierPassageRobot ?? null,
        robotsTxtState: r.resultat.robotsTxtState ?? null,
        pageFetchState: r.resultat.pageFetchState ?? null,
        indexingState: r.resultat.indexingState ?? null,
        resultatsEnrichis: r.resultat.resultatsEnrichis ?? null,
      };
      const avant = await derniereLigneInspection(deps.prisma, c.chemin);
      if (champsDifferents(avant, apres)) {
        await deps.prisma.gscInspection.create({
          data: { ...donneesLigneInspection({ chemin: c.chemin, ...apres }), siteRouteId: null },
        });
        bilan.ecrites++;
      } else {
        bilan.inchangees++;
      }
      // P-mesure-3 : éteint sans SEO_ENRICHIS_ARCHIVE_ENABLED ; jamais bloquant.
      if (archiveEnrichisActive(env) && r.detailEnrichis) {
        try {
          await archiverEnrichis(
            deps.prisma,
            c.chemin,
            maintenant(),
            r.detailEnrichis,
            apres.dernierPassageRobot,
          );
        } catch (err) {
          if (bilan.enrichisEchecs++ === 0) avertirEchecArchive(err);
        }
      }
      // Inventaire : à chaque inspection, même sans ligne d'historique (la date de contrôle avance).
      const quand = maintenant();
      const statut = await recopierStatut(
        deps.prisma,
        c.adresse,
        {
          couverture: apres.couverture,
          verdict: apres.verdict,
          pageFetchState: apres.pageFetchState,
        },
        quand,
      );
      if (statut === "table_absente") return { issue: "saute", motif: "table_absente" };
      if (statut === "erreur") bilan.inventaireEchecs++;
      bilan.inspectees++;
    }
    return fin("fini");
  } catch (e) {
    if (estTableAbsente(e)) return { issue: "saute", motif: "table_absente" };
    throw e;
  }
}
