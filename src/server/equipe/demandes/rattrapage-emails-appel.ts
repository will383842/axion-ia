/**
 * Rattrapage des e-mails d'appel (régime « appel_v4 »).
 *
 * Un e-mail d'appel part APRÈS la transaction qui pose sa colonne de réservation (`appelPrisAt`, `repriseAt`,
 * `c2DemandeAt`). Si le processus meurt entre les deux, la ligne dit « fait » et l'e-mail n'existe nulle part. Ce passage,
 * appelé par `demandes-reprise` après l'échéance et sa réparation, le remet en file.
 *
 * UN E-MAIL EST « ABSENT » quand :
 *  · aucune ligne du journal (`EmailLog`) ne porte son `jobId` ET son gabarit, ou que celle qui existe a été close par
 *    `MOTIF_MISE_EN_FILE` (la mise en file avait échoué) ; ET
 *  · aucune ligne de la corbeille de validation (`EmailOutbox`) ne porte ce `jobId` (l'e-mail est alors gardé pour une
 *    validation humaine : le remettre en file la contournerait).
 *
 * DÉCISIONS :
 *  - Délai : 10 minutes après la colonne de réservation (le temps qu'un envoi normal laisse sa ligne au journal). Fenêtre :
 *    2 jours au plus ; au-delà, l'état de la demande a de toute façon changé.
 *  - Au plus TROIS rattrapages par demande et par gabarit, comptés EN BASE (`team_member_events`,
 *    `demande.email_rattrape`), espacés d'au moins 10 minutes : deux passages simultanés ne consomment qu'un essai. Au
 *    4e constat : une trace d'abandon (`demande.email_rattrape_abandon`), signalée UNE SEULE FOIS à Sentry, sans envoi.
 *  - L'essai est écrit AVANT la mise en file (dans la transaction Serializable, verrou en première requête) : un
 *    processus qui meurt au milieu consomme un essai, il n'en envoie pas deux. La mise en file, elle, vient après.
 *  - Avant toute mise en file, la règle de retenue partagée avec le worker d'e-mails (`motifRetenueAppel`) est appliquée
 *    à la ligne : on ne remet pas en file un e-mail que le worker clorait « annulé ».
 *  - Réception hors service (`equipe.garde_demandes` ou `equipe.appel_reception` éteint) : seules les demandes qui portent
 *    une offre réellement posée sont rattrapées (règle `emissionAppelPermise`, la même que celle des envois).
 *  - Coût borné par ce qui reste à faire : les candidats sont lus par pages de `LOT` (le plus récent d'abord, jusqu'à
 *    `PAGES_MAX` pages par gabarit, fenêtre de 2 jours) ; pour chaque page, le journal et la corbeille sont lus EN UN
 *    SEUL LOT pour tous les identifiants, et seules les demandes dont l'e-mail est absent ouvrent une transaction. Un
 *    e-mail perdu n'est donc pas masqué par des demandes saines plus récentes. La vérification complète (tout relu avec
 *    `tx`) est refaite dans la transaction. Aucun index ajouté : les lectures groupées passent par l'index existant
 *    (identifiant de tâche, statut) du journal. Le passage s'arrête de lui-même après `BUDGET_PASSAGE_MS` : ce qui reste
 *    est repris au passage suivant (le plus récent d'abord, comme avant).
 *  - Signalement des abandons : la trace d'abandon n'est écrite QU'APRÈS le signalement (rappel `signaler`). Un
 *    signalement qui échoue laisse la demande sans trace : le passage suivant la resignale. Au plus
 *    `ABANDONS_MAX_PAR_PASSAGE` abandons par passage, les autres attendent le suivant, sans trace : aucun n'est perdu.
 *    Dans le cas rarissime de deux passages simultanés, un abandon peut être signalé deux fois (jamais zéro).
 *  - Erreurs : nom seulement (jamais de message, d'adresse ni d'identifiant).
 */
