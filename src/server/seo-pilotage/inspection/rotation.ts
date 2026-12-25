/**
 * Rotation d'inspection d'URL (P5), tâche `inspection` du worker `seo-pilotage`.
 *
 * - Sous le quota PARTAGÉ (`quota.ts`) : usage « rotation », 1 400 par jour ; une réservation par
 *   appel (atomique), donc un suivi concurrent ne peut pas être dépassé.
 * - Débit : au moins 200 ms entre deux appels (≤ 300 par minute, moitié du plafond de Google).
 * - Une ligne `GscInspection` n'est écrite QUE si un champ change ; la date de dernier passage
 *   est tenue à part (Redis, `marquerVue`), sinon une page inchangée reviendrait chaque jour.
 * - Quota Google atteint ou identifiants absents : arrêt propre du passage. 5 erreurs de suite :
 *   arrêt aussi (Google en panne).
 * - Une panne de base ou de Redis sur UNE page n'emporte pas le passage : la page est comptée en échec,
 *   avec une pause croissante. 5 de suite : l'erreur remonte (échec visible, avec sa cause).
 * - Arrêt du worker demandé (mise en ligne) : arrêt propre entre deux pages, sinon le passage est coupé
 *   net, rejoué, puis déclaré en échec par BullMQ au 4e démarrage.
 *
 * Aucune requête de recherche ni donnée personnelle ici : des chemins de pages publiques.
 */
import { canoniqueDivergente, type DetailEnrichi, type ResumeEnrichi } from "./enrichis";
import { avertirEchecArchive } from "./enrichis-archive";
import { estTableAbsente } from "../interrupteur";
import { choisirPages, type CandidatInspection } from "./priorites";
import { INTERVALLE_MIN_MS, reserverInspections, type MagasinQuota } from "./quota";

export interface LigneInspection {
  readonly chemin: string;
  readonly verdict: string | null;
  readonly couverture: string | null;
  readonly canoniqueGoogle: string | null;
  readonly canoniqueDeclaree: string | null;
  readonly dernierPassageRobot: Date | null;
  // Lot 11 : optionnels (une ancienne ligne ou un résultat partiel n'en porte pas).
  readonly robotsTxtState?: string | null;
  readonly pageFetchState?: string | null;
  readonly indexingState?: string | null;
  readonly resultatsEnrichis?: ResultatsEnrichis | null;
}

/** Résumé des résultats enrichis d'une page (types détectés, erreurs, avertissements). */
export interface ResultatsEnrichis {
  readonly verdict: string | null;
  readonly types: readonly string[];
  readonly erreurs: readonly string[];
  readonly avertissements: readonly string[];
  readonly tronque?: boolean;
}

export type ResultatInspection =
  | {
      readonly etat: "ok";
      readonly resultat: Partial<Omit<LigneInspection, "chemin">>;
      /** Résultats enrichis lus dans la réponse (`null` = Google n'en a pas rendu). */
      readonly enrichis?: ReadonlyArray<ResumeEnrichi> | null;
      /** P-mesure-3 : détail pour l'archive en base (aucun résultat enrichi = ligne `_aucun`). */
      readonly detailEnrichis?: DetailEnrichi | null;
    }
  | { readonly etat: "quota" | "identifiants_absents" | "erreur" };

export type ArretRotation =
  | "fini"
  | "quota_jour"
  | "quota_google"
  | "identifiants_absents"
  | "erreurs_de_suite"
  | "arret_worker";

export interface BilanRotation {
  inspectees: number;
  ecrites: number;
  inchangees: number;
  echecs: number;
  /** P-mesure-3 : pages dont l'archive des résultats enrichis a échoué. */
  enrichisEchecs: number;
  arret: ArretRotation;
}

