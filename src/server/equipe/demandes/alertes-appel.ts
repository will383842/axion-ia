/**
 * Alertes INTERNES du régime appel (`appel_v4`) : quatre étapes, un message Telegram chacune (salon Clients).
 *
 *  · U1 : la demande vient d'être reprise à l'échéance (`repriseMotif = appel_echu`), sans rappel d'Axion-IA.com ;
 *  · U2 : l'heure annoncée au client est dépassée (`promesseClientAt`), demande reprise, sans rappel ;
 *  · U3 : deux heures ouvrées après la reprise (même mesure que `etat-rappel.ts`), toujours sans rappel ;
 *  · U4 : une option ou un essai dont l'heure est dépassée de plus de 30 minutes sans reprise (l'échéance est en panne).
 *
 * Appelé par le passage `demandes-reprise` (toutes les 5 minutes), APRÈS l'échéance et sa réparation ; une panne ici
 * n'arrête rien (l'appelant n'attend aucune valeur). Aucune migration, aucune file, aucun cron : les lignes se lisent
 * en base, la clé « en cours » puis « envoyé » de `alerterUrgent` dit ce qui est déjà parti (clé `appel-uN:<id>`).
 *
 * La BASE dit ce qui est dû, REDIS dit ce qui est parti. Redis indisponible (`sans_garde`) : rien n'est parti de
 * manière vérifiable, donc on n'envoie QUE si le moment dû tombe dans ]maintenant − 5 min ; maintenant], ce qui fait
 * une alerte par étape et non une toutes les 5 minutes.
 *
 * Un échec d'envoi est compté EN BASE (`teamMemberEvent` `demande.alerte_echec` {demandeId, etape}). Au 3e échec, ou tout
 * de suite si Telegram n'est pas configuré, un e-mail INTERNE de repli part (jobId stable, relu dans EmailLog avant la
 * mise en file). Cet e-mail ne dépend pas de `equipe.garde_demandes`. Le module ne dépend pas non plus de l'interrupteur
 * `fenetreRappel` : il ne lit que des lignes `appel_v4`, qui n'existent que si le régime a été allumé ailleurs.
 *
 * Deux plafonds par passage. Plafond de 15 : l'envoi réussi et l'échec comptent ; `deja_envoye`, `en_cours`,
 * `sans_garde` et un échec dont le repli est DÉJÀ parti ne comptent pas (une panne de Telegram n'affame pas les
 * alertes suivantes). Plafond de 30 TENTATIVES (`MAX_TENTATIVES_PAR_PASSAGE`) : chaque essai réel auprès de Telegram
 * compte, y compris pour une alerte dont le repli est déjà parti, ce qui borne la durée d'un passage (10 s par essai)
 * pendant une panne qui fait attendre. Les alertes sans échec connu passent AVANT celles déjà en échec : une alerte
 * nouvelle n'est jamais bloquée par des anciennes.
 * Un délai de 10 s dépassé est un échec, même si l'envoi aboutit ensuite (voir `envoyerBorne`). Ce délai couvre aussi
 * la requête « entreprise déjà suivie » (calculée dans `alerterUrgent`) : une base lente peut faire compter un échec
 * pour une alerte qui partira ensuite. Même cas, même issue acceptée : au pire un e-mail de repli en trop.
 * Aucun repérage de demande « de test » : seules les soumissions effacées sont ignorées.
 *
 * Aucune donnée personnelle dans les messages : l'étape, le lien console, et « entreprise déjà suivie » quand la
 * prise en charge a été refusée. Sans `server-only` : tourne dans le worker.
 */
