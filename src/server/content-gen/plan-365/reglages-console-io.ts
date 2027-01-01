/**
 * Plan 2027 piloté depuis la console — lectures et écritures (Prisma). Aucune migration :
 * `ContentGenConfig` et `ContentGenJob` existants. SANS "use server" : chaque export serait sinon
 * un point d'entrée appelable ; les droits (super_admin) sont vérifiés par les Server Actions
 * (`actions/content-gen/plan-2027-console.ts`), qui passent ici l'acteur.
 *
 * Rien n'est jamais ramené en silence à un défaut : une valeur hors bornes est refusée AVANT toute
 * écriture, avec un message.
 */

import { noteEstUnRetrait } from "../publication/retrait-marque";
import { HORS_ATTENTE_SANS_TEXTE } from "../queue/budget-article-motif";
import { Queue } from "bullmq";
import { Prisma, type ContentGenJobStatus } from "../../../../prisma/generated/client";
import { prisma } from "@/lib/prisma";
import {
  persistContentGenConfig,
  readContentGenConfigDirect,
  readKillSwitchFailSafe,
} from "../config-store";
import {
  CLE_INSTANTANE_DRAPEAUX_PLAN_2027,
  construireInstantane,
  envAvecInstantane,
  lireInstantane,
  type LectureInstantane,
} from "./instantane-drapeaux";
import {
  appliqueBudget,
  appliqueGeneration,
  appliquePublication,
  CLE_BUDGET_JOUR_USD,
  CLE_PLAFOND_GENERATION,
  CLE_PLAFOND_PUBLICATION,
} from "../plafonds-console";
import {
  CLE_PLAFOND_SECURITE,
  plafondDepuisCapGeneration,
} from "../porte-qualite/plafond-securite";
import { CONTENT_GEN_JOB_OPTIONS } from "../queue/job-options";
import {
  articlesMaxSousRelecture,
  relectureObligatoire,
  type PolitiquesRelecture,
} from "../quality/relecture-obligatoire";
import { lireArticlesPublies, lireContenusEnFile } from "./controle-doublon-io";
import {
  construireFileTitres,
  compterParEtat,
  type JobTitreVue,
  type LigneFileTitre,
} from "./file-titres";
import {
  chargeUtilePlan365,
  cadencePlan365,
  cleIdempotencePlan365,
  ENV_PLAN_365_PAR_JOUR,
  FILE_RELECTURE_FENETRE_JOURS,
  plan365Allume,
  PREFIXE_CLE_PLAN_365,
  preControleSujet,
} from "./plan-365";
import { lireBudgetPlan365 } from "./plan-365-io";
import { lireDerniereIssuePlan365, type DerniereIssuePlan365 } from "./derniere-issue-io";
import { PREFIXE_SUSPENSION_PLAN, type BudgetCout } from "./reprise";
import {
  DRAPEAU_PUBLICATION_AUTO_PLAN_365,
  publicationAutoPlan365Allumee,
} from "./publication-auto";
import {
  ajouterAuJournal,
  BORNES_BUDGET_JOUR_USD,
  BORNES_PLAFOND_GENERAL,
  CLE_PLAN_2027_REGLAGES,
  cleIdempotenceEssaiPlan2027,
  CREE_PAR_ESSAI_PLAN_2027,
  etatPlan2027,
  CONTENUS_API_PAR_JOUR_BORNES,
  lireReglagesPlan2027,
  parJourEffectif,
  MARQUEUR_ESSAI_PLAN_2027,
  PLAN_PAR_JOUR,
  PREFIXE_CLE_ESSAI_PLAN_2027,
  STATUTS_ESSAI_EN_COURS,
  STATUTS_ESSAI_RELANCABLES,
  validerEntier,
  validerMontantUsd,
  type EtatPlan2027,
  type ReglagesPlan2027,
} from "./reglages-console";
import {
  CLE_REGLAGE_CHAINE,
  contenusApiParJour,
  coutMaxParContenuUsd,
  lireReglageChaine,
  type ReglageChaine,
} from "../chaine/journee";
import {
  parJourEnvHorsBornes,
  parJourEnvValide,
  generationEffectivePlan,
  plafondEffectifPlan,
  reglageChaineModifie,
  relectureBrideLePlan,
  validerContenusApi,
  voieSuivie,
  type PlafondEffectifPlan,
  type VoieSuivie,
} from "./voie-et-plafond";
import { budgetPermetUnArticle } from "./reprise";
import { PLAN_COMPLET } from "./plan-complet";
import { secteurDuSujet } from "./rubrique";
import type { SujetPlan365 } from "./types";
import { lirePlanEffectif } from "./jours-deplaces-io";