import { alerterUrgent } from "@/features/apporteurs-reseau/alerte-telegram";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { REGIME_APPEL_V4, verrouillerDemande } from "@/features/apporteurs-reseau/option-appel";
import {
  avecRelanceSerialisation,
  OPTIONS_SERIALIZABLE,
} from "@/features/apporteurs-reseau/serialisation";
import {
  NOM_APPEL_CLIENT_ESSAI,
  NOMS_APPEL_APPORTEUR,
} from "@/lib/email/templates/demande-appel-noms";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { EmailLogStatus } from "../../../../prisma/generated/client";
import { MOTIF_MISE_EN_FILE } from "@/server/email/email-log";
import { jobIdSansDeuxPoints } from "@/server/email/envoi-monde";
import { motifRetenueAppel, type LigneRegleAppel } from "@/server/email/motif-retenue-appel";
import {
  emettreCoordonnees,
  emettreDelaiFini,
  emettreOffre,
  enfilerMessageClient,
  jobIdClientEssai,
  jobIdCoordonnees,
  jobIdDelaiFini,
  jobIdOffre,
} from "@/server/equipe/demandes/emetteurs-appel";
import { offreDejaPosee, receptionAppelEnService } from "./reception-en-service";

export const ACTION_EMAIL_RATTRAPE = "demande.email_rattrape";
/** Colonne `action` : VARCHAR(40). */
export const ACTION_EMAIL_ABANDONNE = "demande.email_rattrape_abandon";
/** Trace de l'alerte « la proposition n'est pas partie avant l'heure limite » (une seule fois par demande). Colonne `action` : VARCHAR(40). */
export const ACTION_OFFRE_NON_PARTIE = "demande.offre_non_partie";

export const DELAI_RATTRAPAGE_MS = 10 * 60_000;
export const ESSAIS_RATTRAPAGE_MAX = 3;
const FENETRE_MS = 2 * 86_400_000;
/** Taille d'une page de candidats. */
const LOT = 100;
/** Pages lues par gabarit et par passage (le plus récent d'abord) : 2 000 demandes, bien plus que la fenêtre n'en porte. */
const PAGES_MAX = 20;
/** Durée au-delà de laquelle le passage s'arrête (le suivant reprend). Très en dessous de l'intervalle de 5 minutes. */
export const BUDGET_PASSAGE_MS = 60_000;
/** Abandons signalés par passage (plafond propre, distinct de celui des échecs ordinaires). */
export const ABANDONS_MAX_PAR_PASSAGE = 10;

type Colonne = "appelPrisAt" | "repriseAt" | "c2DemandeAt" | "creeAt";

export interface Cible {
  gabarit: string;
  /** La colonne de réservation : elle date l'attente. */
  colonne: Colonne;
  /** Filtre SQL préalable (le reste se lit dans la règle partagée). */
  filtre: Record<string, unknown>;
  jobId: (demandeId: string) => string;
}

/** Les états d'« information » d'où une proposition peut encore partir : jamais « opposition » (rien ne doit partir). */
const INFORME_OFFRE_RATTRAPABLE = [
  "avec_coordonnees",
  "sans_coordonnees_deja_suivie",
  "sans_coordonnees_sans_siret",
  "non_envoye_erreur",
];

export const CIBLES: readonly Cible[] = [
  {
    // A1, la proposition. Datée par la création de la ligne ; l'heure limite (colonne `gardeJusquAt`) la borne : passée,
    // la règle partagée la retient et `decider` rend « alerte_limite » (une alerte, aucun courrier).
    gabarit: NOMS_APPEL_APPORTEUR.offre,
    colonne: "creeAt",
    filtre: {
      transmiseAt: null,
      gardeJusquAt: { not: null },
      appelEtat: null,
      appelPrisAt: null,
      repriseAt: null,
      informe: { in: INFORME_OFFRE_RATTRAPABLE },
    },
    jobId: jobIdOffre,
  },
  {
    gabarit: NOMS_APPEL_APPORTEUR.coordonnees,
    colonne: "appelPrisAt",
    filtre: { repriseAt: null },
    jobId: jobIdCoordonnees,
  },
  {
    gabarit: NOMS_APPEL_APPORTEUR.delaiFini,
    colonne: "repriseAt",
    filtre: { appelEtat: "echue" },
    jobId: jobIdDelaiFini,
  },
  {
    gabarit: NOM_APPEL_CLIENT_ESSAI,
    colonne: "c2DemandeAt",
    filtre: { repriseAt: null, appelEtat: "essai" },
    jobId: jobIdClientEssai,
  },
];

const SELECTION = {
  id: true,
  memberId: true,
  siren: true,
  submissionId: true,
  regime: true,
  apporteurId: true,
  appelEtat: true,
  appelJusquAt: true,
  appelContactId: true,
  appelPrisAt: true,
  gardeJusquAt: true,
  repriseAt: true,
  affectation: true,
  c2DemandeAt: true,
  creeAt: true,
} as const;

