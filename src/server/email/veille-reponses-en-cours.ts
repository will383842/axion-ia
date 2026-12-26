/**
 * Veille des réponses écrites à la main restées « en cours d'envoi » (W1-S2).
 *
 * Une ligne `pending` dont plus aucun job BullMQ ne s'occupe (file vidée, envoi interrompu)
 * n'aurait aucun bouton dans la console. On la passe donc en « issue inconnue » : elle devient
 * traitable (« Réessayer » relit le marqueur Redis, `dejaParti`).
 *
 * ⛔ Cette veille N'ENVOIE RIEN et ne remet RIEN en file : aucun import de `sendEmail` ni
 * d'`enqueueEmail`. Elle ne touche jamais au verrou ni au marqueur Redis. Elle n'alerte pas
 * elle-même : `health.ts` lève les alertes (une alerte sur l'e-mail ne passe pas par l'e-mail).
 *
 * Écrire « perdue » à tort est sans doublon : le job qui reviendrait sort par `dejaParti`
 * (préfixe), ou, déjà en train d'envoyer, écrit `sent`.
 *
 * ⚠️ File muette (Redis coupé) : la connexion BullMQ n'abandonne jamais d'elle-même
 * (`maxRetriesPerRequest: null`), d'où le délai maximal sur chaque lecture. Sans réponse, rien
 * n'est écrit et `mesureImpossible` le dit.
 *
 * ⚠️ Trace AVANT clôture : l'appelant fournit `tracer`, qui écrit les alertes ; seules les lignes
 * tracées sont closes. Sans cela, un arrêt du worker entre les deux laisserait une vieille ligne
 * (hors fenêtre de rattrapage) close sans que personne ne l'apprenne.
 */
import { normaliserCibleId } from "@/lib/alertes/cible-id";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { emailsQueue } from "@/server/queue/queues";
import {
  CIBLE_LOT_REPONSES,
  cleMarqueurEnvoiReponse,
  cleVerrouEnvoiReponse,
  LOT_PAR_PASSAGE,
  MOTIF_ISSUE_INCONNUE,
  MOTIF_MANUEL_JAMAIS_PARTI,
  PREUVE_ABSENCE_VERROU_MS,
  PREFIXE_ISSUE_INCONNUE,
  MENTION_ALERTE_ECARTEE,
  TTL_MARQUEUR_ENVOYE_SEC,
  type GabaritReponse,
} from "@/lib/email/reponse-manuelle-etat";

/** Âge à partir duquel une réponse « en cours » est anormale. */
export const SEUIL_EN_COURS_MIN = 60;
/**
 * Attente entre les deux parcours de la file. « Réessayer » repasse la ligne `pending` AVANT de
 * mettre le job en file, et garde son `repliedAt` ancien : ce délai lui laisse le temps d'arriver.
 */
export const ATTENTE_ENTRE_PARCOURS_MS = 30_000;
/** Au-delà, la file (ou Redis) est tenue pour muette. */
export const DELAI_LECTURE_VEILLE_MS = 10_000;
/** `getJobs` rendant ce nombre de jobs, la liste est peut-être tronquée. */
export const BORNE_PARCOURS = 1000;
/** Lignes lues au plus, par table et par passage (les plus récentes d'abord). */
export const BORNE_LECTURE = 500;
/** Chaque table a la moitié du lot, et la part qu'elle n'utilise pas profite à l'autre. */
export { LOT_PAR_PASSAGE };
/** Rattrapage des alertes manquées : âge maximal de la ligne (vie du marqueur d'envoi). */
export const FENETRE_RATTRAPAGE_JOURS = 30;

const ETATS_FILE = ["active", "waiting", "delayed", "prioritized", "paused"] as const;
const GABARITS: readonly GabaritReponse[] = ["submission-reply", "candidature-reponse"];

export interface ConfigRedis {
  politique: string;
  aof: boolean;
}