/**
 * Saisie d'un formulaire refusé, renvoyée telle quelle (texte) pour que l'écran la ré-affiche :
 * React 19 remet le formulaire à zéro après toute action, refus compris.
 */
export interface SaisieRenvoyee {
  readonly parJour?: string;
  readonly generation?: string;
  readonly budgetUsd?: string;
  readonly contenusApiParJour?: string;
}

export type ResultatReglage =
  | { readonly ok: true; readonly message: string }
  | { readonly ok: false; readonly message: string; readonly saisie?: SaisieRenvoyee };

export interface ActeurConsole {
  readonly userId: string;
  readonly email: string;
}

export interface EcranPlan2027 {
  readonly etat: EtatPlan2027;
  readonly coupeCircuitEnvAllume: boolean;
  /** Drapeaux du worker (instantané daté) : connu, ou « serveur inconnu » (absent / trop vieux). */
  readonly serveur: LectureInstantane;
  readonly reglages: ReglagesPlan2027;
  readonly parJourAffiche: number;
  readonly plafonds: {
    readonly planParJour: { readonly valeur: number; readonly origine: "console" | "defaut" };
    readonly generation: {
      readonly saisie: number | null;
      readonly appliquee: number | null;
      readonly brideur: string;
    };
    readonly budgetUsd: {
      readonly saisie: number | null;
      readonly applique: number;
      readonly brideur: string;
    };
  };
  readonly lectureSeule: {
    readonly relectureObligatoire: boolean;
    readonly articlesMaxJourSousRelecture: number;
    readonly publicationAutoAllumee: boolean;
    readonly drapeauPublicationAuto: string;
  };
  readonly file: ReadonlyArray<LigneFileTitre>;
  readonly comptes: ReturnType<typeof compterParEtat>;
  readonly essai: { readonly enCours: boolean; readonly statut: string | null };
  /** Voie que suivra un sujet : chaîne ou ancien générateur, et pourquoi. */
  readonly voie: VoieSuivie;
  readonly chaine: {
    readonly reglage: ReglageChaine;
    readonly contenusApiParJour: number;
    readonly bornes: { readonly min: number; readonly max: number; readonly defaut: number };
  };
  /** Plafond EFFECTIF du plan et ce qui le bride (remplace le « 5 » en dur). */
  readonly plafondEffectif: PlafondEffectifPlan;
  /** Origine du nombre par jour : base (console), variable d'environnement, ou 5 par défaut. */
  readonly origineParJour: "console" | "environnement" | "defaut";
  /** Valeur de CONTENT_PLAN_365_PAR_JOUR présente mais hors bornes (donc ignorée), sinon null. */
  readonly parJourEnvIgnore: string | null;
  /** Issue du dernier tick du plan (null : aucun tick enregistré ou lecture impossible). */
  readonly derniereIssue: DerniereIssuePlan365 | null;
  /** Jobs du plan reportés par la chaîne (en file, `chaine_reportee`). */
  readonly reportes: number;
  /** Jobs du plan suspendus à la main (retour arrière). */
  readonly suspendus: number;
  /** Budget restant du jour et du mois ; `non_applicable` hors chemin Claude ; null = illisible. */
  readonly budgetRestant: BudgetCout | "non_applicable" | null;
}

function nombreOuNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