export interface DepsRotation {
  readonly magasinQuota: MagasinQuota;
  readonly maintenant: () => Date;
  /** K4 : inspection hors liste allumée ⇒ la rotation ne dispose plus que de 1 000 par jour. */
  readonly horsListeActif?: boolean;
  /** P-dc-7 : échantillon par famille allumé ⇒ la rotation cède 50 de plus. */
  readonly famillesActif?: boolean;
  readonly attendre: (ms: number) => Promise<void>;
  /** Vrai dès que le worker s'arrête (mise en ligne) : lu avant chaque page. */
  readonly arretDemande?: (() => boolean) | undefined;
  readonly chargerCandidats: () => Promise<CandidatInspection[]>;
  readonly derniereLigne: (chemin: string) => Promise<Omit<LigneInspection, "chemin"> | null>;
  readonly ecrireLigne: (ligne: LigneInspection) => Promise<void>;
  readonly marquerVue: (chemin: string, quand: Date) => Promise<void>;
  readonly inspecter: (url: string) => Promise<ResultatInspection>;
  /** Lot 6 : mémorise les résultats enrichis d'une page (hors base, sans migration). Optionnel. */
  readonly noterEnrichis?: (chemin: string, r: ReadonlyArray<ResumeEnrichi>) => Promise<void>;
  /** P-mesure-3 : archive en base, à chaque inspection (ligne changée ou non). Optionnel. */
  readonly archiverEnrichis?: (
    chemin: string,
    detail: DetailEnrichi,
    dernierPassageRobot: Date | null,
  ) => Promise<unknown>;
  /** Lot 6 : alerte « canonique choisie par Google ≠ canonique déclarée ». Optionnel, éteint. */
  readonly alerterCanonique?: (a: {
    readonly chemin: string;
    readonly canoniqueGoogle: string;
    readonly canoniqueDeclaree: string;
  }) => Promise<void>;
}

export const URL_SITE = "https://axion-ia.com";
export const ERREURS_DE_SUITE_MAX = 5;
/** Pause après une panne de base ou de Redis, multipliée par le nombre de pannes de suite. */
export const PAUSE_PANNE_MS = 5_000;

const instant = (d: Date | null | undefined): number | null => (d ? d.getTime() : null);

const norm = (v: string | null | undefined): string | null => v ?? null;
/**
 * Clé de comparaison des résultats enrichis, INDÉPENDANTE de l'ordre des clés : Postgres `jsonb`
 * réordonne les clés (courtes d'abord, puis octets), donc `JSON.stringify` de la ligne relue
 * ne serait jamais égal à celui du résumé calculé.
 */
const jsonEnrichis = (v: ResultatsEnrichis | null | undefined): string | null =>
  v
    ? JSON.stringify([v.verdict ?? null, v.types, v.erreurs, v.avertissements, v.tronque === true])
    : null;

/** Vrai si une ligne doit être écrite : première ligne, ou un des champs a changé. */
export function champsDifferents(
  avant: Omit<LigneInspection, "chemin"> | null,
  apres: Omit<LigneInspection, "chemin">,
): boolean {
  if (!avant) return true;
  return (
    avant.verdict !== apres.verdict ||
    avant.couverture !== apres.couverture ||
    avant.canoniqueGoogle !== apres.canoniqueGoogle ||
    avant.canoniqueDeclaree !== apres.canoniqueDeclaree ||
    instant(avant.dernierPassageRobot) !== instant(apres.dernierPassageRobot) ||
    norm(avant.robotsTxtState) !== norm(apres.robotsTxtState) ||
    norm(avant.pageFetchState) !== norm(apres.pageFetchState) ||
    norm(avant.indexingState) !== norm(apres.indexingState) ||
    jsonEnrichis(avant.resultatsEnrichis) !== jsonEnrichis(apres.resultatsEnrichis)
  );
}

