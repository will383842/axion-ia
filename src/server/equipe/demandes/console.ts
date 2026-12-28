// [E3] Console « Demandes des pages » : lecture seule, pour Will.
//
// Ce que montre la liste : ce qui est arrivé, ce qui est parti, le rappel d'Axion-IA.com, la
// visio, la déclaration et l'issue. La seule durée calculée est celle d'Axion-IA.com, par ligne.
// Aucun envoi, aucune écriture, aucune tâche : la pastille #12 se calcule à la lecture.
import type { Prisma } from "../../../../prisma/generated/client";
import { fromParisLocalInput } from "@/lib/calendar-grid";
import { estJourOuvreDemandes, estMomentFermeDemandes } from "@/lib/equipe/jours-ouvres-demandes";
import { prisma } from "@/lib/prisma";
import { ENTITE_MESSAGE } from "@/lib/contact/accuse-attendu";
import { decryptPii } from "@/lib/pii-crypto";
import { slugDeLaPageDeOrigine } from "@/server/calendly/origine-page";
import { libelleLimite } from "@/server/equipe/demandes/garde-libelles";
import {
  etatGardeDepuisLigne,
  MOTIF_DOUBLON_CLOS,
  MOTIF_OCCUPEE_A_LA_RECEPTION,
} from "@/server/equipe/demandes/garde-repository";
import { JOB_ID_DEMANDE_VIA_PAGE } from "@/server/equipe/demandes/reprise";
import { A_VERIFIER } from "@/server/equipe/demandes/qui-appelle";
import {
  phraseQuiAppelle,
  type LigneQuiAppelleLue,
} from "@/server/equipe/demandes/qui-appelle-ligne";

type Db = Pick<
  typeof prisma,
  | "teamMemberDemande"
  | "submission"
  | "teamMember"
  | "emailLog"
  | "calendlyEvent"
  | "adminUser"
  | "teamMemberEvent"
  | "apporteurReseau"
>;

export const ISSUES = [
  "en_cours",
  "devis",
  "commande",
  "sans_suite",
  "deja_cliente",
  "doublon",
] as const;
export type IssueDemande = (typeof ISSUES)[number];

export const LIBELLES_ISSUE: Record<IssueDemande, string> = {
  en_cours: "en cours",
  devis: "devis",
  commande: "commande",
  sans_suite: "sans suite",
  deja_cliente: "déjà cliente",
  doublon: "doublon",
};

const ORIGINE_ECRITE = "Demande écrite";
const HEURE_PASTILLE = 18;
const LIMITE = 300;

// ── Mises en forme (heure de Paris) ──────────────────────────────────────────────────────────

function partiesParis(d: Date): Record<string, string> {
  return Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
}

/** « JJ/MM ». */
export function jjmm(d: Date): string {
  const p = partiesParis(d);
  return `${p["day"]}/${p["month"]}`;
}

/** « HH h MM ». */
export function hhMm(d: Date): string {
  const p = partiesParis(d);
  return `${p["hour"]} h ${p["minute"]}`;
}

/** Clé « AAAA-MM-JJ » du jour civil de Paris. */
function cleParis(d: Date): string {
  const p = partiesParis(d);
  return `${p["year"]}-${p["month"]}-${p["day"]}`;
}