export async function lireEcranPlan2027(
  envSite: Readonly<Record<string, string | undefined>> = process.env,
  maintenant: Date = new Date(),
): Promise<EcranPlan2027> {
  const [
    brutReglages,
    genBase,
    budgetBase,
    politiques,
    brutChaine,
    publieBase,
    brutInstantane,
    porteBase,
    enAttente,
    lignes,
  ] = await Promise.all([
    readContentGenConfigDirect<unknown>(CLE_PLAN_2027_REGLAGES, null),
    readContentGenConfigDirect<unknown>(CLE_PLAFOND_GENERATION, null),
    readContentGenConfigDirect<unknown>(CLE_BUDGET_JOUR_USD, null),
    readContentGenConfigDirect<PolitiquesRelecture>("policies", {}),
    readContentGenConfigDirect<unknown>(CLE_REGLAGE_CHAINE, null),
    readContentGenConfigDirect<unknown>(CLE_PLAFOND_PUBLICATION, null),
    readContentGenConfigDirect<unknown>(CLE_INSTANTANE_DRAPEAUX_PLAN_2027, null),
    readContentGenConfigDirect<unknown>(CLE_PLAFOND_SECURITE, null),
    prisma.contentGenJob.count({
      where: {
        status: "needs_review",
        ...HORS_ATTENTE_SANS_TEXTE,
        idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 },
        // Même fenêtre que le worker (`compterEnAttenteRelecture` de plan-365-io) : l'écran compte ce que le plan compte.
        createdAt: {
          gte: new Date(maintenant.getTime() - FILE_RELECTURE_FENETRE_JOURS * 86_400_000),
        },
      },
    }),
    prisma.contentGenJob.findMany({
      where: {
        OR: [
          { idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 } },
          { idempotencyKey: { startsWith: PREFIXE_CLE_ESSAI_PLAN_2027 } },
        ],
      },
      select: {
        id: true,
        idempotencyKey: true,
        status: true,
        errorMessage: true,
        retryCount: true,
        createdBy: true,
        reviewQueue: { select: { reviewNotes: true } },
      },
    }),
  ]);
  const reglages = lireReglagesPlan2027(brutReglages);
  // Les drapeaux du plan ne sont posés que sur le worker : on lit son instantané, pas l'environnement du site.
  const serveur = lireInstantane(brutInstantane, maintenant);
  const env = envAvecInstantane(envSite, serveur);
  const coupeCircuitEnvAllume = plan365Allume(env);
  const entrees = {
    genereBase: genBase,
    publieBase,
    budgetBase,
    porteBase,
    politiques,
    env: { ...env },
  };
  const gen = appliqueGeneration(entrees);
  const bud = appliqueBudget(entrees);
  const lignesPlan = lignes.filter((l) => l.idempotencyKey.startsWith(PREFIXE_CLE_PLAN_365));
  const jobsParSujet = new Map<string, JobTitreVue>(
    lignesPlan.map((l) => [
      l.idempotencyKey.slice(PREFIXE_CLE_PLAN_365.length),
      {
        id: l.id,
        idSujet: l.idempotencyKey.slice(PREFIXE_CLE_PLAN_365.length),
        status: l.status,
        errorMessage: l.errorMessage,
        retryCount: l.retryCount,
        ...(noteEstUnRetrait(l.reviewQueue?.reviewNotes) ? { retire: true } : {}),
      },
    ]),
  );
  const file = construireFileTitres({
    titres: (await lirePlanEffectif()).filter((s) => s.prioritaire === true),
    jobsParSujet,
    maintenant,
  });
  const jobEssai = lignes.find(
    (l) =>
      l.idempotencyKey.startsWith(PREFIXE_CLE_ESSAI_PLAN_2027) &&
      l.createdBy === CREE_PAR_ESSAI_PLAN_2027,
  );
  const cadence = cadencePlan365(env);
  const parJourPlan = parJourEffectif(reglages, cadence.parJour);
  const reglageChaine = lireReglageChaine(brutChaine);
  const voie: VoieSuivie = serveur.connu
    ? voieSuivie(env, reglageChaine)
    : {
        voie: "ancien_generateur",
        raison: "serveur_eteint",
        message:
          "Voie inconnue : l'état des interrupteurs du serveur n'est pas connu (le worker n'a pas écrit ses drapeaux récemment).",
      };
  const pub = appliquePublication(entrees);
  const budgetRestant = await lireBudgetPlan365(maintenant);
  const derniereIssue = await lireDerniereIssuePlan365().catch(() => null);
  const reportes = lignesPlan.filter(
    (l) => l.status === "queued" && (l.errorMessage ?? "").startsWith("chaine_reportee"),
  ).length;
  const suspendus = lignesPlan.filter(
    (l) => l.status === "cancelled" && (l.errorMessage ?? "").startsWith(PREFIXE_SUSPENSION_PLAN),
  ).length;
  const parJourEnvIgnore = parJourEnvHorsBornes(env[ENV_PLAN_365_PAR_JOUR]);
  return {
    etat: etatPlan2027({ coupeCircuitEnvAllume, reglages, serveurInconnu: !serveur.connu }),
    serveur,
    voie,
    chaine: {
      reglage: reglageChaine,
      contenusApiParJour: contenusApiParJour(reglageChaine),
      bornes: CONTENUS_API_PAR_JOUR_BORNES,
    },
    plafondEffectif: plafondEffectifPlan({
      parJourPlan,
      generation: generationEffectivePlan(
        plafondDepuisCapGeneration(genBase),
        politiques,
        publicationAutoPlan365Allumee(env),
      ),
      budgetUsd: bud.valeur ?? 0,
      coutMaxParContenuUsd: coutMaxParContenuUsd(env),
      budgetRestant,
      relectureObligatoire: relectureBrideLePlan(politiques, publicationAutoPlan365Allumee(env)),
      articlesMaxJourSousRelecture: articlesMaxSousRelecture(politiques),
      voie,
      reglageChaine,
      enAttenteRelecture: enAttente,
      publicationAutoAllumee: publicationAutoPlan365Allumee(env),
      publicationParJour: pub.valeur,
    }),
    origineParJour:
      reglages.parJour !== null
        ? "console"
        : parJourEnvValide(env[ENV_PLAN_365_PAR_JOUR])
          ? "environnement"
          : "defaut",
    parJourEnvIgnore,
    derniereIssue,
    reportes,
    suspendus,
    budgetRestant,
    coupeCircuitEnvAllume,
    reglages,
    parJourAffiche: parJourPlan,
    plafonds: {
      planParJour: {
        valeur: parJourPlan,
        origine: reglages.parJour === null ? "defaut" : "console",
      },
      generation: {
        saisie: plafondDepuisCapGeneration(genBase),
        appliquee: gen.valeur,
        brideur: gen.brideur,
      },
      budgetUsd: {
        saisie: nombreOuNull(budgetBase),
        applique: bud.valeur ?? 0,
        brideur: bud.brideur,
      },
    },
    lectureSeule: {
      relectureObligatoire: relectureObligatoire(politiques),
      articlesMaxJourSousRelecture: articlesMaxSousRelecture(politiques),
      publicationAutoAllumee: publicationAutoPlan365Allumee(env),
      drapeauPublicationAuto: DRAPEAU_PUBLICATION_AUTO_PLAN_365,
    },
    file,
    comptes: compterParEtat(file),
    essai: {
      enCours:
        jobEssai !== undefined &&
        (STATUTS_ESSAI_EN_COURS as ReadonlyArray<string>).includes(jobEssai.status),
      statut: jobEssai?.status ?? null,
    },
  };
}