import { alerterUrgent, type StatutUrgent } from "@/features/apporteurs-reseau/alerte-telegram";
import {
  ETAT_APPEL_ATTRIBUEE,
  ETAT_APPEL_FORCEE,
} from "@/features/apporteurs-reseau/attribution-appel";
import {
  ETAT_APPEL_CLOSE_AUTRE,
  MOTIF_REPRISE_AUTRE_DECLARATION,
} from "@/features/apporteurs-reseau/cloture-autre-declaration";
import { REGIME_APPEL_V4 } from "@/features/apporteurs-reseau/option-appel";
import { adminPath } from "@/lib/admin-path";
import { destinataireAlertesClients } from "@/lib/destinataires-internes";
import { ALERTE_NON_RECONTACTE_MINUTES_OUVREES } from "@/lib/equipe/fenetre-rappel";
import { ajouterMinutesOuvrees, minutesOuvreesEntre } from "@/lib/heures-ouvrees";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { formatParisDateTime } from "@/server/notifications/format";
import { enqueueEmail } from "@/server/queue/queues";

import {
  ACTION_PRISE_EN_CHARGE_REFUSEE,
  MOTIF_APPEL_ECHU,
  MOTIF_APPEL_SANS_OFFRE,
} from "./echeance-appel";
import { MOTIF_OCCUPEE_A_LA_RECEPTION } from "./garde-repository";

export type EtapeAlerteAppel = "u1" | "u2" | "u3" | "u4";

export const ACTION_ALERTE_ECHEC = "demande.alerte_echec";
/** Nombre d'échecs d'envoi (comptés en base) après lequel l'e-mail interne de repli part. */
export const SEUIL_ECHECS_ALERTE_APPEL = 3;
/** Au plus 15 alertes envoyées (ou en échec) par passage, les plus anciennes d'abord. */
export const MAX_ALERTES_PAR_PASSAGE = 15;
/** Au plus 30 essais réels auprès de Telegram par passage, quel que soit leur résultat. */
export const MAX_TENTATIVES_PAR_PASSAGE = 30;
/** Un envoi Telegram qui dépasse ce délai est compté comme un échec. */
export const DELAI_TELEGRAM_MS = 10_000;
/** U4 : retard toléré sur une option ou un essai avant de dire que l'échéance est en panne. */
export const RETARD_U4_MS = 30 * 60_000;
/** Redis indisponible : le moment dû doit tomber dans cette fenêtre (un passage). */
export const FENETRE_SANS_GARDE_MS = 5 * 60_000;
/** Même horizon que `alertes-reprise.ts` : au-delà, une demande n'est plus alertée. */
const HORIZON_MS = 5 * 86_400_000;
const LOT_PAR_ETAPE = 100;
/** U3 ne lit que ces motifs de reprise du régime appel (jamais `echeance`, `email_non_remis`, `sans_fenetre` : autre module). */
export const MOTIFS_U3: string[] = [
  MOTIF_APPEL_ECHU,
  MOTIF_APPEL_SANS_OFFRE,
  MOTIF_OCCUPEE_A_LA_RECEPTION,
];

export const cleAlerteAppel = (etape: EtapeAlerteAppel, id: string): string =>
  `appel-${etape}:${id}`;
export const jobIdRepliAlerteAppel = (etape: EtapeAlerteAppel, id: string): string =>
  `appel-alerte-repli-${etape}-${id}`;

type Db = Pick<typeof prisma, "teamMemberDemande" | "teamMemberEvent" | "emailLog" | "submission">;

export interface DependancesAlertesAppel {
  alerter: typeof alerterUrgent;
  enfiler: typeof enqueueEmail;
  /** Délai d'un envoi Telegram (injectable pour les tests). */
  delaiTelegramMs: number;
}

export const DEPENDANCES_ALERTES_APPEL: DependancesAlertesAppel = {
  alerter: alerterUrgent,
  enfiler: enqueueEmail,
  delaiTelegramMs: DELAI_TELEGRAM_MS,
};

export interface ResultatAlertesAppel {
  envoyees: number;
  echecs: number;
  replis: number;
}

interface Candidate {
  id: string;
  memberId: string;
  submissionId: string;
  etape: EtapeAlerteAppel;
  /** Le moment où l'alerte est devenue due. */
  du: Date;
  echue: boolean;
}