/** Une réponse à signaler : identifiants internes et date, aucune donnée personnelle. */
export interface ReponseSignalee {
  gabarit: GabaritReponse;
  replyId: string;
  /** Fiche qui porte la réponse (message ou candidature). */
  ficheId: string;
  repliedAt: Date;
  /** Réessais déjà faits : distingue deux pertes de la même réponse. */
  essais: number;
  /** Dernier réessai ou dernier échec connu (`failedAt`). */
  tentativeLe?: Date;
  /** Mise en file du job le plus récent (réponses encore en file seulement). */
  enFileDepuis?: Date;
}

export interface VeilleReponses {
  /** Réponses dont un job existe depuis plus d'une heure (aucune écriture). */
  enFileDepuisTrop: ReponseSignalee[];
  /** Réponses sans job passées en « issue inconnue » par cette veille. */
  perduesCloses: ReponseSignalee[];
  /** Réponses en « issue inconnue » récentes dont aucune alerte ne porte cet essai. */
  interrompuesSansAlerte: ReponseSignalee[];
  /** Réponses tracées qui ont bougé avant l'écriture : leur alerte est à retirer. */
  tracesSansCloture: ReponseSignalee[];
  /** La file n'a pas pu être lue de façon sûre : aucune écriture n'a été faite. */
  mesureImpossible: boolean;
  redis: ConfigRedis | null;
}

interface LigneEnCours {
  id: string;
  repliedAt: Date;
  retryCount: number;
  failedAt: Date | null;
  submissionId?: string;
  applicationId?: string;
}

const estGabarit = (t: unknown): t is GabaritReponse =>
  typeof t === "string" && (GABARITS as readonly string[]).includes(t);

/** `replyId` (par gabarit) → horodatage du job le plus récent. `null` : liste douteuse. */
async function parcourirFile(): Promise<Map<string, number> | null> {
  if (!emailsQueue) return null;
  const jobs = await avecDelai(emailsQueue.getJobs([...ETATS_FILE], 0, BORNE_PARCOURS - 1));
  if (jobs.length >= BORNE_PARCOURS) return null;
  const parReponse = new Map<string, number>();
  for (const j of jobs) {
    const template: unknown = j?.data?.template;
    const replyId: unknown = j?.data?.payload?.["replyId"];
    if (!estGabarit(template) || typeof replyId !== "string") continue;
    const cle = `${template}:${replyId}`;
    parReponse.set(cle, Math.max(parReponse.get(cle) ?? 0, j.timestamp ?? 0));
  }
  return parReponse;
}

const attendre = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Rejette après `DELAI_LECTURE_VEILLE_MS`. */
function avecDelai<T>(promesse: Promise<T>): Promise<T> {
  let minuterie: NodeJS.Timeout | undefined;
  const limite = new Promise<never>((_, rejeter) => {
    minuterie = setTimeout(() => rejeter(new Error("délai dépassé")), DELAI_LECTURE_VEILLE_MS);
  });
  return Promise.race([promesse, limite]).finally(() => clearTimeout(minuterie));
}

/** `INFO` et non `CONFIG` (peut être désactivée). `null` si illisible ou incomplet. */
export async function lireConfigRedis(): Promise<ConfigRedis | null> {
  try {
    const [memoire, persistance] = await avecDelai(
      Promise.all([redis.info("memory"), redis.info("persistence")]),
    );
    const politique = /^maxmemory_policy:(\S+)/m.exec(String(memoire))?.[1];
    const aof = /^aof_enabled:(\d)/m.exec(String(persistance))?.[1];
    if (politique === undefined || aof === undefined) return null;
    return { politique, aof: aof === "1" };
  } catch {
    return null;
  }
}

export interface OptionsVeille {
  attenteMs?: number;
  /** Écrit la trace des clôtures à venir et rend celles qui l'ont été. */
  tracer?: (aClore: ReponseSignalee[]) => Promise<ReponseSignalee[]>;
}