/**
 * Appelé par le worker à chaque passage du plan, MÊME plan éteint : écrit l'instantané daté de ses
 * drapeaux (états utiles seulement, aucun secret) pour l'écran de la console. Sans journal d'audit
 * (toutes les 15 minutes). Ne lève jamais : un échec ne doit pas arrêter le passage.
 */
export async function ecrireInstantaneDrapeauxPlan2027(
  env: Readonly<Record<string, string | undefined>> = process.env,
  maintenant: Date = new Date(),
): Promise<void> {
  try {
    const valeur = construireInstantane(env, maintenant);
    await prisma.contentGenConfig.upsert({
      where: { key: CLE_INSTANTANE_DRAPEAUX_PLAN_2027 },
      create: {
        key: CLE_INSTANTANE_DRAPEAUX_PLAN_2027,
        value: valeur as never,
        description: "Plan 2027 : drapeaux vus par le worker (écrit à chaque passage)",
        updatedBy: "worker",
      },
      update: { value: valeur as never, updatedBy: "worker" },
    });
  } catch (e) {
    console.warn(
      "[plan-2027] instantané des drapeaux non écrit:",
      e instanceof Error ? e.message : e,
    );
  }
}

async function reglagesActuels(): Promise<ReglagesPlan2027> {
  return lireReglagesPlan2027(
    await readContentGenConfigDirect<unknown>(CLE_PLAN_2027_REGLAGES, null),
  );
}