type Db = Pick<
  typeof prisma,
  | "teamMemberDemande"
  | "teamMemberEvent"
  | "emailLog"
  | "emailOutbox"
  | "apporteurAffectationForcee"
>;
type Tx = Db & { $executeRaw: (q: TemplateStringsArray, ...v: unknown[]) => Promise<number> };
type LigneLue = {
  [K in keyof typeof SELECTION]: K extends "regime"
    ? string | null
    : K extends "id" | "memberId" | "submissionId"
      ? string
      : K extends "siren" | "apporteurId" | "appelEtat" | "appelContactId" | "affectation"
        ? string | null
        : Date | null;
};

export interface ResultatRattrapageAppel {
  /** E-mails remis en file (ou tentés : l'essai est compté dès qu'il est écrit). */
  rattrapes: number;
  /** Propositions non parties avant leur heure limite, alertées (une fois chacune). */
  alertes: number;
  /** Demandes dont le 4e constat vient d'être signalé puis tracé (une seule fois chacune). */
  abandons: number;
  /** Noms d'erreurs seulement, à signaler par l'appelant (Sentry), une fois chacune. */
  echecs: Error[];
  /** Le passage s'est arrêté à sa borne de durée : le suivant reprend. */
  interrompu: boolean;
}

function neutre(e: unknown, etape: string): Error {
  const nom = nomErreurNeutre(e);
  const n = new Error(`[demandes-appel] ${etape} ${nom}`);
  n.name = nom;
  n.stack = `${nom}: [demandes-appel] ${etape}`;
  return n;
}

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/** La ligne pour la règle partagée : l'apporteur visé est celui de la ligne, la limite celle de la colonne. */
export function ligneRegle(l: LigneLue): LigneRegleAppel {
  return { ...l, apporteurAttendu: l.apporteurId, limiteCharge: l.appelJusquAt };
}

/** L'e-mail existe-t-il déjà (journal vivant, ou corbeille de validation) ? Partagé avec `decision-maintenue.ts`. Lève si la base est muette. */
export async function dejaPresent(
  db: Pick<Db, "emailLog" | "emailOutbox">,
  jobId: string,
  gabarit: string,
): Promise<boolean> {
  const cle = jobIdSansDeuxPoints(jobId)!;
  const lignes = await db.emailLog.findMany({
    where: { jobId: cle, template: gabarit },
    select: { status: true, error: true },
    take: 10,
  });
  // Une ligne close « mise en file impossible » : l'e-mail n'est jamais parti, il compte comme absent.
  // (Filtré ici et non en SQL : `NOT (status = … AND error = …)` écarte les lignes dont `error` est NULL.)
  if (lignes.some((x) => !(x.status === EmailLogStatus.failed && x.error === MOTIF_MISE_EN_FILE))) {
    return true;
  }
  const garde = await db.emailOutbox.findFirst({
    where: { jobId: { in: [...new Set([jobId, cle])] } },
    select: { id: true },
  });
  return garde !== null;
}

function filtreEvenement(action: string, l: { id: string; memberId: string }, gabarit: string) {
  return {
    memberId: l.memberId,
    action,
    AND: [
      { details: { path: ["demandeId"], equals: l.id } },
      { details: { path: ["gabarit"], equals: gabarit } },
    ],
  };
}

type Decision =
  | { quoi: "rien" }
  | { quoi: "abandon" }
  | { quoi: "alerte_limite" }
  | { quoi: "rattrape"; ligne: LigneLue };

/** Passage : réglages pour les tests et signalement des abandons. */
export interface OptionsPassage {
  /** Appelé pour chaque abandon AVANT que sa trace soit écrite ; s'il échoue, la trace n'est pas écrite. */
  signaler?: (erreur: Error) => void | Promise<void>;
  /** Alerte à l'équipe (proposition non partie avant son heure limite) ; par défaut `alerterUrgent`. */
  alerter?: typeof alerterUrgent;
  /** Horloge de la borne de durée. */
  horloge?: () => number;
  budgetMs?: number;
  taillePage?: number;
}