const SELECTION = {
  id: true,
  memberId: true,
  submissionId: true,
  repriseAt: true,
  repriseMotif: true,
  promesseClientAt: true,
  appelJusquAt: true,
  appelEtat: true,
} as const;

/** Ce qui arrête toute alerte : rappel posé, issue close, rendez-vous pris. Pas de reprise nécessaire pour U4. */
const OUVERTE = {
  regime: REGIME_APPEL_V4,
  issue: "en_cours",
  rappelAxionAt: null,
  calendlyEventId: null,
} as const;

/**
 * Demandes closes ailleurs : l'entreprise est réservée par un autre apporteur (`close_autre` / `autre_declaration`),
 * ou la demande est attribuée par la console (`attribuee`, `forcee`). Un client déjà suivi ne se rappelle plus :
 * aucune alerte des étapes u1 à u3 ne les invite à le faire. Écarté dans la requête ET relu sur la ligne.
 */
const ETATS_CLOS_AILLEURS: string[] = [
  ETAT_APPEL_CLOSE_AUTRE,
  ETAT_APPEL_ATTRIBUEE,
  ETAT_APPEL_FORCEE,
];
const SANS_CLOTURE_AILLEURS = {
  AND: [
    { OR: [{ repriseMotif: null }, { repriseMotif: { not: MOTIF_REPRISE_AUTRE_DECLARATION } }] },
    { OR: [{ appelEtat: null }, { appelEtat: { notIn: ETATS_CLOS_AILLEURS } }] },
  ],
};

function closeAilleurs(l: { repriseMotif: string | null; appelEtat: string | null }): boolean {
  return (
    l.repriseMotif === MOTIF_REPRISE_AUTRE_DECLARATION ||
    (l.appelEtat !== null && ETATS_CLOS_AILLEURS.includes(l.appelEtat))
  );
}

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

const nomErreur = (e: unknown): string => (e instanceof Error ? e.name : "erreur");

function signaler(etape: string, e: unknown): void {
  // Nom d'étape et nom d'erreur seulement : aucune donnée personnelle.
  console.error(`[alertes-appel] ${etape} non terminé (${nomErreur(e)})`);
}