/** Les `LOT_PAR_PASSAGE` premières de deux listes, chaque table ayant sa part réservée. */
function partager<T>(messages: T[], candidatures: T[]): T[] {
  const part = Math.ceil(LOT_PAR_PASSAGE / 2);
  const deMessages = messages.slice(0, Math.max(part, LOT_PAR_PASSAGE - candidatures.length));
  return [...deMessages, ...candidatures.slice(0, LOT_PAR_PASSAGE - deMessages.length)];
}

export async function veillerReponsesEnCours(
  maintenant: Date,
  options: OptionsVeille = {},
): Promise<VeilleReponses> {
  const resultat: VeilleReponses = {
    enFileDepuisTrop: [],
    perduesCloses: [],
    interrompuesSansAlerte: [],
    tracesSansCloture: [],
    mesureImpossible: false,
    redis: null,
  };
  const seuil = maintenant.getTime() - SEUIL_EN_COURS_MIN * 60_000;
  // Les exclusions de l'écriture valent dès la lecture : une ligne qu'on ne peut pas clore ne
  // doit pas occuper le lot.
  const where = {
    deliveryStatus: "pending" as const,
    sentAt: null,
    providerMessageId: null,
    OR: [{ errorMsg: null }, { NOT: { errorMsg: { startsWith: PREFIXE_ISSUE_INCONNUE } } }],
    repliedAt: { lte: new Date(seuil) },
  };
  const commun = { id: true, repliedAt: true, retryCount: true, failedAt: true } as const;
  const lot = { orderBy: { repliedAt: "desc" as const }, take: BORNE_LECTURE };

  const [messages, candidatures] = await Promise.all([
    prisma.submissionReply.findMany({
      where,
      select: { ...commun, submissionId: true },
      ...lot,
    }) as Promise<LigneEnCours[]>,
    prisma.jobApplicationReply.findMany({
      where,
      select: { ...commun, applicationId: true },
      ...lot,
    }) as Promise<LigneEnCours[]>,
  ]);

  if (messages.length + candidatures.length > 0) {
    await traiter(messages, candidatures, seuil, options, resultat);
  }
  try {
    resultat.interrompuesSansAlerte = await relireSansAlerte(maintenant, resultat.perduesCloses);
  } catch (e) {
    // Les réponses closes par CE passage doivent quand même être signalées.
    console.error(
      "[veille-reponses] rattrapage des alertes impossible :",
      e instanceof Error ? e.name : "inconnue",
    );
  }
  resultat.redis = await lireConfigRedis();
  return resultat;
}

const signaler = (g: GabaritReponse, l: LigneEnCours, enFile?: number): ReponseSignalee => ({
  gabarit: g,
  replyId: l.id,
  ficheId: l.submissionId ?? l.applicationId ?? "",
  repliedAt: l.repliedAt,
  essais: l.retryCount,
  ...(l.failedAt ? { tentativeLe: l.failedAt } : {}),
  ...(enFile === undefined ? {} : { enFileDepuis: new Date(enFile) }),
});

/**
 * Arrêt du processus entre l'écriture « issue inconnue » (veille ou worker) et son alerte : la
 * ligne n'est plus `pending`, rien d'autre ne la relèverait. Une alerte, même fermée à la main,
 * portant cet essai (ou un suivant) suffit à se taire.
 */