/** Allume ou éteint le plan depuis la console. Journalisé (qui, quand). Le coupe-circuit d'environnement reste maître. */
export async function changerInterrupteurPlan2027(
  acteur: ActeurConsole,
  allume: boolean,
  maintenant: Date = new Date(),
): Promise<ResultatReglage> {
  if (typeof allume !== "boolean") {
    return { ok: false, message: "Interrupteur : valeur invalide. Rien n'a été enregistré." };
  }
  const avant = await reglagesActuels();
  if (avant.allume === allume) {
    return {
      ok: true,
      message: allume ? "Le plan était déjà allumé dans la console." : "Le plan était déjà éteint.",
    };
  }
  const apres: ReglagesPlan2027 = {
    ...avant,
    allume,
    journal: ajouterAuJournal(avant.journal, {
      quand: maintenant.toISOString(),
      qui: acteur.email,
      action: allume ? "allume" : "eteint",
      detail: allume ? "interrupteur de la console allumé" : "interrupteur de la console éteint",
    }),
  };
  await persistContentGenConfig(
    CLE_PLAN_2027_REGLAGES,
    apres,
    acteur.userId,
    allume ? "Plan 2027 : allumé depuis la console" : "Plan 2027 : éteint depuis la console",
    { userId: acteur.userId, email: acteur.email },
  );
  return {
    ok: true,
    message: allume
      ? "Interrupteur allumé dans la console. Le plan ne part que si CONTENT_PLAN_365 est aussi à « true » sur le serveur."
      : "Plan éteint.",
  };
}

export interface SaisiePlafonds {
  readonly parJour: unknown;
  readonly generation: unknown;
  readonly budgetUsd: unknown;
  /**
   * Valeurs d'ORIGINE du formulaire (celles préremplies). Un champ dont la saisie est égale à son
   * origine n'a pas été touché : il n'est pas écrit (sinon une valeur d'environnement ou un défaut
   * affiché serait recopié en base sans que personne l'ait voulu).
   */
  readonly origine?: {
    readonly parJour?: unknown;
    readonly generation?: unknown;
    readonly budgetUsd?: unknown;
  };
}

function egalOrigine(origine: unknown, valeur: number): boolean {
  if (origine === undefined || origine === null || origine === "") return false;
  const n = typeof origine === "number" ? origine : Number(String(origine).trim());
  return Number.isFinite(n) && n === valeur;
}

/**
 * Règle les 3 plafonds d'un coup. Les trois valeurs sont validées AVANT toute écriture : une seule
 * valeur hors bornes refuse l'ensemble, sans rien écrire et sans rien corriger en silence.
 */
export async function changerPlafondsPlan2027(
  acteur: ActeurConsole,
  saisie: SaisiePlafonds,
  maintenant: Date = new Date(),
): Promise<ResultatReglage> {
  const pj = validerEntier(saisie.parJour, "Sujets du plan par jour", PLAN_PAR_JOUR);
  if (!pj.ok) return pj;
  const gen = validerEntier(
    saisie.generation,
    "Plafond général de génération par jour",
    BORNES_PLAFOND_GENERAL,
  );
  if (!gen.ok) return gen;
  const bud = validerMontantUsd(saisie.budgetUsd, "Budget par jour", BORNES_BUDGET_JOUR_USD);
  if (!bud.ok) return bud;

  const [avant, genAvant, budAvant] = await Promise.all([
    reglagesActuels(),
    readContentGenConfigDirect<unknown>(CLE_PLAFOND_GENERATION, null),
    readContentGenConfigDirect<unknown>(CLE_BUDGET_JOUR_USD, null),
  ]);
  const acteurCfg = { userId: acteur.userId, email: acteur.email };
  const changes: string[] = [];
  const quand = maintenant.toISOString();
  const genChange =
    !egalOrigine(saisie.origine?.generation, gen.valeur) &&
    plafondDepuisCapGeneration(genAvant) !== gen.valeur;
  const budChange =
    !egalOrigine(saisie.origine?.budgetUsd, bud.valeur) && nombreOuNull(budAvant) !== bud.valeur;
  const pjChange = !egalOrigine(saisie.origine?.parJour, pj.valeur) && avant.parJour !== pj.valeur;
  let journal = avant.journal;
  if (pjChange) {
    journal = ajouterAuJournal(journal, {
      quand,
      qui: acteur.email,
      action: "par_jour",
      detail: `sujets par jour : ${avant.parJour ?? "non réglé"} → ${pj.valeur}`,
    });
  }
  if (genChange) {
    journal = ajouterAuJournal(journal, {
      quand,
      qui: acteur.email,
      action: "plafond_general",
      detail: `plafond général par jour : ${plafondDepuisCapGeneration(genAvant) ?? "non réglé"} → ${gen.valeur}`,
    });
  }
  if (budChange) {
    journal = ajouterAuJournal(journal, {
      quand,
      qui: acteur.email,
      action: "budget_jour",
      detail: `budget par jour : ${nombreOuNull(budAvant) ?? "non réglé"} → ${bud.valeur} $`,
    });
  }
  if (pjChange || genChange || budChange) {
    const apres: ReglagesPlan2027 = {
      ...avant,
      // Seul un changement du nombre par jour l'écrit : un budget modifié seul ne fige pas la valeur affichée.
      parJour: pjChange ? pj.valeur : avant.parJour,
      journal,
    };
    await persistContentGenConfig(
      CLE_PLAN_2027_REGLAGES,
      apres,
      acteur.userId,
      pjChange ? `Plan 2027 : ${pj.valeur} sujets par jour` : "Plan 2027 : réglages (journal)",
      acteurCfg,
    );
    if (pjChange) changes.push("sujets par jour");
  }
  if (genChange) {
    await persistContentGenConfig(
      CLE_PLAFOND_GENERATION,
      { maxPerDay: gen.valeur },
      acteur.userId,
      `Articles générés par jour : ${gen.valeur}`,
      acteurCfg,
    );
    changes.push("plafond général");
  }
  if (budChange) {
    await persistContentGenConfig(
      CLE_BUDGET_JOUR_USD,
      bud.valeur,
      acteur.userId,
      `Budget du générateur par jour : ${bud.valeur} $`,
      acteurCfg,
    );
    changes.push("budget par jour");
  }
  return {
    ok: true,
    message:
      changes.length === 0
        ? "Aucun changement : les valeurs étaient déjà celles-ci."
        : `Enregistré : ${changes.join(", ")}.`,
  };
}