/** Les lignes dues, toutes étapes confondues, triées de la plus ancienne à la plus récente. */
async function lireCandidates(maintenant: Date, db: Db): Promise<Candidate[]> {
  const t = maintenant.getTime();
  const depuis = new Date(t - HORIZON_MS);
  const lecture = async (
    etape: EtapeAlerteAppel,
    where: object,
    du: (l: LigneLue) => Date | null,
    tri: "repriseAt" | "appelJusquAt" = "repriseAt",
    ecarteCloses = true,
  ): Promise<Candidate[]> => {
    try {
      const lignes = (await db.teamMemberDemande.findMany({
        where: { ...OUVERTE, ...where, ...(ecarteCloses ? SANS_CLOTURE_AILLEURS : {}) },
        select: SELECTION,
        orderBy: { [tri]: "asc" },
        take: LOT_PAR_ETAPE,
      })) as LigneLue[];
      const rendu: Candidate[] = [];
      for (const l of lignes) {
        if (ecarteCloses && closeAilleurs(l)) continue;
        const moment = du(l);
        if (!moment || moment.getTime() > t || moment.getTime() < depuis.getTime()) continue;
        rendu.push({
          id: l.id,
          memberId: l.memberId,
          submissionId: l.submissionId,
          etape,
          du: moment,
          echue: l.repriseMotif === MOTIF_APPEL_ECHU,
        });
      }
      return rendu;
    } catch (e) {
      if (codeAbsent(e)) throw e;
      // Une étape illisible n'arrête pas les autres.
      signaler(`lecture ${etape}`, e);
      return [];
    }
  };

  const reprise = { repriseAt: { gte: depuis, lte: maintenant } };
  const [u1, u2, u3, u4] = await Promise.all([
    lecture("u1", { ...reprise, repriseMotif: MOTIF_APPEL_ECHU }, (l) => l.repriseAt),
    lecture(
      "u2",
      { ...reprise, promesseClientAt: { not: null, lte: maintenant } },
      (l) => l.promesseClientAt,
    ),
    // Seuls les deux motifs du régime appel : les autres motifs de reprise ont leurs alertes dans `alertes-reprise.ts`.
    lecture("u3", { ...reprise, repriseMotif: { in: MOTIFS_U3 } }, (l) => {
      if (!l.repriseAt) return null;
      // Même mesure que `etat-rappel.ts` : minutes ouvrées entre la reprise et maintenant.
      if (minutesOuvreesEntre(l.repriseAt, maintenant) < ALERTE_NON_RECONTACTE_MINUTES_OUVREES) {
        return null;
      }
      return ajouterMinutesOuvrees(l.repriseAt, ALERTE_NON_RECONTACTE_MINUTES_OUVREES);
    }),
    // Même conditions que l'échéance : sans reprise, sans rappel de la personne, sans contact joint.
    lecture(
      "u4",
      {
        repriseAt: null,
        rappelPersonneAt: null,
        appelContactId: null,
        appelEtat: { in: ["option", "essai"] },
        appelJusquAt: { gte: depuis, lte: new Date(t - RETARD_U4_MS) },
      },
      (l) => (l.appelJusquAt ? new Date(l.appelJusquAt.getTime() + RETARD_U4_MS) : null),
      "appelJusquAt",
      // U4 surveille la panne de l'échéance, pas le rappel d'un client : elle ne dépend pas de ces clôtures.
      false,
    ),
  ]);
  return [...u1, ...u2, ...u3, ...u4].sort(
    (a, b) =>
      a.du.getTime() - b.du.getTime() || a.id.localeCompare(b.id) || a.etape.localeCompare(b.etape),
  );
}

interface LigneLue {
  appelEtat: string | null;
  id: string;
  memberId: string;
  submissionId: string;
  repriseAt: Date | null;
  repriseMotif: string | null;
  promesseClientAt: Date | null;
  appelJusquAt: Date | null;
}

const lienConsole = (id: string): string =>
  `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `collaborateurs/demandes/${id}`)}`;

/** Texte sans donnée personnelle : l'étape, le lien, et « entreprise déjà suivie » si la prise en charge est refusée. */
export function texteAlerteAppel(etape: EtapeAlerteAppel, id: string, dejaSuivie: boolean): string {
  const suite = dejaSuivie ? " Entreprise déjà suivie." : "";
  const lien = lienConsole(id);
  switch (etape) {
    case "u1":
      return `⏰ Appel échu : une demande est reprise par Axion-IA.com, à rappeler.${suite} ${lien}`;
    case "u2":
      return `⏰ L'heure annoncée au client est passée : la demande n'a pas été rappelée par Axion-IA.com.${suite} ${lien}`;
    case "u3":
      return `🚨 Deux heures ouvrées après la reprise : la demande n'est toujours pas rappelée.${suite} ${lien}`;
    case "u4":
      return `⚠️ Échéance en panne : une option d'appel est dépassée de plus de 30 minutes sans reprise. Vérifier le passage des échéances. ${lien}`;
  }
}

async function dejaSuivie(db: Db, c: Candidate): Promise<boolean> {
  if (!c.echue) return false;
  try {
    const e = await db.teamMemberEvent.findFirst({
      where: {
        action: ACTION_PRISE_EN_CHARGE_REFUSEE,
        details: { path: ["demandeId"], equals: c.id },
      },
      select: { id: true },
    });
    return Boolean(e);
  } catch {
    return false;
  }
}

/**
 * Telegram, borné : au-delà du délai, l'envoi compte comme un échec (la clé « en cours » expire seule).
 * ⚠️ La promesse d'envoi n'est pas annulée : elle peut aboutir APRÈS le délai. On peut donc écrire un échec, voire
 * envoyer le repli, pour une alerte pourtant partie sur Telegram. Accepté : au pire un e-mail en trop, jamais une
 * alerte perdue.
 */