async function relireSansAlerte(
  maintenant: Date,
  dejaSignalees: ReponseSignalee[],
): Promise<ReponseSignalee[]> {
  const depuis = new Date(maintenant.getTime() - FENETRE_RATTRAPAGE_JOURS * 86_400_000);
  const args = {
    where: {
      deliveryStatus: "failed" as const,
      sentAt: null,
      // Préfixe et non texte exact : « Redis indisponible » est aussi une issue inconnue.
      errorMsg: { startsWith: PREFIXE_ISSUE_INCONNUE },
      OR: [{ repliedAt: { gte: depuis } }, { failedAt: { gte: depuis } }],
    },
    orderBy: { repliedAt: "desc" as const },
    take: BORNE_LECTURE,
  };
  const commun = { id: true, repliedAt: true, retryCount: true, failedAt: true } as const;
  const [messages, candidatures] = await Promise.all([
    prisma.submissionReply.findMany({
      ...args,
      select: { ...commun, submissionId: true },
    }) as Promise<LigneEnCours[]>,
    prisma.jobApplicationReply.findMany({
      ...args,
      select: { ...commun, applicationId: true },
    }) as Promise<LigneEnCours[]>,
  ]);
  const closes = new Set(dejaSignalees.map((r) => `${r.gabarit}:${r.replyId}`));
  const preparer = (g: GabaritReponse, lues: LigneEnCours[]) =>
    lues
      .filter((l) => !closes.has(`${g}:${l.id}`))
      .map((l) => ({ g, l, cible: normaliserCibleId(`${g}:${l.id}`) }));
  const deMessages = preparer("submission-reply", messages);
  const deCandidatures = preparer("candidature-reponse", candidatures);
  if (deMessages.length + deCandidatures.length === 0) return [];

  const alertes = await prisma.alerteSysteme.findMany({
    where: {
      code: "reponses_envoi_interrompu",
      OR: [
        { cibleId: { in: [...deMessages, ...deCandidatures].map((x) => x.cible) } },
        { cibleType: CIBLE_LOT_REPONSES },
      ],
    },
    select: { cibleId: true, metadata: true },
  });
  const signale = new Map<string, number>();
  const noter = (cle: string, essai: unknown) =>
    signale.set(cle, Math.max(signale.get(cle) ?? -1, typeof essai === "number" ? essai : 0));
  for (const a of alertes) {
    const meta = a.metadata as { essai?: unknown; references?: unknown } | null;
    if (Array.isArray(meta?.references)) {
      for (const ref of meta.references as { gabarit: string; replyId: string; essai: number }[]) {
        noter(normaliserCibleId(`${ref.gabarit}:${ref.replyId}`), ref.essai);
      }
    } else {
      noter(a.cibleId ?? "", meta?.essai);
    }
  }
  const sansAlerte = (x: (typeof deMessages)[number]) =>
    (signale.get(x.cible) ?? -1) < x.l.retryCount;
  return partager(deMessages.filter(sansAlerte), deCandidatures.filter(sansAlerte)).map((x) =>
    signaler(x.g, x.l),
  );
}

