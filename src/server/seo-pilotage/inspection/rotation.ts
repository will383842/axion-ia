/**
 * Rotation d'inspection d'URL (P5), tâche `inspection` du worker `seo-pilotage`.
 *
 * - Sous le quota PARTAGÉ (`quota.ts`) : usage « rotation », 1 000 par jour au plus ; une réservation par
 *   appel (atomique), donc un suivi concurrent ne peut pas être dépassé.
 * - Débit : au moins 200 ms entre deux départs (≤ 300 par minute, moitié du plafond de Google), et
 *   `APPELS_EN_PARALLELE` appels au plus en même temps : Google met environ 7 s à répondre. Départ
 *   prudent : un appel, puis un de plus à chaque réussite.
 * - Refus passager (429, 5xx, délai dépassé) : pause croissante, retour à un seul appel, page remise dans
 *   la file. `RECULS_MAX` reculs sans reprise : arrêt propre du passage.
 * - Une ligne `GscInspection` n'est écrite QUE si un champ change ; la date de dernier passage
 *   est tenue à part (Redis, `marquerVue`), sinon une page inchangée reviendrait chaque jour.
 * - Identifiants absents : arrêt propre du passage. 5 erreurs de suite : arrêt aussi (Google en panne).
 * - Une panne de base ou de Redis sur UNE page n'emporte pas le passage : la page est comptée en échec,
 *   avec une pause croissante. 5 de suite : l'erreur remonte (échec visible, avec sa cause).
 * - Arrêt du worker demandé (mise en ligne) : plus aucun départ, les pages en vol sont finies et écrites.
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
  | {
      readonly etat: "quota" | "identifiants_absents" | "erreur";
      /** Erreur qui vient de Google ou du réseau, pas de la page (5xx, délai dépassé). `quota` l'est toujours. */
      readonly passager?: boolean;
      /** Attente demandée par Google (`Retry-After`). */
      readonly attendreMs?: number;
    };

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
  /** Appels que ce passage peut encore prendre (`passage.ts`). Absent : seul le quota du jour borne. */
  readonly appelsRestants?: number;
  /** Un appel vient d'être réservé, une page vient d'être contrôlée. Une panne ici est ignorée. */
  readonly noterAppel?: () => Promise<unknown>;
  readonly noterPage?: () => Promise<unknown>;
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