/** La décision pour une demande, dans une transaction Serializable (exportée pour les tests : elle relit tout). */
export async function decider(
  cible: Cible,
  pre: { id: string; siren: string | null },
  db: Pick<typeof prisma, "$transaction">,
): Promise<Decision> {
  return avecRelanceSerialisation(() =>
    db.$transaction(async (raw) => {
      const tx = raw as unknown as Tx;
      // Le verrou, en PREMIÈRE requête (instantané Serializable). SIREN puis demande.
      await verrouillerDemande(tx, { siren: pre.siren, demandeId: pre.id, avecDemande: true });
      const maintenant = new Date();
      const l = (await tx.teamMemberDemande.findUnique({
        where: { id: pre.id },
        select: SELECTION,
      })) as LigneLue | null;
      if (!l || l.regime !== REGIME_APPEL_V4) return { quoi: "rien" };
      const reserveeA = l[cible.colonne];
      if (!reserveeA || reserveeA.getTime() > maintenant.getTime() - DELAI_RATTRAPAGE_MS) {
        return { quoi: "rien" };
      }
      if (motifRetenueAppel(cible.gabarit, ligneRegle(l), maintenant) !== null) {
        // La proposition dont l'heure limite est passée sans courrier : une seule alerte (le courrier, lui, ne part plus).
        if (
          cible.gabarit === NOMS_APPEL_APPORTEUR.offre &&
          l.apporteurId &&
          l.gardeJusquAt &&
          l.gardeJusquAt.getTime() <= maintenant.getTime() &&
          l.appelEtat === null &&
          l.appelPrisAt === null &&
          l.repriseAt === null &&
          !(await dejaPresent(tx, cible.jobId(l.id), cible.gabarit)) &&
          !(await tx.teamMemberEvent.findFirst({
            where: filtreEvenement(ACTION_OFFRE_NON_PARTIE, l, cible.gabarit),
            select: { id: true },
          }))
        ) {
          return { quoi: "alerte_limite" };
        }
        return { quoi: "rien" };
      }
      if (cible.gabarit === NOMS_APPEL_APPORTEUR.delaiFini && l.apporteurId) {
        const forcee = await tx.apporteurAffectationForcee.findFirst({
          where: { demandeId: l.id, apporteurId: l.apporteurId },
          select: { id: true },
        });
        if (forcee) return { quoi: "rien" };
      }
      if (await dejaPresent(tx, cible.jobId(l.id), cible.gabarit)) return { quoi: "rien" };

      const filtre = filtreEvenement(ACTION_EMAIL_RATTRAPE, l, cible.gabarit);
      const derniere = await tx.teamMemberEvent.findFirst({
        where: filtre,
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      // Un essai doit avoir eu le temps d'aboutir : deux passages rapprochés ne consomment qu'un essai.
      if (derniere && derniere.createdAt.getTime() > maintenant.getTime() - DELAI_RATTRAPAGE_MS) {
        return { quoi: "rien" };
      }
      const faits = await tx.teamMemberEvent.count({ where: filtre });
      const details = { demandeId: l.id, gabarit: cible.gabarit };
      if (faits >= ESSAIS_RATTRAPAGE_MAX) {
        const trace = await tx.teamMemberEvent.findFirst({
          where: filtreEvenement(ACTION_EMAIL_ABANDONNE, l, cible.gabarit),
          select: { id: true },
        });
        if (trace) return { quoi: "rien" };
        // La trace est écrite par `tracerAbandon`, APRÈS le signalement : aucun signalement perdu.
        return { quoi: "abandon" };
      }
      await tx.teamMemberEvent.create({
        data: { memberId: l.memberId, action: ACTION_EMAIL_RATTRAPE, actor: "systeme", details },
      });
      return { quoi: "rattrape", ligne: l };
    }, OPTIONS_SERIALIZABLE),
  );
}

/** Écrit la trace d'abandon (une seule fois : relue sous verrou dans la transaction). Appelée après le signalement. */
export async function tracerAbandon(
  cible: Cible,
  pre: { id: string; siren: string | null },
  db: Pick<typeof prisma, "$transaction">,
): Promise<void> {
  await avecRelanceSerialisation(() =>
    db.$transaction(async (raw) => {
      const tx = raw as unknown as Tx;
      await verrouillerDemande(tx, { siren: pre.siren, demandeId: pre.id, avecDemande: true });
      const l = (await tx.teamMemberDemande.findUnique({
        where: { id: pre.id },
        select: { id: true, memberId: true },
      })) as { id: string; memberId: string } | null;
      if (!l) return;
      const deja = await tx.teamMemberEvent.findFirst({
        where: filtreEvenement(ACTION_EMAIL_ABANDONNE, l, cible.gabarit),
        select: { id: true },
      });
      if (deja) return;
      await tx.teamMemberEvent.create({
        data: {
          memberId: l.memberId,
          action: ACTION_EMAIL_ABANDONNE,
          actor: "systeme",
          details: { demandeId: l.id, gabarit: cible.gabarit },
        },
      });
    }, OPTIONS_SERIALIZABLE),
  );
}

/** Écrit la trace de l'alerte de proposition non partie (une seule fois : relue sous verrou). Appelée après l'alerte. */
export async function tracerAlerteOffre(
  cible: Cible,
  pre: { id: string; siren: string | null },
  db: Pick<typeof prisma, "$transaction">,
): Promise<void> {
  await avecRelanceSerialisation(() =>
    db.$transaction(async (raw) => {
      const tx = raw as unknown as Tx;
      await verrouillerDemande(tx, { siren: pre.siren, demandeId: pre.id, avecDemande: true });
      const l = (await tx.teamMemberDemande.findUnique({
        where: { id: pre.id },
        select: { id: true, memberId: true },
      })) as { id: string; memberId: string } | null;
      if (!l) return;
      const deja = await tx.teamMemberEvent.findFirst({
        where: filtreEvenement(ACTION_OFFRE_NON_PARTIE, l, cible.gabarit),
        select: { id: true },
      });
      if (deja) return;
      await tx.teamMemberEvent.create({
        data: {
          memberId: l.memberId,
          action: ACTION_OFFRE_NON_PARTIE,
          actor: "systeme",
          details: { demandeId: l.id, gabarit: cible.gabarit },
        },
      });
    }, OPTIONS_SERIALIZABLE),
  );
}

/** Texte sans donnée personnelle : le fait et le lien console. */
export function texteAlerteOffreNonPartie(id: string): string {
  const lien = `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `collaborateurs/demandes/${id}`)}`;
  return `⚠️ Une proposition d'appel n'est pas partie avant son heure limite : aucun courrier ne partira plus. ${lien}`;
}

/**
 * Les demandes de la page dont l'e-mail existe déjà (journal vivant ou corbeille de validation), lues en UN lot.
 * Lecture d'orientation seulement : `decider` refait la vérification complète dans la transaction.
 */
async function dejaPresentes(
  db: Pick<Db, "emailLog" | "emailOutbox">,
  cible: Cible,
  ids: string[],
): Promise<Set<string>> {
  const presentes = new Set<string>();
  const parCle = new Map<string, string>(); // clé du journal → identifiant de demande
  const parJob = new Map<string, string>(); // identifiant de tâche brut → identifiant de demande
  for (const id of ids) {
    const jobId = cible.jobId(id);
    parCle.set(jobIdSansDeuxPoints(jobId)!, id);
    parJob.set(jobId, id);
    parJob.set(jobIdSansDeuxPoints(jobId)!, id);
  }
  const lignes = await db.emailLog.findMany({
    where: { jobId: { in: [...parCle.keys()] }, template: cible.gabarit },
    select: { jobId: true, status: true, error: true },
  });
  for (const x of lignes) {
    if (x.status === EmailLogStatus.failed && x.error === MOTIF_MISE_EN_FILE) continue;
    const id = x.jobId ? parCle.get(x.jobId) : undefined;
    if (id) presentes.add(id);
  }
  const garde = await db.emailOutbox.findMany({
    where: { jobId: { in: [...parJob.keys()] } },
    select: { jobId: true },
  });
  for (const x of garde) {
    const id = x.jobId ? parJob.get(x.jobId) : undefined;
    if (id) presentes.add(id);
  }
  return presentes;
}

async function remettreEnFile(cible: Cible, l: LigneLue, maintenant: Date): Promise<void> {
  if (cible.gabarit === NOMS_APPEL_APPORTEUR.offre) {
    const r = await emettreOffre(l.id, undefined, maintenant);
    // Comme à l'envoi d'origine : l'opposition ferme la voie (plus de rattrapage), la mise en file date la transmission.
    if (r === "retenu" || r === "mis-en-file") {
      await prisma.teamMemberDemande.updateMany({
        where: { id: l.id, transmiseAt: null },
        data: r === "retenu" ? { informe: "non_envoye_opposition" } : { transmiseAt: maintenant },
      });
    }
  } else if (cible.gabarit === NOMS_APPEL_APPORTEUR.coordonnees) {
    await emettreCoordonnees(l.id);
  } else if (cible.gabarit === NOMS_APPEL_APPORTEUR.delaiFini) {
    await emettreDelaiFini(l.id);
  } else {
    await enfilerMessageClient(l);
  }
}

/** Un passage. Ne contacte personne par lui-même : il remet en file ce qui n'est jamais parti. */
export async function passerRattrapageEmailsAppel(
  maintenant: Date = new Date(),
  db: Pick<
    typeof prisma,
    "teamMemberDemande" | "$transaction" | "emailLog" | "emailOutbox"
  > = prisma,
  options: OptionsPassage = {},
): Promise<ResultatRattrapageAppel> {
  const res: ResultatRattrapageAppel = {
    rattrapes: 0,
    abandons: 0,
    alertes: 0,
    echecs: [],
    interrompu: false,
  };
  // Même règle que les envois (`emissionAppelPermise`) : réception en service (deux interrupteurs) OU offre déjà posée
  // sur la demande. Réception éteinte, seules les demandes qui portent une offre sont rattrapées.
  const enService = await receptionAppelEnService(db as never);

  const horloge = options.horloge ?? Date.now;
  const debut = horloge();
  const budget = options.budgetMs ?? BUDGET_PASSAGE_MS;
  const taille = options.taillePage ?? LOT;
  const tropLong = () => horloge() - debut >= budget;
  // Sans rappel `signaler`, l'abandon rejoint les échecs : l'appelant le voit.
  const signaler = options.signaler ?? ((e: Error) => void res.echecs.push(e));

  for (const cible of CIBLES) {
    let curseur: string | undefined;
    for (let page = 0; page < PAGES_MAX; page += 1) {
      if (tropLong()) {
        res.interrompu = true;
        return res;
      }
      let candidates: {
        id: string;
        siren: string | null;
        appelEtat: string | null;
        gardeJusquAt: Date | null;
      }[];
      let presentes: Set<string>;
      try {
        candidates = await db.teamMemberDemande.findMany({
          where: {
            regime: REGIME_APPEL_V4,
            ...cible.filtre,
            [cible.colonne]: {
              lte: new Date(maintenant.getTime() - DELAI_RATTRAPAGE_MS),
              gte: new Date(maintenant.getTime() - FENETRE_MS),
            },
          },
          select: { id: true, siren: true, appelEtat: true, gardeJusquAt: true },
          orderBy: [{ [cible.colonne]: "desc" }, { id: "desc" }],
          take: taille,
          ...(curseur ? { cursor: { id: curseur }, skip: 1 } : {}),
        });
        presentes = await dejaPresentes(
          db,
          cible,
          candidates.map((c) => c.id),
        );
      } catch (e) {
        if (codeAbsent(e)) throw e;
        res.echecs.push(neutre(e, "rattrapage non lu"));
        break;
      }
      for (const pre of candidates) {
        if (presentes.has(pre.id)) continue; // en bonne santé : aucune transaction
        if (!enService && !offreDejaPosee(pre)) continue; // pas d'offre posée, réception éteinte : rien ne part
        if (tropLong()) {
          res.interrompu = true;
          return res;
        }
        try {
          const d = await decider(cible, pre, db);
          if (d.quoi === "abandon") {
            // Plafond propre aux abandons : les autres attendent le passage suivant, sans trace.
            if (res.abandons >= ABANDONS_MAX_PAR_PASSAGE) continue;
            const abandon = new Error(
              `[demandes-appel] e-mail non parti après ${ESSAIS_RATTRAPAGE_MAX} rattrapages : ${cible.gabarit}`,
            );
            abandon.name = "EmailAppelNonParti";
            abandon.stack = `${abandon.name}: ${cible.gabarit}`;
            await signaler(abandon);
            await tracerAbandon(cible, pre, db);
            res.abandons += 1;
          } else if (d.quoi === "alerte_limite") {
            const statut = await (options.alerter ?? alerterUrgent)({
              cle: `offre-non-partie:${pre.id}`,
              texte: texteAlerteOffreNonPartie(pre.id),
              etape: "offre-non-partie",
            });
            // Parti (ou déjà parti) : la trace ferme la voie. Sinon le passage suivant recommence.
            if (statut === "envoye" || statut === "deja_envoye") {
              await tracerAlerteOffre(cible, pre, db);
              res.alertes += 1;
            }
          } else if (d.quoi === "rattrape") {
            res.rattrapes += 1;
            try {
              await remettreEnFile(cible, d.ligne, maintenant);
            } catch (e) {
              res.echecs.push(neutre(e, "remise en file"));
            }
          }
        } catch (e) {
          if (codeAbsent(e)) throw e;
          res.echecs.push(neutre(e, "rattrapage non écrit"));
        }
      }
      if (candidates.length < taille) break;
      curseur = candidates[candidates.length - 1]!.id;
    }
  }
  return res;
}