async function traiter(
  messages: LigneEnCours[],
  candidatures: LigneEnCours[],
  seuil: number,
  options: OptionsVeille,
  resultat: VeilleReponses,
): Promise<void> {
  const lignes: { g: GabaritReponse; l: LigneEnCours }[] = [
    ...messages.map((l) => ({ g: "submission-reply" as const, l })),
    ...candidatures.map((l) => ({ g: "candidature-reponse" as const, l })),
  ];

  let premier: Map<string, number> | null;
  try {
    premier = await parcourirFile();
  } catch {
    premier = null;
  }
  if (premier === null) {
    resultat.mesureImpossible = true;
    return;
  }

  const enFile: ReponseSignalee[] = [];
  const candidates: typeof lignes = [];
  for (const x of lignes) {
    const ts = premier.get(`${x.g}:${x.l.id}`);
    if (ts !== undefined) {
      if (ts <= seuil) enFile.push(signaler(x.g, x.l, ts));
    } else if ((x.l.failedAt ?? x.l.repliedAt).getTime() <= seuil) {
      // Âge de la DERNIÈRE tentative : un « Réessayer » récent garde un `repliedAt` ancien.
      candidates.push(x);
    }
  }
  resultat.enFileDepuisTrop = partager(
    enFile.filter((r) => r.gabarit === "submission-reply"),
    enFile.filter((r) => r.gabarit === "candidature-reponse"),
  );
  if (candidates.length === 0) return;

  await attendre(options.attenteMs ?? ATTENTE_ENTRE_PARCOURS_MS);
  let second: Map<string, number> | null;
  try {
    second = await parcourirFile();
  } catch {
    second = null;
  }
  if (second === null) {
    resultat.mesureImpossible = true;
    return;
  }

  const absentes = candidates.filter((x) => !second.has(`${x.g}:${x.l.id}`));
  const aClore = partager(
    absentes.filter((x) => x.g === "submission-reply"),
    absentes.filter((x) => x.g === "candidature-reponse"),
  ).map((x) => ({ ...x, reponse: signaler(x.g, x.l) }));
  if (aClore.length === 0) return;
  const tracees = options.tracer
    ? new Set(
        (await options.tracer(aClore.map((x) => x.reponse))).map(
          (r) => `${r.gabarit}:${r.replyId}`,
        ),
      )
    : null;

  for (const { g, l, reponse } of aClore) {
    if (tracees && !tracees.has(`${g}:${l.id}`)) continue;
    const args = {
      where: {
        id: l.id,
        deliveryStatus: "pending" as const,
        sentAt: null,
        providerMessageId: null,
        // Un « Réessayer » passé depuis la lecture a avancé ce compteur : 0 ligne.
        retryCount: l.retryCount,
        OR: [{ errorMsg: null }, { NOT: { errorMsg: { startsWith: PREFIXE_ISSUE_INCONNUE } } }],
      },
      data: {
        deliveryStatus: "failed" as const,
        // Dernière tentative connue, JAMAIS l'heure du passage : « Marquer comme envoyée » la
        // recopie dans `sentAt` et `lastRepliedAt`.
        failedAt: l.failedAt ?? l.repliedAt,
        errorMsg: MOTIF_ISSUE_INCONNUE,
      },
    };
    try {
      const r =
        g === "submission-reply"
          ? await prisma.submissionReply.updateMany(args)
          : await prisma.jobApplicationReply.updateMany(args);
      if (r.count === 1) resultat.perduesCloses.push(reponse);
      else if (tracees) resultat.tracesSansCloture.push(reponse);
    } catch (e) {
      console.error(
        "[veille-reponses] écriture impossible sur une réponse :",
        e instanceof Error ? e.name : "inconnue",
      );
    }
  }
}

/*
 * E-mails écrits à la main (lot 6). Même règle : la veille N'ENVOIE RIEN, ne remet rien en file,
 * ne touche ni au verrou ni au marqueur. C'est le seul filet si le site s'arrête entre la base et
 * la file.
 *
 * Ligne `en_file` depuis plus de 30 min :
 *  - tâche vivante : rien (le worker s'en charge) ;
 *  - marqueur « parti » (ou `envoyeLe` rempli) : réparée en `envoye` ;
 *  - verrou sans marqueur : issue inconnue, jamais rejouée ;
 *  - tâche d'état inconnu sans marqueur : issue inconnue (« Réessayer » la tient pour vivante) ;
 *  - ni verrou ni marqueur, tâche absente, échouée ou finie : `echec` rejouable, seulement sous
 *    `PREUVE_ABSENCE_VERROU_MS` ; au-delà, le verrou a pu expirer : issue inconnue.
 * Une seule lecture impossible (file ou Redis) : AUCUNE écriture de tout le passage.
 *
 * Interrupteur non relu ici : des lignes déjà en file restent à surveiller après son extinction.
 * Sans ligne, le passage coûte une lecture en base et rien d'autre.
 */

/** Âge de mise en file à partir duquel un e-mail manuel encore `en_file` est anormal. */
export const SEUIL_MANUEL_EN_FILE_MIN = 30;

export { MOTIF_MANUEL_JAMAIS_PARTI, PREUVE_ABSENCE_VERROU_MS };

/**
 * Même forme que `idJobEmailManuel` (`server/email-manuel/envoyer.ts`), recopiée pour ne pas tirer
 * le serveur des actions dans le graphe du worker. Un test tient les deux égales.
 */