async function envoyerBorne(
  dep: DependancesAlertesAppel,
  arg: Parameters<typeof alerterUrgent>[0],
): Promise<StatutUrgent> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      dep.alerter(arg),
      new Promise<StatutUrgent>((resolve) => {
        minuteur = setTimeout(() => resolve("echec"), dep.delaiTelegramMs);
      }),
    ]);
  } catch {
    return "echec";
  } finally {
    if (minuteur) clearTimeout(minuteur);
  }
}

async function compterEchecs(db: Db, c: Candidate): Promise<number> {
  return db.teamMemberEvent.count({
    where: {
      action: ACTION_ALERTE_ECHEC,
      AND: [
        { details: { path: ["demandeId"], equals: c.id } },
        { details: { path: ["etape"], equals: c.etape } },
      ],
    },
  });
}

/**
 * E-mail interne de repli : une seule fois par étape et par demande (jobId stable, relu dans EmailLog AVANT la mise en
 * file, car les anciens jobId d'une file sont effacés). Ne dépend d'aucun interrupteur. Rend vrai s'il est parti.
 */
async function envoyerRepli(
  db: Db,
  dep: DependancesAlertesAppel,
  c: Candidate,
): Promise<"parti" | "deja_parti" | "non_parti"> {
  const jobId = jobIdRepliAlerteAppel(c.etape, c.id);
  const vu = await db.emailLog.findFirst({ where: { jobId }, select: { id: true } });
  if (vu) return "deja_parti";
  const r = await dep.enfiler(
    "alerte-demande-client",
    destinataireAlertesClients(),
    "fr",
    {
      canal: "alerte-appel",
      typeDemande: "Alerte d'appel non partie sur Telegram",
      nom: "",
      collaborateur: "",
      recuLe: formatParisDateTime(new Date()),
      lignes: [
        `Étape : ${c.etape.toUpperCase()}`,
        texteAlerteAppel(c.etape, c.id, false).replace(/^\S+\s/, ""),
      ],
      consoleUrl: lienConsole(c.id),
    },
    { jobId, entityType: "TeamMemberDemande", entityId: c.id, clientId: null },
  );
  return r.enqueued === true ? "parti" : "non_parti";
}

async function traiter(
  db: Db,
  dep: DependancesAlertesAppel,
  c: Candidate,
  maintenant: Date,
  resultat: ResultatAlertesAppel,
  essais: { tentatives: number },
): Promise<boolean> {
  const t = maintenant.getTime();
  // Redis coupé : seulement si le moment dû tombe dans ]maintenant − 5 min ; maintenant].
  const dansFenetre = c.du.getTime() > t - FENETRE_SANS_GARDE_MS && c.du.getTime() <= t;
  const statut = await envoyerBorne(dep, {
    cle: cleAlerteAppel(c.etape, c.id),
    // Lu APRÈS la réservation : une alerte déjà partie ou en cours ne coûte aucune requête.
    texte: async () => texteAlerteAppel(c.etape, c.id, await dejaSuivie(db, c)),
    etape: `appel-${c.etape}`,
    groupe: "clients",
    refuserSansGarde: !dansFenetre,
  });
  // Un essai réel : ni « déjà envoyé », ni « en cours », ni « sans garde » (rien n'a été demandé à Telegram).
  if (statut === "envoye" || statut === "echec" || statut === "non_configure")
    essais.tentatives += 1;
  if (statut === "envoye") {
    resultat.envoyees += 1;
    return true;
  }
  if (statut !== "echec" && statut !== "non_configure") return false;

  resultat.echecs += 1;
  // L'échec est compté EN BASE ; au-delà du seuil on cesse d'écrire (le repli est déjà parti ou parti sans suite).
  let echecs = await compterEchecs(db, c);
  if (statut === "echec" && echecs < SEUIL_ECHECS_ALERTE_APPEL) {
    await db.teamMemberEvent.create({
      data: {
        memberId: c.memberId,
        action: ACTION_ALERTE_ECHEC,
        actor: "systeme",
        details: { demandeId: c.id, etape: c.etape },
      },
    });
    echecs += 1;
  }
  if (statut === "non_configure" || echecs >= SEUIL_ECHECS_ALERTE_APPEL) {
    const repli = await envoyerRepli(db, dep, c);
    if (repli === "parti") resultat.replis += 1;
    // Le repli était déjà parti à un passage précédent : cette alerte n'a plus rien à faire passer, elle ne tient plus
    // une place du plafond (sinon les plus anciennes, en échec permanent, affameraient les suivantes).
    if (repli === "deja_parti") return false;
  }
  return true;
}