function jourSuivant(cle: string): string {
  return new Date(Date.parse(`${cle}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

// ── Pastille #12 ─────────────────────────────────────────────────────────────────────────────

/**
 * Jour ouvré de la demande : le jour même s'il est ouvré et que la demande arrive avant 18 h,
 * sinon le jour ouvré suivant (heure de Paris).
 */
export function jourOuvreDe(recueAt: Date): string {
  let cle = cleParis(recueAt);
  const heure = Number(partiesParis(recueAt)["hour"]);
  const minutes = heure * 60 + Number(partiesParis(recueAt)["minute"]);
  if (!estMomentFermeDemandes(cle, minutes) && heure < HEURE_PASTILLE) return cle;
  for (let i = 0; i < 10; i += 1) {
    cle = jourSuivant(cle);
    if (estJourOuvreDemandes(cle)) return cle;
  }
  return cle;
}

/** Rappel vide ET 18 h passées (Paris) du jour ouvré de la demande. */
export function pastilleDemandeNonRappelee(
  recueAt: Date,
  rappelAxionAt: Date | null,
  maintenant: Date,
): boolean {
  if (rappelAxionAt) return false;
  const seuil = fromParisLocalInput(`${jourOuvreDe(recueAt)}T${HEURE_PASTILLE}:00`);
  return seuil !== null && maintenant.getTime() >= seuil.getTime();
}

// ── États, mots exacts ───────────────────────────────────────────────────────────────────────

const NON_ENVOYE: Record<string, string> = {
  non_envoye_pause: "non envoyé : information en pause",
  non_envoye_accord_manquant: "non envoyé : accord de publication manquant",
  non_envoye_interrupteur: "non envoyé : information éteinte",
  non_envoye_page_provisoire: "non envoyé : page pas encore validée, Axion-IA.com répond seule",
  non_envoye_opposition: "non envoyé : opposition",
  non_envoye_meme_entreprise:
    "non envoyé : entreprise du collaborateur lui-même, Axion-IA.com répond seule",
  non_envoye_dossier_inactif: "non envoyé : dossier plus actif, Axion-IA.com répond seule",
  non_envoye_erreur: "non envoyé : erreur",
};

interface JournalEnvoi {
  status: string;
  bouncedAt: Date | null;
}

export function etatEmailCollaborateur(
  demande: { informe: string; transmiseAt: Date | null },
  log: JournalEnvoi | null,
): string {
  const refus = NON_ENVOYE[demande.informe];
  if (refus) return refus;
  if (!log) return "en file";
  if (log.bouncedAt || log.status === "bounced") return "rebond";
  if (log.status === "sent") {
    return demande.informe === "avec_coordonnees"
      ? "parti (avec coordonnées)"
      : "parti (sans coordonnées)";
  }
  if (log.status === "failed" || log.status === "cancelled") return "non envoyé : erreur";
  return "en file";
}

export function etatEmailEntreprise(log: JournalEnvoi | null): string {
  if (!log) return "—";
  if (log.bouncedAt || log.status === "bounced") return "rebond";
  if (log.status === "sent") return "parti";
  if (log.status === "failed" || log.status === "cancelled") return "non envoyé : erreur";
  return "en file";
}

export function etatVisio(statut: string | null): string {
  if (statut === "scheduled") return "réservée";
  if (statut === "completed") return "tenue";
  if (statut === "canceled" || statut === "no_show") return "annulée";
  return "—";
}

export function libelleRappel(l: {
  rappelAxionAt: Date | null;
  rappelAxionPar: string | null;
  rappelAxionIssue: string | null;
  /** Régime appel : l'appel pris par la personne (texte simple, aucune erreur si absent). */
  appelPrisAt?: Date | null;
  /** Le contact réel de la personne ; `appelPrisAt` n'est que le clic « Je prends ». */
  rappelPersonneAt?: Date | null;
  prenom?: string | null;
}): string {
  if (!l.rappelAxionAt) {
    if (!l.appelPrisAt) return "à faire";
    if (l.rappelPersonneAt)
      return `appel fait le ${jjmm(l.rappelPersonneAt)} à ${hhMm(l.rappelPersonneAt)}`;
    return `pris par ${l.prenom?.trim() || "la personne"}, appel pas encore fait`;
  }
  const fin = l.rappelAxionIssue === "joint" ? "joint" : "pas joint";
  return `fait le ${jjmm(l.rappelAxionAt)} à ${hhMm(l.rappelAxionAt)} par ${l.rappelAxionPar ?? "—"} — ${fin}`;
}

/** Heures calendaires ; au-delà de 24 h : « {j} j {h} h ». Une valeur par ligne, jamais agrégée. */
export function libelleDelaiRappel(recueAt: Date, rappelAxionAt: Date): string {
  const minutes = Math.max(0, Math.round((rappelAxionAt.getTime() - recueAt.getTime()) / 60_000));
  const heures = Math.floor(minutes / 60);
  if (heures >= 24) return `Rappelée en ${Math.floor(heures / 24)} j ${heures % 24} h`;
  return `Rappelée en ${heures} h ${minutes % 60}`;
}

// ── Lecture ──────────────────────────────────────────────────────────────────────────────────

export interface FiltresDemandes {
  aRappeler?: boolean;
  sansVisio?: boolean;
  du?: Date | undefined;
  au?: Date | undefined;
  memberId?: string | undefined;
}

export interface LigneDemandePage {
  /** Identifiant d'une demande écrite ; `null` pour une visio directe. */
  id: string | null;
  origine: string;
  recueAt: Date;
  pageDe: string;
  pageMemberId: string | null;
  /** Dossier apporteur du collaborateur de la page (lien console) ; `null` si inconnu. */
  apporteurId: string | null;
  entreprise: string;
  rappelSouhaite: boolean | null;
  emailCollaborateur: string;
  emailEntreprise: string;
  rappelAxion: string;
  delaiRappel: string | null;
  visio: string;
  declaree: string;
  declaration: { apporteurId: string; presentationId: string | null } | null;
  issue: IssueDemande | null;
  issueModifiable: boolean;
  pastille: boolean;
  /**
   * [E10b] Visio réservée directement depuis une page : de quoi ouvrir le formulaire « Affecter à
   * {Prénom} » (collaborateur de la page, personne jointe). `null` pour une demande écrite, ou si la
   * page n'est reliée à aucun collaborateur.
   */
  affectation: {
    evenementId: string;
    apporteurId: string;
    prenom: string;
    personneNom: string;
    personneEmail: string;
  } | null;
}

export interface ResultatListe {
  lignes: LigneDemandePage[];
  nombrePastille: number;
}

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

function estIssue(v: string): v is IssueDemande {
  return (ISSUES as readonly string[]).includes(v);
}

function pageDe(m: { firstName: string; locationLabel: string | null } | undefined): string {
  if (!m) return "page retirée";
  return m.locationLabel ? `${m.firstName} · ${m.locationLabel}` : m.firstName;
}

function entrepriseDeLaReservation(payload: unknown): string {
  const invitee = (payload as { invitee?: { questions_and_answers?: unknown } } | null)?.invitee;
  const qr = Array.isArray(invitee?.questions_and_answers) ? invitee.questions_and_answers : [];
  for (const q of qr as Array<{ question?: unknown; answer?: unknown }>) {
    if (
      typeof q.question === "string" &&
      /entreprise|soci[ée]t[ée]/i.test(q.question) &&
      typeof q.answer === "string" &&
      q.answer.trim()
    ) {
      return q.answer.trim().slice(0, 120);
    }
  }
  return "entreprise non indiquée";
}

/** Nom de l'invité d'une réservation ; vide si la ligne a été effacée (RGPD). */
function nomInvite(v: string | null): string {
  const t = v?.trim() ?? "";
  return t.startsWith("[erased") ? "" : t;
}

const SELECTION_DEMANDE = {
  id: true,
  submissionId: true,
  memberId: true,
  apporteurId: true,
  rappelSouhaite: true,
  informe: true,
  transmiseAt: true,
  rappelAxionAt: true,
  rappelAxionPar: true,
  rappelAxionIssue: true,
  calendlyEventId: true,
  presentationId: true,
  declareeAt: true,
  issue: true,
  creeAt: true,
  appelPrisAt: true,
  rappelPersonneAt: true,
} as const;

type DemandeLue = Prisma.TeamMemberDemandeGetPayload<{ select: typeof SELECTION_DEMANDE }>;

/** « fait le … par … » : le nom de l'administrateur, jamais son identifiant (sans nom lisible, l'identifiant reste). */
async function nomsDesAdministrateurs(
  demandes: readonly DemandeLue[],
  db: Db,
): Promise<Map<string, string>> {
  const nomsAdmin = new Map<string, string>();
  const idsAdmin = [
    ...new Set(demandes.map((d) => d.rappelAxionPar).filter((x): x is string => !!x)),
  ];
  if (idsAdmin.length > 0) {
    try {
      const admins = await db.adminUser.findMany({
        where: { id: { in: idsAdmin } },
        select: { id: true, name: true },
      });
      for (const a of admins) if (a.name.trim()) nomsAdmin.set(a.id, a.name.trim());
    } catch {
      // table illisible : on garde l'identifiant
    }
  }
  return nomsAdmin;
}

/**
 * Les lignes d'écran des demandes données (membres, entreprises, journaux d'envoi, visios rattachées). Commun à la liste
 * et à la fiche : la fiche ne relit plus la liste du membre.
 */
async function lignesDesDemandes(
  demandes: readonly DemandeLue[],
  nomsAdmin: Map<string, string>,
  slugsVisio: string[],
  idsEvenementsDemandes: string[],
  maintenant: Date,
  db: Db,
) {
  const membres = await db.teamMember.findMany({
    where: {
      OR: [
        { id: { in: [...new Set(demandes.map((d) => d.memberId))] } },
        { slug: { in: slugsVisio }, status: "publie" },
      ],
    },
    select: {
      id: true,
      slug: true,
      firstName: true,
      locationLabel: true,
      status: true,
      apporteurReseauId: true,
    },
  });
  const parId = new Map(membres.map((m) => [m.id, m]));
  const parSlug = new Map(membres.filter((m) => m.status === "publie").map((m) => [m.slug, m]));

  const submissionIds = demandes.map((d) => d.submissionId);
  const submissions = submissionIds.length
    ? await db.submission.findMany({
        where: { id: { in: submissionIds } },
        select: { id: true, companyName: true, submittedAt: true },
      })
    : [];
  const parSubmission = new Map(submissions.map((s) => [s.id, s]));

  const jobIds = demandes.map((d) => `${JOB_ID_DEMANDE_VIA_PAGE}${d.id}`);
  const logsCollab = jobIds.length
    ? await db.emailLog.findMany({
        where: { jobId: { in: jobIds } },
        select: { jobId: true, status: true, bouncedAt: true },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const logCollabParJob = new Map<string, JournalEnvoi>();
  for (const l of logsCollab)
    if (l.jobId && !logCollabParJob.has(l.jobId)) logCollabParJob.set(l.jobId, l);

  const logsEntreprise = submissionIds.length
    ? await db.emailLog.findMany({
        where: { entityType: ENTITE_MESSAGE, entityId: { in: submissionIds } },
        select: { entityId: true, status: true, bouncedAt: true },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const logEntrepriseParSubmission = new Map<string, JournalEnvoi>();
  for (const l of logsEntreprise) {
    if (l.entityId && !logEntrepriseParSubmission.has(l.entityId)) {
      logEntrepriseParSubmission.set(l.entityId, l);
    }
  }

  const statutsEvenements = idsEvenementsDemandes.length
    ? await db.calendlyEvent.findMany({
        where: { id: { in: idsEvenementsDemandes } },
        select: { id: true, status: true },
      })
    : [];
  const statutParEvenement = new Map(statutsEvenements.map((e) => [e.id, e.status as string]));

  const lignes: LigneDemandePage[] = [];
  for (const d of demandes) {
    const s = parSubmission.get(d.submissionId);
    const recueAt = s?.submittedAt ?? d.creeAt;
    const issue = estIssue(d.issue) ? d.issue : "en_cours";
    lignes.push({
      id: d.id,
      origine: ORIGINE_ECRITE,
      recueAt,
      pageDe: pageDe(parId.get(d.memberId)),
      pageMemberId: d.memberId,
      apporteurId: d.apporteurId ?? parId.get(d.memberId)?.apporteurReseauId ?? null,
      entreprise: s?.companyName?.trim() || "entreprise non indiquée",
      rappelSouhaite: d.rappelSouhaite,
      emailCollaborateur: etatEmailCollaborateur(
        d,
        logCollabParJob.get(`${JOB_ID_DEMANDE_VIA_PAGE}${d.id}`) ?? null,
      ),
      emailEntreprise: etatEmailEntreprise(logEntrepriseParSubmission.get(d.submissionId) ?? null),
      rappelAxion: libelleRappel({
        ...d,
        prenom: parId.get(d.memberId)?.firstName ?? null,
        rappelAxionPar: d.rappelAxionPar
          ? (nomsAdmin.get(d.rappelAxionPar) ?? d.rappelAxionPar)
          : null,
      }),
      delaiRappel: d.rappelAxionAt ? libelleDelaiRappel(recueAt, d.rappelAxionAt) : null,
      visio: etatVisio(
        d.calendlyEventId ? (statutParEvenement.get(d.calendlyEventId) ?? null) : null,
      ),
      declaree: d.declareeAt ? "oui" : "—",
      declaration:
        d.declareeAt && d.apporteurId
          ? { apporteurId: d.apporteurId, presentationId: d.presentationId }
          : null,
      issue,
      issueModifiable: true,
      // Comme le menu : une demande close, ou déjà appelée par la personne, n'attend plus de rappel.
      pastille:
        issue === "en_cours" &&
        !d.rappelPersonneAt &&
        pastilleDemandeNonRappelee(recueAt, d.rappelAxionAt, maintenant),
      affectation: null,
    });
  }
  return { lignes, parSlug };
}

export async function lireDemandesPages(
  filtres: FiltresDemandes,
  maintenant: Date,
  db: Db = prisma,
): Promise<ResultatListe> {
  try {
    const where: Record<string, unknown> = {};
    if (filtres.aRappeler) where["rappelAxionAt"] = null;
    if (filtres.sansVisio) where["calendlyEventId"] = null;
    if (filtres.memberId) where["memberId"] = filtres.memberId;
    if (filtres.du || filtres.au) {
      where["creeAt"] = {
        ...(filtres.du ? { gte: filtres.du } : {}),
        ...(filtres.au ? { lte: filtres.au } : {}),
      };
    }
    const demandes = await db.teamMemberDemande.findMany({
      where: where as never,
      select: SELECTION_DEMANDE,
      orderBy: { creeAt: "desc" },
      take: LIMITE,
    });

    const nomsAdmin = await nomsDesAdministrateurs(demandes, db);

    // Visios directes (décision n° 52) : seulement sans filtre « À rappeler » (aucun rappel à noter).
    const evenements = filtres.aRappeler
      ? []
      : await db.calendlyEvent.findMany({
          where: {
            OR: [
              { utmTerm: { startsWith: "equipe-" } },
              { utmContent: { startsWith: "diagnostic:equipe-" } },
            ],
            ...(filtres.du || filtres.au
              ? {
                  capturedAt: {
                    ...(filtres.du ? { gte: filtres.du } : {}),
                    ...(filtres.au ? { lte: filtres.au } : {}),
                  },
                }
              : {}),
          },
          select: {
            id: true,
            status: true,
            capturedAt: true,
            utmTerm: true,
            utmContent: true,
            rawPayload: true,
            inviteeName: true,
            inviteeEmail: true,
          },
          orderBy: { capturedAt: "desc" },
          take: LIMITE,
        });
    const slugsVisio = new Map<string, string>();
    for (const e of evenements) {
      const slug = slugDeLaPageDeOrigine(e);
      if (slug) slugsVisio.set(e.id, slug);
    }

    const idsEvenementsDemandes = demandes
      .map((d) => d.calendlyEventId)
      .filter((x): x is string => !!x);
    const rattachees = new Set<string>(idsEvenementsDemandes);
    if (slugsVisio.size > 0) {
      const autres = await db.teamMemberDemande.findMany({
        where: { calendlyEventId: { in: [...slugsVisio.keys()] } },
        select: { calendlyEventId: true },
      });
      for (const a of autres) if (a.calendlyEventId) rattachees.add(a.calendlyEventId);
    }

    const { lignes, parSlug } = await lignesDesDemandes(
      demandes,
      nomsAdmin,
      [...new Set(slugsVisio.values())],
      idsEvenementsDemandes,
      maintenant,
      db,
    );

    if (!filtres.sansVisio || evenements.length > 0) {
      for (const e of evenements) {
        const slug = slugsVisio.get(e.id);
        const m = slug ? parSlug.get(slug) : undefined;
        if (!slug || !m || rattachees.has(e.id)) continue;
        if (filtres.memberId && filtres.memberId !== m.id) continue;
        if (filtres.sansVisio) continue;
        lignes.push({
          id: null,
          origine: `visio réservée depuis la page de ${m.firstName}`,
          recueAt: e.capturedAt,
          pageDe: pageDe(m),
          pageMemberId: m.id,
          apporteurId: m.apporteurReseauId ?? null,
          entreprise: entrepriseDeLaReservation(e.rawPayload),
          rappelSouhaite: null,
          emailCollaborateur: "—",
          emailEntreprise: "—",
          rappelAxion: "—",
          delaiRappel: null,
          visio: etatVisio(e.status as string),
          declaree: "—",
          declaration: null,
          issue: null,
          issueModifiable: false,
          pastille: false,
          affectation: m.apporteurReseauId
            ? {
                evenementId: e.id,
                apporteurId: m.apporteurReseauId,
                prenom: m.firstName,
                personneNom: nomInvite(e.inviteeName),
                personneEmail: e.inviteeEmail?.trim() ?? "",
              }
            : null,
        });
      }
    }

    lignes.sort((a, b) => b.recueAt.getTime() - a.recueAt.getTime());
    return { lignes, nombrePastille: lignes.filter((l) => l.pastille).length };
  } catch (e) {
    if (codeAbsent(e)) return { lignes: [], nombrePastille: 0 };
    throw e;
  }
}

export interface FicheDemande {
  ligne: LigneDemandePage;
  submissionId: string;
  /** Collaborateur de la page (ou de la déclaration) : pré-choix du formulaire d'affectation. */
  apporteurId: string | null;
  /** SIRET déclaré avec la demande (14 chiffres) : pré-remplit le formulaire d'affectation. */
  siret: string | null;
  message: string | null;
  journal: Array<{ quand: Date; texte: string }>;
  anterieures: Array<{ type: "demande" | "visio"; quand: Date; texte: string }>;
  /** « 👤 Qui appelle : … » ; `null` quand le régime d'appel est éteint (rien n'est affiché). */
  quiAppelle: string | null;
}

/** Statuts du rappel « 1 h avant », écrits au journal d'équipe par le passage planifié (`garde.ts`). */
const LIBELLES_RAPPEL_OFFRE: Record<string, string> = {
  envoye: "Rappel d'une heure avant l'échéance : e-mail envoyé",
  non_envoye_retenu: "Rappel d'une heure avant l'échéance : NON envoyé (adresse retenue)",
  non_envoye_sans_adresse: "Rappel d'une heure avant l'échéance : NON envoyé (aucune adresse)",
};

/**
 * Offre de priorité (régime « garde_v3 ») : heure limite, état, et qui l'a prise (prénom seulement, aucune coordonnée du
 * client). Lecture seule, jamais bloquante : toute erreur de lecture laisse ces lignes absentes.
 */
async function ajouterOffrePriorite(
  d: {
    id: string;
    memberId: string;
    apporteurId: string | null;
    regime: string | null;
    gardeJusquAt: Date | null;
    promesseClientAt: Date | null;
    rappelPersonneAt: Date | null;
    rappelPersonneIssue: string | null;
    repriseAt: Date | null;
    repriseMotif: string | null;
  },
  recueAt: Date,
  db: Db,
  ajout: (quand: Date | null | undefined, texte: string) => void,
): Promise<void> {
  try {
    if (d.regime === "appel_v4") {
      // Régime appel : on ne dit que ce que la ligne porte (aucune acceptation ni prise en charge n'est supposée).
      if (d.repriseMotif === MOTIF_OCCUPEE_A_LA_RECEPTION) {
        ajout(d.repriseAt ?? recueAt, "Entreprise déjà suivie : demande rendue à l'équipe");
        return;
      }
      if (d.repriseMotif === "autre_declaration") {
        ajout(d.repriseAt ?? recueAt, "Demande close : un autre apporteur a réservé l'entreprise");
        return;
      }
      if (!d.gardeJusquAt) return;
      const limiteAppel = libelleLimite(d.gardeJusquAt, recueAt);
      if (d.promesseClientAt === null) {
        ajout(recueAt, `Doublon rattaché à une offre d'appel en cours, échéance : ${limiteAppel}`);
      } else {
        ajout(recueAt, `Offre d'appel posée, heure limite : ${limiteAppel}`);
        if (d.repriseAt) ajout(d.repriseAt, "Offre d'appel non prise : demande rendue à l'équipe");
      }
      return;
    }
    if (d.regime !== "garde_v3" || !d.gardeJusquAt) return;
    const etat = etatGardeDepuisLigne({ ...d, majAt: recueAt });
    const limite = libelleLimite(d.gardeJusquAt, recueAt);
    if (etat === "RESERVEE") {
      let prenom = "";
      if (d.apporteurId) {
        const a = await db.apporteurReseau.findUnique({
          where: { id: d.apporteurId },
          select: { prenom: true },
        });
        try {
          prenom = (a?.prenom ? (decryptPii(a.prenom) ?? "") : "").trim();
        } catch {
          prenom = "";
        }
      }
      ajout(recueAt, `Offre de priorité posée, heure limite : ${limite}`);
      ajout(d.rappelPersonneAt, `Offre acceptée par ${prenom || "le collaborateur"}`);
    } else if (etat === "REPRISE") {
      ajout(recueAt, `Offre de priorité posée, heure limite : ${limite}`);
      ajout(
        d.repriseAt,
        d.repriseMotif === MOTIF_DOUBLON_CLOS
          ? "Doublon : offre fermée sans prise en charge"
          : "Offre caduque : demande prise en charge par la Société",
      );
    } else {
      ajout(
        recueAt,
        d.promesseClientAt === null
          ? `Doublon rattaché à une offre en cours, échéance : ${limite}`
          : `Offre de priorité en cours, heure limite : ${limite}`,
      );
    }
    const evenements = await db.teamMemberEvent.findMany({
      where: {
        memberId: d.memberId,
        action: "demande.rappel_offre",
        details: { path: ["demandeId"], equals: d.id },
      },
      select: { createdAt: true, details: true },
      orderBy: { createdAt: "asc" },
      take: 5,
    });
    for (const e of evenements) {
      const statut = (e.details as { statut?: unknown } | null)?.statut;
      const texte = typeof statut === "string" ? LIBELLES_RAPPEL_OFFRE[statut] : undefined;
      if (texte) ajout(e.createdAt, texte);
    }
  } catch {
    /* lecture seule : rien d'affiché plutôt qu'une fiche cassée */
  }
}