export const idTacheEmailManuel = (emailManuelId: string, n: number): string =>
  `email-manuel-${emailManuelId}-${n}`;

/** États BullMQ d'une tâche qui peut encore agir. */
const ETATS_VIVANTS: ReadonlySet<string> = new Set([
  "active",
  "waiting",
  "delayed",
  "prioritized",
  "paused",
  "waiting-children",
]);

/** Un e-mail manuel à signaler : identifiants internes et date, aucune donnée personnelle. */
export interface EmailManuelSignale {
  emailManuelId: string;
  /** Numéro de mise en file : distingue deux pertes du même e-mail. */
  n: number;
  entiteType: string;
  entiteId: string;
  misEnFileLe: Date;
  issue: "rejouable" | "issue_inconnue";
  /** Motif écrit sur la ligne par le worker (constante, aucune donnée de personne). */
  motif?: string | null;
}

export interface VeilleManuels {
  /** Lignes passées en `echec` (rejouables ou en issue inconnue). */
  closes: EmailManuelSignale[];
  /** Lignes réparées en `envoye`. */
  reparees: number;
  /** Lignes tracées qui ont bougé avant l'écriture : leur alerte est à retirer. */
  tracesSansCloture: EmailManuelSignale[];
  /** File ou Redis illisible : aucune écriture n'a été faite. */
  mesureImpossible: boolean;
  /** Issues inconnues écrites ailleurs (worker), en `echec` ou `retenu`, restées sans alerte. */
  signalees: EmailManuelSignale[];
}

export interface OptionsVeilleManuels {
  /** Écrit la trace des clôtures à venir et rend celles qui l'ont été. */
  tracer?: (aClore: EmailManuelSignale[]) => Promise<EmailManuelSignale[]>;
}

const lireManuelsEnFile = (seuil: Date) =>
  prisma.emailManuel.findMany({
    where: {
      statut: "en_file",
      OR: [{ misEnFileLe: { lte: seuil } }, { misEnFileLe: null, modifieLe: { lte: seuil } }],
    },
    select: {
      id: true,
      entiteType: true,
      entiteId: true,
      tentatives: true,
      misEnFileLe: true,
      modifieLe: true,
      envoyeLe: true,
    },
    orderBy: { misEnFileLe: "asc" },
    take: BORNE_LECTURE,
  });
type LigneManuelle = Awaited<ReturnType<typeof lireManuelsEnFile>>[number];

type ConstatManuel =
  | { l: LigneManuelle; suite: "envoye"; messageId: string | null; envoyeLe: Date }
  | { l: LigneManuelle; suite: EmailManuelSignale["issue"] };

/** `null` : une tâche s'en occupe encore. Lève si la file ou Redis ne répond pas. */
async function constater(
  l: LigneManuelle,
  maintenant: Date,
  debutPassage: number,
): Promise<ConstatManuel | null> {
  if (!emailsQueue) throw new Error("file absente");
  const tache = await avecDelai(emailsQueue.getJob(idTacheEmailManuel(l.id, l.tentatives)));
  const etat = tache ? await avecDelai(tache.getState()) : null;
  if (etat !== null && ETATS_VIVANTS.has(etat)) return null;
  // Verrou AVANT marqueur : le worker pose le marqueur puis libère le verrou, jamais l'inverse.
  const verrou = await avecDelai(redis.get(cleVerrouEnvoiReponse("email-manuel", l.id)));
  // L'heure de CETTE lecture, pas celle du début du passage : sur un passage long, un verrou
  // expiré entre-temps passerait pour « jamais posé ».
  const heureVerrou = maintenant.getTime() + (Date.now() - debutPassage);
  const cle = cleMarqueurEnvoiReponse("email-manuel", l.id);
  const marqueur = await avecDelai(redis.get(cle));
  if (marqueur) {
    // La date d'envoi se déduit de la vie restante du marqueur, pas de l'heure du passage.
    const reste = await avecDelai(redis.pttl(cle));
    const envoyeLe =
      reste > 0
        ? new Date(maintenant.getTime() - (TTL_MARQUEUR_ENVOYE_SEC * 1000 - reste))
        : (l.misEnFileLe ?? l.modifieLe);
    return { l, suite: "envoye", messageId: marqueur, envoyeLe };
  }
  if (l.envoyeLe) return { l, suite: "envoye", messageId: null, envoyeLe: l.envoyeLe };
  const age = heureVerrou - (l.misEnFileLe ?? l.modifieLe).getTime();
  const rienParti = verrou === null && etat !== "unknown" && age < PREUVE_ABSENCE_VERROU_MS;
  return { l, suite: rienParti ? "rejouable" : "issue_inconnue" };
}