async function chaineActuelle(): Promise<ReglageChaine> {
  return lireReglageChaine(await readContentGenConfigDirect<unknown>(CLE_REGLAGE_CHAINE, null));
}

/**
 * Écrit le réglage `chaine_editoriale` depuis la console : interrupteur de la chaîne et/ou nombre de
 * contenus par jour de la voie API. Valeur hors bornes REFUSÉE avant toute écriture. Le réglage
 * `sujetsParJour` n'est jamais touché. L'interrupteur d'environnement reste le coupe-circuit maître.
 */
export async function changerChaineConsole(
  acteur: ActeurConsole,
  demande: { readonly actif?: unknown; readonly contenusApiParJour?: unknown },
  maintenant: Date = new Date(),
): Promise<ResultatReglage> {
  let actif: boolean | undefined;
  if (demande.actif !== undefined) {
    if (typeof demande.actif !== "boolean") {
      return { ok: false, message: "Chaîne : valeur invalide. Rien n'a été enregistré." };
    }
    actif = demande.actif;
  }
  let api: number | undefined;
  if (demande.contenusApiParJour !== undefined) {
    const v = validerContenusApi(demande.contenusApiParJour);
    if (!v.ok) return v;
    api = v.valeur;
  }
  const avant = await chaineActuelle();
  const apres = reglageChaineModifie(avant, {
    ...(actif !== undefined ? { actif } : {}),
    ...(api !== undefined ? { contenusApiParJour: api } : {}),
  });
  const details: string[] = [];
  if (apres.actif !== avant.actif) {
    details.push(apres.actif ? "chaîne allumée dans la console" : "chaîne éteinte dans la console");
  }
  if (contenusApiParJour(apres) !== contenusApiParJour(avant)) {
    details.push(
      `voie API : ${contenusApiParJour(avant)} → ${contenusApiParJour(apres)} contenus par jour`,
    );
  }
  if (details.length === 0) {
    return { ok: true, message: "Aucun changement : les valeurs étaient déjà celles-ci." };
  }
  const cfg = { userId: acteur.userId, email: acteur.email };
  await persistContentGenConfig(
    CLE_REGLAGE_CHAINE,
    apres,
    acteur.userId,
    `Chaîne éditoriale : ${details.join(", ")}`,
    cfg,
  );
  const plan = await reglagesActuels();
  await persistContentGenConfig(
    CLE_PLAN_2027_REGLAGES,
    {
      ...plan,
      journal: ajouterAuJournal(plan.journal, {
        quand: maintenant.toISOString(),
        qui: acteur.email,
        action: "chaine",
        detail: details.join(", "),
      }),
    },
    acteur.userId,
    "Plan 2027 : journal (chaîne)",
    cfg,
  );
  return {
    ok: true,
    message: `Enregistré : ${details.join(", ")}. La chaîne ne part que si CONTENT_CHAINE_EDITORIALE et ses rôles sont aussi à « true » sur le serveur.`,
  };
}