/** Les couples « étape:demande » qui ont déjà un échec compté en base (une seule requête). Illisible : aucun tri. */
async function clesEnEchec(db: Db, maintenant: Date): Promise<Set<string>> {
  try {
    const lignes = (await db.teamMemberEvent.findMany({
      where: {
        action: ACTION_ALERTE_ECHEC,
        createdAt: { gte: new Date(maintenant.getTime() - HORIZON_MS) },
      },
      select: { details: true },
      take: 5000,
    })) as Array<{ details: unknown }>;
    const cles = new Set<string>();
    for (const l of lignes) {
      const d = (l.details ?? {}) as { demandeId?: unknown; etape?: unknown };
      if (typeof d.demandeId === "string" && typeof d.etape === "string") {
        cles.add(`${d.etape}:${d.demandeId}`);
      }
    }
    return cles;
  } catch {
    return new Set();
  }
}

export async function passerAlertesAppel(
  maintenant: Date,
  db: Db = prisma,
  dep: DependancesAlertesAppel = DEPENDANCES_ALERTES_APPEL,
): Promise<ResultatAlertesAppel> {
  const resultat: ResultatAlertesAppel = { envoyees: 0, echecs: 0, replis: 0 };
  try {
    const candidates = await lireCandidates(maintenant, db);
    if (candidates.length === 0) return resultat;
    // Demandes effacées : ignorées (une soumission absente ou mise en corbeille ne reçoit rien). Aucun repérage de
    // « test » : ce que saisit le client ne dispense jamais d'une alerte (cf. `garde-test.ts`).
    const ids = [...new Set(candidates.map((c) => c.submissionId))];
    const vivantes = new Set(
      (
        await db.submission.findMany({
          where: { id: { in: ids }, deletedAt: null },
          select: { id: true },
        })
      ).map((s) => s.id),
    );
    const enEchec = await clesEnEchec(db, maintenant);
    // Les alertes jamais en échec d'abord (ordre d'ancienneté conservé dans chaque groupe).
    const ordonnees = [
      ...candidates.filter((c) => !enEchec.has(`${c.etape}:${c.id}`)),
      ...candidates.filter((c) => enEchec.has(`${c.etape}:${c.id}`)),
    ];
    const essais = { tentatives: 0 };
    let comptees = 0;
    for (const c of ordonnees) {
      if (comptees >= MAX_ALERTES_PAR_PASSAGE) break;
      if (essais.tentatives >= MAX_TENTATIVES_PAR_PASSAGE) break;
      if (!vivantes.has(c.submissionId)) continue;
      try {
        if (await traiter(db, dep, c, maintenant, resultat, essais)) comptees += 1;
      } catch (e) {
        if (codeAbsent(e)) throw e;
        // Jamais bloquant : la ligne sera revue au passage suivant.
        comptees += 1;
        signaler("ligne", e);
      }
    }
  } catch (e) {
    // Worker en avance sur la migration : table ou colonne absente. Sortie sans bruit.
    if (!codeAbsent(e)) signaler("passage", e);
  }
  return resultat;
}