/** La ligne telle qu'elle a été lue : changée entre-temps, rien ne s'écrit. */
const inchangee = (l: LigneManuelle) => ({
  id: l.id,
  statut: "en_file",
  tentatives: l.tentatives,
  modifieLe: l.modifieLe,
  envoyeLe: l.envoyeLe,
});

async function ecrireManuel(
  l: LigneManuelle,
  data: Record<string, string | Date | null>,
): Promise<boolean | null> {
  try {
    const r = await prisma.emailManuel.updateMany({ where: inchangee(l), data });
    return r.count === 1;
  } catch (e) {
    console.error(
      "[veille-emails-manuels] écriture impossible sur une ligne :",
      e instanceof Error ? e.name : "inconnue",
    );
    return null;
  }
}

/** Un `echec` plus ancien n'est plus relu pour son alerte. */
const FENETRE_ECHECS_A_SIGNALER_MS = 7 * 24 * 3600_000;

/**
 * Le worker clôt aussi en « issue inconnue » (règle des 23 h, verrou orphelin) sans lever
 * d'alerte. Lecture de la base seule : aucun envoi, aucune écriture sur la ligne. Une alerte « à
 * vérifier » déjà écrite pour ce numéro de mise en file, même fermée à la main, suffit ; une
 * alerte écartée parce que la ligne avait changé ne compte pas.
 */
async function signalerIssuesInconnues(
  maintenant: Date,
  tracer: NonNullable<OptionsVeilleManuels["tracer"]>,
  dejaCloses: readonly EmailManuelSignale[],
): Promise<EmailManuelSignale[]> {
  try {
    const depuis = new Date(maintenant.getTime() - FENETRE_ECHECS_A_SIGNALER_MS);
    const lignes = await prisma.emailManuel.findMany({
      where: {
        motif: { startsWith: PREFIXE_ISSUE_INCONNUE },
        // Une ligne retenue puis notée « issue inconnue » n'a pas de date d'échec.
        OR: [
          { statut: "echec", echecLe: { gte: depuis } },
          { statut: "retenu", modifieLe: { gte: depuis } },
        ],
      },
      select: {
        id: true,
        entiteType: true,
        entiteId: true,
        tentatives: true,
        misEnFileLe: true,
        modifieLe: true,
        motif: true,
      },
      orderBy: { modifieLe: "desc" },
      take: BORNE_LECTURE,
    });
    const closes = new Set(dejaCloses.map((r) => r.emailManuelId));
    const candidats = lignes
      .filter((l) => !closes.has(l.id))
      .map((l) => ({ l, cible: normaliserCibleId(`${l.id}:${l.tentatives}`) }));
    if (candidats.length === 0) return [];
    const alertes = await prisma.alerteSysteme.findMany({
      where: {
        code: "emails_manuels_interrompus",
        cibleId: { in: candidats.map((c) => c.cible) },
      },
      select: { cibleId: true, message: true, metadata: true },
    });
    const couvertes = new Set(
      alertes
        .filter(
          (a) =>
            (a.metadata as { issue?: unknown } | null)?.issue === "issue_inconnue" &&
            !a.message.endsWith(MENTION_ALERTE_ECARTEE),
        )
        .map((a) => a.cibleId),
    );
    const aSignaler = candidats
      .filter((c) => !couvertes.has(c.cible))
      .slice(0, LOT_PAR_PASSAGE)
      .map(({ l }) => ({
        emailManuelId: l.id,
        n: l.tentatives,
        entiteType: l.entiteType,
        entiteId: l.entiteId,
        misEnFileLe: l.misEnFileLe ?? l.modifieLe,
        issue: "issue_inconnue" as const,
        motif: l.motif,
      }));
    return aSignaler.length > 0 ? await tracer(aSignaler) : [];
  } catch (e) {
    console.error(
      "[veille-emails-manuels] issues inconnues illisibles :",
      e instanceof Error ? e.name : "inconnue",
    );
    return [];
  }
}