export async function executerRotation(deps: DepsRotation): Promise<BilanRotation> {
  const bilan: BilanRotation = {
    inspectees: 0,
    ecrites: 0,
    inchangees: 0,
    echecs: 0,
    enrichisEchecs: 0,
    arret: "fini",
  };
  const candidats = await deps.chargerCandidats();
  const choisies = choisirPages(candidats, deps.maintenant(), candidats.length);
  let deSuite = 0;
  let premier = true;
  for (const page of choisies) {
    if (deps.arretDemande?.()) {
      bilan.arret = "arret_worker";
      return bilan;
    }
    let appelee = false;
    try {
      if (
        (await reserverInspections(deps.magasinQuota, "rotation", 1, deps.maintenant(), {
          horsListeActif: deps.horsListeActif === true,
          famillesActif: deps.famillesActif === true,
        })) < 1
      ) {
        bilan.arret = "quota_jour";
        return bilan;
      }
      if (!premier) await deps.attendre(INTERVALLE_MIN_MS);
      premier = false;
      appelee = true;
      const r = await deps.inspecter(`${URL_SITE}${page.cheminRendu ?? page.chemin}`);
      if (r.etat !== "ok") {
        if (r.etat === "quota") {
          bilan.arret = "quota_google";
          return bilan;
        }
        if (r.etat === "identifiants_absents") {
          bilan.arret = "identifiants_absents";
          return bilan;
        }
        // Une page en erreur est marquée vue : sans cela elle reviendrait en tête chaque jour et
        // pourrait bloquer la rotation (5 erreurs de suite) pour toujours. Elle est retentée au
        // rappel de son rang, sans ligne écrite.
        await deps.marquerVue(page.chemin, deps.maintenant());
        bilan.echecs++;
        if (++deSuite >= ERREURS_DE_SUITE_MAX) {
          bilan.arret = "erreurs_de_suite";
          return bilan;
        }
        continue;
      }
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
      const avant = await deps.derniereLigne(page.chemin);
      if (champsDifferents(avant, apres)) {
        await deps.ecrireLigne({ chemin: page.chemin, ...apres });
        bilan.ecrites++;
        // Alerte seulement quand la ligne change : une divergence stable n'est pas répétée.
        if (
          deps.alerterCanonique &&
          apres.canoniqueGoogle &&
          apres.canoniqueDeclaree &&
          canoniqueDivergente(apres.canoniqueGoogle, apres.canoniqueDeclaree)
        ) {
          try {
            await deps.alerterCanonique({
              chemin: page.chemin,
              canoniqueGoogle: apres.canoniqueGoogle,
              canoniqueDeclaree: apres.canoniqueDeclaree,
            });
          } catch {
            // best-effort : une alerte ne casse jamais la rotation
          }
        }
      } else {
        bilan.inchangees++;
      }
      if (deps.noterEnrichis && r.enrichis) {
        try {
          await deps.noterEnrichis(page.chemin, r.enrichis);
        } catch {
          // best-effort
        }
      }
      if (deps.archiverEnrichis && r.detailEnrichis) {
        try {
          await deps.archiverEnrichis(page.chemin, r.detailEnrichis, apres.dernierPassageRobot);
        } catch (err) {
          if (bilan.enrichisEchecs++ === 0) avertirEchecArchive(err);
        }
      }
      await deps.marquerVue(page.chemin, deps.maintenant());
      bilan.inspectees++;
      deSuite = 0;
    } catch (err) {
      // Table absente (fenêtre « deux conteneurs ») : le worker fait sauter la tâche, comme avant.
      if (estTableAbsente(err)) throw err;
      bilan.echecs++;
      if (++deSuite >= ERREURS_DE_SUITE_MAX) throw err;
      // Même règle qu'une erreur de Google : marquée vue, sinon une page fautive reviendrait en tête
      // chaque jour. Jamais marquée si Google n'a pas été interrogé.
      if (appelee) await deps.marquerVue(page.chemin, deps.maintenant()).catch(() => undefined);
      await deps.attendre(PAUSE_PANNE_MS * deSuite);
    }
  }
  return bilan;
}