let fileGeneration: Queue | null = null;
function fileContentGen(): Queue | null {
  if (fileGeneration) return fileGeneration;
  const url = process.env["REDIS_URL"];
  if (!url || url.includes("stub.invalid")) return null;
  fileGeneration = new Queue("content-gen", {
    connection: { url },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return fileGeneration;
}

function estContrainteUnique(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002";
}

/**
 * Sujet de l'article test, dans cet ordre : (a) le sujet d'un essai déjà créé (un nouveau clic
 * retombe sur le même titre, le refus « déjà en cours » s'applique) ; (b) sinon le PREMIER titre
 * prioritaire de la liste 2027 sans aucun job du plan ; (c) sinon refus.
 */
export async function choisirSujetArticleTest2027(): Promise<
  { ok: true; sujet: SujetPlan365 } | { ok: false; message: string }
> {
  const essais = await prisma.contentGenJob.findMany({
    where: {
      createdBy: CREE_PAR_ESSAI_PLAN_2027,
      idempotencyKey: { startsWith: PREFIXE_CLE_ESSAI_PLAN_2027 },
    },
    select: { idempotencyKey: true },
    orderBy: { createdAt: "desc" },
    take: 1,
  });
  const cleEssai = essais[0]?.idempotencyKey;
  if (cleEssai) {
    const idEssai = cleEssai.slice(PREFIXE_CLE_ESSAI_PLAN_2027.length);
    const repris = PLAN_COMPLET.find((s) => s.id === idEssai);
    if (!repris) {
      return {
        ok: false,
        message: `Le titre ${idEssai} de l'essai existant est introuvable dans la liste 2027.`,
      };
    }
    return { ok: true, sujet: repris };
  }
  const prioritaires = PLAN_COMPLET.filter((s) => s.prioritaire === true);
  const jobs = await prisma.contentGenJob.findMany({
    where: { idempotencyKey: { in: prioritaires.map((s) => cleIdempotencePlan365(s.id)) } },
    select: { idempotencyKey: true },
  });
  const pris = new Set(jobs.map((j) => j.idempotencyKey));
  const sujet = prioritaires.find((s) => !pris.has(cleIdempotencePlan365(s.id)));
  if (!sujet) {
    return {
      ok: false,
      message:
        "Aucun titre prioritaire sans job : tous les titres prioritaires de la liste 2027 sont déjà dans le plan.",
    };
  }
  return { ok: true, sujet };
}

/**
 * Article test : UN titre (le premier titre prioritaire sans job, ou celui de l'essai existant),
 * brouillon (jamais publié : la marque `essaiPlan2027` ferme la
 * publication automatique), refus si un test est déjà en cours ou si le titre a déjà un job. Passe par
 * les garde-fous de la chaîne : arrêt d'urgence, budget, règles de marque et doublons ; puis le worker
 * applique les siens (plafond du jour, porte qualité, relecture). Les droits sont vérifiés par l'appelant.
 */
export async function genererArticleTest2027(
  file: Queue | null = fileContentGen(),
): Promise<ResultatReglage> {
  if ((await readKillSwitchFailSafe()).active) {
    return {
      ok: false,
      message: "Arrêt d'urgence actif (ou état illisible) : aucun article n'est lancé.",
    };
  }
  const choix = await choisirSujetArticleTest2027();
  if (!choix.ok) return { ok: false, message: choix.message };
  const sujet = choix.sujet;
  // Clé DISTINCTE de celle du plan : l'essai ne compte pas dans les places du jour du plan et ne
  // prend pas de place de la voie API (`chaineDoitTraiter` l'écarte par la marque `essaiPlan2027`).
  const cle = cleIdempotenceEssaiPlan2027(sujet.id);
  let aRelancer: { id: string; status: string } | null = null;
  const [dejaDansLePlan, existant] = await Promise.all([
    prisma.contentGenJob.findUnique({
      where: { idempotencyKey: cleIdempotencePlan365(sujet.id) },
      select: { id: true, status: true },
    }),
    prisma.contentGenJob.findUnique({
      where: { idempotencyKey: cle },
      select: { id: true, status: true, createdBy: true },
    }),
  ]);
  if (dejaDansLePlan) {
    return {
      ok: false,
      message: `${sujet.id} est déjà dans le plan (statut « ${dejaDansLePlan.status} ») : aucun article test n'est lancé.`,
    };
  }
  if (existant) {
    if (
      existant.createdBy === CREE_PAR_ESSAI_PLAN_2027 &&
      (STATUTS_ESSAI_EN_COURS as ReadonlyArray<string>).includes(existant.status)
    ) {
      return {
        ok: false,
        message: "Un article test est déjà en cours : attendez qu'il soit terminé.",
      };
    }
    // Essai échoué ou annulé : rien à relire. La MÊME ligne sera remise en file (jamais supprimée :
    // sa dépense reste dans le budget du jour), mais seulement après les contrôles ci-dessous.
    // needs_review, published et les statuts en cours restent refusés.
    if (
      existant.createdBy === CREE_PAR_ESSAI_PLAN_2027 &&
      (STATUTS_ESSAI_RELANCABLES as ReadonlyArray<string>).includes(existant.status)
    ) {
      aRelancer = { id: existant.id, status: existant.status };
    } else {
      return {
        ok: false,
        message: `${sujet.id} a déjà un job (statut « ${existant.status} ») : aucun second article n'est lancé.`,
      };
    }
  }
  const budget = budgetPermetUnArticle(await lireBudgetPlan365());
  if (!budget.ok) return { ok: false, message: `Budget insuffisant : ${budget.raison}.` };

  const [publies, enFile] = await Promise.all([lireArticlesPublies(), lireContenusEnFile({})]);
  const refus = preControleSujet(sujet, publies, { financementPublicAutorise: false, enFile });
  if (refus)
    return {
      ok: false,
      message: `Titre refusé par les garde-fous (${refus.code}) : ${refus.detail}`,
    };
  if (!file)
    return { ok: false, message: "File de génération indisponible (Redis) : rien n'a été lancé." };

  const c = chargeUtilePlan365(sujet);
  const inputPayload = { ...c.inputPayload, [MARQUEUR_ESSAI_PLAN_2027]: true };
  let id: string;
  if (aRelancer) {
    // Même ligne, remise « queued » (garde sur le statut lu : un autre lancement ne se fait pas écraser).
    const maj = await prisma.contentGenJob.updateMany({
      where: {
        id: aRelancer.id,
        createdBy: CREE_PAR_ESSAI_PLAN_2027,
        status: aRelancer.status as ContentGenJobStatus,
      },
      // outputJsonRaw remis à vide : la chaîne y a écrit chaine.issue='abandonne' ; sans cela le
      // passage suivant lit « déjà traité » et remet l'essai en annulé sans rien refaire.
      data: { status: "queued", errorMessage: null, outputJsonRaw: Prisma.DbNull },
    });
    if (maj.count !== 1) {
      return { ok: false, message: `${sujet.id} vient d'être pris par un autre lancement.` };
    }
    id = aRelancer.id;
    // Une ancienne tâche de même identifiant dans la file ferait ignorer le nouvel ajout.
    try {
      await (await file.getJob(`gen-${id}`))?.remove();
    } catch {
      // tâche absente ou déjà retirée : rien à faire
    }
  } else {
    try {
      const cree = await prisma.contentGenJob.create({
        data: {
          idempotencyKey: cle,
          contentType: c.contentType,
          status: "queued",
          priority: 4,
          inputPayload: inputPayload as never,
          targetLocale: "fr",
          targetSearchIntent: c.targetSearchIntent,
          targetAudienceSize: c.targetAudienceSize,
          primaryProvider: "openai",
          fallbackProvider: "anthropic",
          createdBy: CREE_PAR_ESSAI_PLAN_2027,
          ...secteurDuSujet(sujet),
        },
        select: { id: true },
      });
      id = cree.id;
    } catch (e) {
      if (estContrainteUnique(e))
        return { ok: false, message: `${sujet.id} vient d'être pris par un autre lancement.` };
      throw e;
    }
  }
  try {
    await file.add(
      "generate",
      {
        contentGenJobId: id,
        contentType: c.contentType,
        targetSearchIntent: c.targetSearchIntent,
        inputPayload,
      },
      { jobId: `gen-${id}` },
    );
  } catch (e) {
    await prisma.contentGenJob.update({
      where: { id },
      data: {
        status: "cancelled",
        errorMessage: "essai plan 2027 : file indisponible, rien lancé",
      },
    });
    return {
      ok: false,
      message: `File de génération indisponible : ${e instanceof Error ? e.message : "erreur"}.`,
    };
  }
  return {
    ok: true,
    message: `Article test ${sujet.id} lancé : il restera en brouillon, à relire dans la file de relecture.`,
  };
}