export async function veillerEmailsManuels(
  maintenant: Date,
  options: OptionsVeilleManuels = {},
): Promise<VeilleManuels> {
  const resultat = await veillerLignesEnFile(maintenant, options);
  if (options.tracer) {
    resultat.signalees = await signalerIssuesInconnues(maintenant, options.tracer, resultat.closes);
  }
  return resultat;
}

async function veillerLignesEnFile(
  maintenant: Date,
  options: OptionsVeilleManuels,
): Promise<VeilleManuels> {
  const debutPassage = Date.now();
  const resultat: VeilleManuels = {
    closes: [],
    reparees: 0,
    tracesSansCloture: [],
    mesureImpossible: false,
    signalees: [],
  };
  const lignes = await lireManuelsEnFile(
    new Date(maintenant.getTime() - SEUIL_MANUEL_EN_FILE_MIN * 60_000),
  );

  // Tout est lu avant la première écriture.
  const constats: ConstatManuel[] = [];
  try {
    for (const l of lignes) {
      const c = await constater(l, maintenant, debutPassage);
      if (c) constats.push(c);
      if (constats.length >= LOT_PAR_PASSAGE) break;
    }
  } catch {
    resultat.mesureImpossible = true;
    return resultat;
  }

  const aClore: { l: LigneManuelle; signale: EmailManuelSignale }[] = [];
  for (const c of constats) {
    if (c.suite === "envoye") {
      const ecrit = await ecrireManuel(c.l, {
        statut: "envoye",
        envoyeLe: c.envoyeLe,
        ...(c.messageId === null ? {} : { idRelais: c.messageId.slice(0, 500) }),
        echecLe: null,
        motif: null,
        modifieLe: maintenant,
      });
      if (ecrit) resultat.reparees += 1;
      continue;
    }
    aClore.push({
      l: c.l,
      signale: {
        emailManuelId: c.l.id,
        n: c.l.tentatives,
        entiteType: c.l.entiteType,
        entiteId: c.l.entiteId,
        misEnFileLe: c.l.misEnFileLe ?? c.l.modifieLe,
        issue: c.suite,
      },
    });
  }
  if (aClore.length === 0) return resultat;

  const tracees = options.tracer
    ? new Set((await options.tracer(aClore.map((x) => x.signale))).map((r) => r.emailManuelId))
    : null;
  for (const { l, signale } of aClore) {
    if (tracees && !tracees.has(l.id)) continue;
    const ecrit = await ecrireManuel(l, {
      statut: "echec",
      echecLe: maintenant,
      motif: signale.issue === "rejouable" ? MOTIF_MANUEL_JAMAIS_PARTI : MOTIF_ISSUE_INCONNUE,
      modifieLe: maintenant,
    });
    if (ecrit) resultat.closes.push(signale);
    // `null` (écriture en panne) : la ligne reste `en_file`, l'alerte aussi, reprise au suivant.
    else if (ecrit === false && tracees) resultat.tracesSansCloture.push(signale);
  }
  return resultat;
}