/** « Qui appelle ? » de la fiche : `null` hors régime d'appel ; « à vérifier dans la fiche » si la lecture échoue. */
async function lireQuiAppelle(
  d: LigneQuiAppelleLue & { memberId: string },
  maintenant: Date,
  db: Db,
) {
  try {
    if (d.regime !== "appel_v4") return null;
    const m = await db.teamMember.findUnique({
      where: { id: d.memberId },
      select: { firstName: true },
    });
    return phraseQuiAppelle(d, m?.firstName ?? null, maintenant);
  } catch {
    return A_VERIFIER;
  }
}

/** Fiche d'une demande : journal daté, message, et « Avant de rappeler ». Lecture seule. */
export async function lireDemande(
  id: string,
  maintenant: Date,
  db: Db = prisma,
): Promise<FicheDemande | null> {
  try {
    const d = await db.teamMemberDemande.findUnique({
      where: { id },
      select: {
        ...SELECTION_DEMANDE,
        siren: true,
        siret: true,
        relance1At: true,
        relance2At: true,
        relancesArreteesAt: true,
        relancesMotif: true,
        fenetreFinAt: true,
        fenetreRetireeAt: true,
        declareeAt: true,
        issueAt: true,
        regime: true,
        appelEtat: true,
        appelJusquAt: true,
        gardeJusquAt: true,
        promesseClientAt: true,
        rappelPersonneAt: true,
        rappelPersonneIssue: true,
        repriseAt: true,
        repriseMotif: true,
      },
    });
    if (!d) return null;
    // Lue par son identifiant : plus de relecture de la liste du membre (300 au plus).
    const nomsAdmin = await nomsDesAdministrateurs([d], db);
    const evenementsDemande = d.calendlyEventId ? [d.calendlyEventId] : [];
    const { lignes } = await lignesDesDemandes(
      [d],
      nomsAdmin,
      [],
      evenementsDemande,
      maintenant,
      db,
    );
    const ligne = lignes[0];
    if (!ligne) return null;
    const s = await db.submission.findUnique({
      where: { id: d.submissionId },
      select: { details: true, contactEmailHash: true },
    });
    const details = (s?.details ?? {}) as Record<string, unknown>;
    const message = typeof details["message"] === "string" ? details["message"] : null;

    const journal: FicheDemande["journal"] = [];
    const ajout = (quand: Date | null | undefined, texte: string) => {
      if (quand) journal.push({ quand, texte });
    };
    ajout(ligne.recueAt, "Demande reçue");
    ajout(d.transmiseAt, `E-mail au collaborateur : ${ligne.emailCollaborateur}`);
    ajout(d.rappelAxionAt, `Rappel d'Axion-IA.com : ${ligne.rappelAxion}`);
    ajout(d.relance1At, "Relance J+2 envoyée à l'entreprise");
    ajout(d.relance2At, "Relance J+7 envoyée à l'entreprise (la dernière)");
    ajout(d.relancesArreteesAt, `Relances arrêtées (${d.relancesMotif ?? "motif non noté"})`);
    ajout(d.declareeAt, "Entreprise déclarée par le collaborateur");
    ajout(d.fenetreRetireeAt, "Fenêtre de déclaration retirée");
    ajout(d.issueAt, `Issue : ${LIBELLES_ISSUE[estIssue(d.issue) ? d.issue : "en_cours"]}`);
    await ajouterOffrePriorite(d, ligne.recueAt, db, ajout);
    journal.sort((a, b) => a.quand.getTime() - b.quand.getTime());

    const anterieures: FicheDemande["anterieures"] = [];
    const empreinte = s?.contactEmailHash ?? null;
    const subsLues: string[] = [];
    if (empreinte) {
      const filtreOu: Array<Record<string, unknown>> = [];
      if (empreinte) filtreOu.push({ contactEmailHash: empreinte });
      const subs = await db.submission.findMany({
        where: {
          id: { not: d.submissionId },
          submittedAt: { lt: ligne.recueAt },
          ...(filtreOu.length ? { OR: filtreOu as never } : {}),
        },
        select: { id: true, submittedAt: true, companyName: true },
        orderBy: { submittedAt: "desc" },
        take: 10,
      });
      for (const x of subs) {
        subsLues.push(x.id);
        anterieures.push({ type: "demande", quand: x.submittedAt, texte: x.companyName });
      }
    }
    if (d.siren) {
      const memeSiren = await db.teamMemberDemande.findMany({
        where: { siren: d.siren, id: { not: id }, creeAt: { lt: ligne.recueAt } },
        select: { submissionId: true, creeAt: true },
        orderBy: { creeAt: "desc" },
        take: 10,
      });
      const dejaVues = new Set(subsLues);
      const aLire = memeSiren.map((x) => x.submissionId).filter((x) => !dejaVues.has(x));
      const noms = aLire.length
        ? await db.submission.findMany({
            where: { id: { in: aLire } },
            select: { id: true, companyName: true },
          })
        : [];
      const nomParId = new Map(noms.map((n) => [n.id, n.companyName]));
      for (const x of memeSiren) {
        if (dejaVues.has(x.submissionId)) continue;
        anterieures.push({
          type: "demande",
          quand: x.creeAt,
          texte: nomParId.get(x.submissionId) ?? "entreprise non indiquée",
        });
      }
      anterieures.sort((a, b) => b.quand.getTime() - a.quand.getTime());
    }
    return {
      ligne,
      submissionId: d.submissionId,
      siret: d.siret ?? null,
      apporteurId: d.apporteurId ?? null,
      message,
      journal,
      anterieures,
      quiAppelle: await lireQuiAppelle(d, maintenant, db),
    };
  } catch (e) {
    if (codeAbsent(e)) return null;
    throw e;
  }
}

/** Nombre pour l'entrée de menu (une lecture, tolérante à l'absence de table et au build stub). */
export async function compterPastilleDemandes(
  maintenant: Date,
  db: Db = prisma,
  options: { propagerPanne?: boolean } = {},
): Promise<number> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return 0;
  try {
    const ouvertes = await db.teamMemberDemande.findMany({
      // Une demande close, ou déjà appelée par la personne, n'attend plus de rappel.
      where: { rappelAxionAt: null, rappelPersonneAt: null, issue: "en_cours" },
      select: { submissionId: true, creeAt: true },
      orderBy: { creeAt: "desc" },
      take: 500,
    });
    return ouvertes.filter((d) => pastilleDemandeNonRappelee(d.creeAt, null, maintenant)).length;
  } catch (e) {
    if (options.propagerPanne && !codeAbsent(e)) throw e;
    return 0;
  }
}