/** Appels à Google en même temps, au plus. À 7 s par appel : une quarantaine par minute (Google en permet 600). */
export const APPELS_EN_PARALLELE = 5;
/** Premier recul ; doublé à chaque fois (5, 10, 20, 40 s : plus d'une minute, la fenêtre du quota de Google). */
export const RECUL_MS = 5_000;
export const RECULS_MAX = 5;
/** Google demande d'attendre plus longtemps : ce n'est pas une limite par minute, le passage s'arrête. */
export const ATTENTE_GOOGLE_MAX_MS = 120_000;
/** Après un 429, réussites nécessaires pour tenir la limite pour levée. */
export const REUSSITES_APRES_QUOTA = 20;
/** Appels au plus pour une même page dans un passage. */
export const ESSAIS_PAR_PAGE = 3;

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
  const file: Array<{ readonly page: CandidatInspection; readonly essais: number }> = choisirPages(
    candidats,
    deps.maintenant(),
    candidats.length,
  ).map((page) => ({ page, essais: 0 }));

  let enVol: ReadonlyArray<Promise<void>> = [];
  /** Fin décidée : plus aucun départ, les pages en vol se terminent. */
  let fin: ArretRotation | null = null;
  let fatale: { readonly err: unknown } | null = null;
  let largeur = 1;
  let appels = 0;
  let deSuite = 0;
  let espacer = false;
  let pause = 0;
  /** Numéro de la dernière pause : un appel parti AVANT elle n'en déclenche pas une seconde. */
  let vague = 0;
  let reculs = 0;
  let dernierRefusQuota = false;
  let reussitesDepuisRecul = 0;

  const ignorerPanne = async (f: (() => Promise<unknown>) | undefined): Promise<void> => {
    try {
      await f?.();
    } catch {
      // Un compteur d'affichage ne coupe jamais le passage.
    }
  };

  const noterReussite = (): void => {
    bilan.inspectees++;
    deSuite = 0;
    largeur = Math.min(APPELS_EN_PARALLELE, largeur + 1);
    reussitesDepuisRecul++;
    if (!dernierRefusQuota || reussitesDepuisRecul >= REUSSITES_APRES_QUOTA) reculs = 0;
  };

  /** Panne de base ou de Redis : pause croissante, un seul appel à la fois ; 5 de suite, elle remonte. */
  const panne = (err: unknown, vagueDepart: number): void => {
    // Table absente (fenêtre « deux conteneurs ») : le worker fait sauter la tâche.
    if (estTableAbsente(err)) {
      fatale ??= { err };
      return;
    }
    bilan.echecs++;
    if (vagueDepart !== vague) return;
    if (++deSuite >= ERREURS_DE_SUITE_MAX) {
      fatale ??= { err };
      return;
    }
    vague++;
    largeur = 1;
    pause = PAUSE_PANNE_MS * deSuite;
  };

  /** 429, 5xx, délai dépassé : la page n'y est pour rien, elle est remise dans la file. */
  const reculer = async (
    e: { readonly page: CandidatInspection; readonly essais: number },
    r: { readonly etat: string; readonly attendreMs?: number },
    vagueDepart: number,
  ): Promise<void> => {
    const quota = r.etat === "quota";
    if (e.essais + 1 < ESSAIS_PAR_PAGE) {
      // Pas en tête : une page que Google refuse toujours ne doit pas faire croire à une panne générale.
      file.splice(APPELS_EN_PARALLELE * 2, 0, { page: e.page, essais: e.essais + 1 });
    } else {
      bilan.echecs++;
      // Refus de quota : la page reste due. Autre refus : même règle qu'une page en erreur, plus bas.
      if (!quota) await deps.marquerVue(e.page.chemin, deps.maintenant());
    }
    if (vagueDepart !== vague) return;
    vague++;
    largeur = 1;
    dernierRefusQuota = quota;
    reussitesDepuisRecul = 0;
    const demandee = r.attendreMs ?? 0;
    if (++reculs >= RECULS_MAX || demandee > ATTENTE_GOOGLE_MAX_MS) {
      fin ??= quota ? "quota_google" : "erreurs_de_suite";
      return;
    }
    pause = Math.max(RECUL_MS * 2 ** (reculs - 1), demandee);
  };

  const controler = async (
    e: { readonly page: CandidatInspection; readonly essais: number },
    vagueDepart: number,
  ): Promise<void> => {
    const { page } = e;
    try {
      const r = await deps.inspecter(`${URL_SITE}${page.cheminRendu ?? page.chemin}`);
      if (r.etat !== "ok") {
        if (r.etat === "identifiants_absents") {
          fin ??= "identifiants_absents";
          return;
        }
        if (r.etat === "quota" || r.passager) return await reculer(e, r, vagueDepart);
        // Une page en erreur est marquée vue : sans cela elle reviendrait en tête chaque jour et
        // pourrait bloquer la rotation (5 erreurs de suite) pour toujours. Elle est retentée au
        // rappel de son rang, sans ligne écrite.
        await deps.marquerVue(page.chemin, deps.maintenant());
        bilan.echecs++;
        if (++deSuite >= ERREURS_DE_SUITE_MAX) fin ??= "erreurs_de_suite";
        return;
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
      noterReussite();
      await ignorerPanne(deps.noterPage);
    } catch (err) {
      panne(err, vagueDepart);
      // Même règle qu'une erreur de Google : marquée vue, sinon une page fautive reviendrait en tête
      // chaque jour. Jamais marquée si Google n'a pas été interrogé.
      if (!fatale) await deps.marquerVue(page.chemin, deps.maintenant()).catch(() => undefined);
    }
  };

  while (!fin && !fatale) {
    if (deps.arretDemande?.()) {
      fin = "arret_worker";
      break;
    }
    if (file.length === 0) {
      if (enVol.length === 0) break;
      await Promise.race(enVol);
      continue;
    }
    // Jamais plus d'appels en vol qu'il ne reste d'erreurs permises : 5 erreurs de suite = 5 appels, pas 9.
    if (enVol.length >= Math.min(largeur, ERREURS_DE_SUITE_MAX - deSuite)) {
      await Promise.race(enVol);
      continue;
    }
    // Après chaque attente, tout est relu : l'arrêt a pu être demandé, un refus a pu arriver.
    if (pause > 0) {
      const duree = pause;
      pause = 0;
      await deps.attendre(duree);
      continue;
    }
    if (espacer) {
      espacer = false;
      await deps.attendre(INTERVALLE_MIN_MS);
      continue;
    }
    const e = file.shift()!;
    const vagueDepart = vague;
    try {
      if (
        appels >= (deps.appelsRestants ?? Number.POSITIVE_INFINITY) ||
        (await reserverInspections(deps.magasinQuota, "rotation", 1, deps.maintenant(), {
          horsListeActif: deps.horsListeActif === true,
          famillesActif: deps.famillesActif === true,
        })) < 1
      ) {
        fin = "quota_jour";
        break;
      }
    } catch (err) {
      panne(err, vagueDepart);
      continue;
    }
    appels++;
    espacer = true;
    await ignorerPanne(deps.noterAppel);
    const vol: Promise<void> = controler(e, vagueDepart).finally(() => {
      enVol = enVol.filter((v) => v !== vol);
    });
    enVol = [...enVol, vol];
  }
  await Promise.all(enVol);
  if (fatale) throw (fatale as { readonly err: unknown }).err;
  bilan.arret = fin ?? "fini";
  return bilan;
}
