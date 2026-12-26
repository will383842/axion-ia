/**
 * Règle « appel réel » : les émetteurs des e-mails du régime `appel_v4`.
 *
 * Une fonction par e-mail. Chacune lit la ligne (jamais une charge reçue de l'appelant), refuse tout ce qui n'est pas du
 * régime `appel_v4`, et ne met en file qu'avec :
 *   · un `jobId` STABLE (`demande-appel-<e-mail>-<identifiant>`) : un même e-mail rejoué ne part pas deux fois ;
 *   · une charge `{ v: 1, demandeId, limiteAt, … }` que les gabarits `demande-appel-*` savent lire.
 * `prenom` est celui de l'APPORTEUR destinataire (sa salutation), facultatif.
 * Aucune coordonnée du client (nom, e-mail, téléphone, message, besoin libre) dans une charge, un `jobId` ou un journal :
 * seul le nom de l'entreprise, déjà présent dans l'e-mail d'offre, y figure.
 *
 * « UNE SEULE FOIS » : deux garanties de force différente.
 *   · Le message au client (C2) est gardé EN BASE : `c2DemandeAt` est posé par une écriture conditionnelle
 *     (`updateMany … where … null`) qui se termine avant toute mise en file ; la mise en file vient ensuite, jamais dans
 *     une transaction.
 *   · Les SEPT e-mails à l'apporteur (offre, coordonnées, rappeler, réservée, attribuée, délai fini, réponse) ne tiennent
 *     QUE par le `jobId` stable : la file écarte un doublon tant qu'elle garde le job (7 jours). Passé ce délai, un geste
 *     rejoué enverrait un second e-mail. Ce n'est pas une garantie en base. Avant de brancher les gestes, soit cette durée
 *     suffit, soit une colonne comme celle de C2 est posée (autre PR).
 * Les fonctions de ce module sont appelées par les
 * gestes de l'apporteur et par l'échéance (autres PR) : rien ici ne les branche. Les contrôles au départ
 * (`relecture-au-depart.ts`) relisent l'état au moment de l'envoi.
 */
import { prisma } from "@/lib/prisma";
import { emissionAppelPermise } from "./reception-en-service";
import { decryptPii } from "@/lib/pii-crypto";
import { envoyer } from "@/features/apporteurs-reseau/envois";
import { jobIdSansDeuxPoints, resultatDeLEnfilage } from "@/server/email/envoi-monde";
import { enqueueEmail } from "@/server/queue/queues";
import { VERSION_CHARGE_APPEL } from "@/lib/email/templates/demande-appel-noms";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { jobIdDejaGare } from "@/server/email/outbox-service";
import { declarationTranchee } from "./declaration-tranchee";
import { QUESTION_MAX } from "./examen-appel-delai";
import { rappelGardeActif } from "./rappel-garde";
import { heureRappelAvant } from "@/lib/equipe/garde-demande";

export const REGIME_APPEL = "appel_v4";

/** `retenu` : relais ou opposition ; `ignore` : rien à envoyer (régime, état ou donnée manquante) ; `deja` : déjà réservé. */
export type ResultatEmission = "mis-en-file" | "retenu" | "ignore" | "deja" | "indisponible";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** `SubmissionInboundReply.id` est un `cuid`, pas un UUID. */
const CUID = /^c[a-z0-9]{24}$/;

function partiesParis(d: Date): Record<string, string> {
  const o: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d)) {
    o[p.type] = p.value;
  }
  return o;
}

/** « jeudi 17 décembre » (heure de Paris). */
export function libelleJour(d: Date): string {
  const p = partiesParis(d);
  return `${p["weekday"]} ${p["day"]} ${p["month"]}`;
}

/** « jeudi 17 décembre, 12 h » ou « jeudi 17 décembre, 12 h 30 » (heure de Paris). Précédé de « d'ici » par le gabarit. */
export function libelleLimiteAppel(d: Date): string {
  return `${libelleJour(d)}, ${libelleHeure(d)}`;
}

/** « 12 h » (heure pleine) ou « 12 h 30 » (heure de Paris). Jamais « 12 h 00 ». */
export function libelleHeure(d: Date): string {
  const p = partiesParis(d);
  const minutes = p["minute"] === "00" ? "" : ` ${p["minute"]}`;
  return `${Number(p["hour"])} h${minutes}`;
}

const SELECTION = {
  id: true,
  submissionId: true,
  apporteurId: true,
  regime: true,
  appelEtat: true,
  appelJusquAt: true,
  appelPrisAt: true,
  gardeJusquAt: true,
  repriseAt: true,
  affectation: true,
  c2DemandeAt: true,
  c2EnvoyeAt: true,
  rappelSouhaite: true,
} as const;

async function lireLigne(demandeId: string) {
  if (!UUID.test(demandeId)) return null;
  const l = await prisma.teamMemberDemande.findUnique({
    where: { id: demandeId },
    select: SELECTION,
  });
  return l && l.regime === REGIME_APPEL ? l : null;
}
type Ligne = NonNullable<Awaited<ReturnType<typeof lireLigne>>>;

async function nomEntreprise(submissionId: string): Promise<string> {
  const s = await prisma.submission.findUnique({
    where: { id: submissionId },
    select: { companyName: true },
  });
  return s?.companyName?.trim() || "Une entreprise";
}

/** L'adresse de l'apporteur et la charge de sa salutation (`prenom`, omis s'il manque ou ne se lit pas). */
async function lireApporteur(
  apporteurId: string,
): Promise<{ adresse: string; salut: { prenom?: string } } | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { email: true, prenom: true },
  });
  const adresse = a ? decryptPii(a.email) : null;
  if (!a || !adresse) return null;
  let prenom = "";
  try {
    prenom = (a.prenom ? decryptPii(a.prenom) : "") ?? "";
  } catch {
    // Prénom illisible : « Bonjour, », l'e-mail part quand même.
  }
  return { adresse, salut: prenom.trim() ? { prenom: prenom.trim() } : {} };
}

const aussiResultat = (r: string): ResultatEmission =>
  r === "envoye" || r === "en-validation"
    ? "mis-en-file"
    : r === "retenu"
      ? "retenu"
      : "indisponible";

/** La charge commune : version, demande, heure limite (ISO) si elle existe. Jamais une coordonnée du client. */
function charge(
  demandeId: string,
  limiteAt: Date | null,
  champs: Record<string, unknown>,
): Record<string, unknown> {
  return {
    v: VERSION_CHARGE_APPEL,
    demandeId,
    ...(limiteAt ? { limiteAt: limiteAt.toISOString() } : {}),
    ...champs,
  };
}

// ── A1 — l'offre (appelée par `informer.ts`) ─────────────────────────────────────────────────────────────────────

/** `jobId` de l'offre : un e-mail par demande. */
export const jobIdOffre = (demandeId: string): string => `demande-appel-offre-${demandeId}`;

/**
 * A1. L'heure limite est celle de la LIGNE (`gardeJusquAt`) ; une ligne sans heure à venir n'envoie rien. `entreprise`
 * vient de l'appelant (déjà lue) ; absente, la ligne est relue.
 */
export async function emettreOffre(
  demandeId: string,
  entreprise?: string | null,
  maintenant: Date = new Date(),
): Promise<ResultatEmission> {
  const l = await lireLigne(demandeId);
  if (!l?.apporteurId || !l.gardeJusquAt || l.gardeJusquAt.getTime() <= maintenant.getTime()) {
    return "ignore";
  }
  if (l.appelEtat !== null || l.appelPrisAt !== null || l.repriseAt !== null) return "ignore";
  const qui = await lireApporteur(l.apporteurId);
  if (!qui) return "indisponible";
  const nom = entreprise?.trim() || (await nomEntreprise(l.submissionId));
  const r = await envoyer({
    gabarit: "demande-appel-offre",
    destinataire: qui.adresse,
    payload: charge(l.id, l.gardeJusquAt, {
      ...qui.salut,
      entreprise: nom,
      limite: libelleLimiteAppel(l.gardeJusquAt),
      rappelSouhaite: l.rappelSouhaite,
    }),
    entityType: "ApporteurReseau",
    entityId: l.apporteurId,
    jobId: jobIdOffre(l.id),
  });
  return aussiResultat(r);
}

// ── A3 — les coordonnées, après la prise ─────────────────────────────────────────────────────────────────────────

/** `jobId` des coordonnées : un e-mail par demande. */
export const jobIdCoordonnees = (demandeId: string): string =>
  `demande-appel-coordonnees-${demandeId}`;

export async function emettreCoordonnees(demandeId: string): Promise<ResultatEmission> {
  const l = await lireLigne(demandeId);
  if (!l?.apporteurId || l.appelPrisAt === null || !l.appelJusquAt || l.repriseAt !== null) {
    return "ignore";
  }
  const qui = await lireApporteur(l.apporteurId);
  if (!qui) return "indisponible";
  const r = await envoyer({
    gabarit: "demande-appel-coordonnees",
    destinataire: qui.adresse,
    payload: charge(l.id, l.appelJusquAt, {
      ...qui.salut,
      entreprise: await nomEntreprise(l.submissionId),
      limite: libelleLimiteAppel(l.appelJusquAt),
    }),
    entityType: "ApporteurReseau",
    entityId: l.apporteurId,
    jobId: jobIdCoordonnees(l.id),
  });
  return aussiResultat(r);
}

// ── A5 — on peut rappeler (un e-mail par essai) ──────────────────────────────────────────────────────────────────

/** `numeroEssai` : 1, 2… L'essai fait partie du `jobId` : le deuxième essai a son propre e-mail. */
export async function emettreRappeler(
  demandeId: string,
  numeroEssai: number,
): Promise<ResultatEmission> {
  if (!Number.isInteger(numeroEssai) || numeroEssai < 1) return "ignore";
  const l = await lireLigne(demandeId);
  if (!l?.apporteurId || l.appelEtat !== "essai" || !l.appelJusquAt || l.repriseAt !== null) {
    return "ignore";
  }
  const qui = await lireApporteur(l.apporteurId);
  if (!qui) return "indisponible";
  const r = await envoyer({
    gabarit: "demande-appel-rappeler",
    destinataire: qui.adresse,
    payload: charge(l.id, l.appelJusquAt, {
      ...qui.salut,
      entreprise: await nomEntreprise(l.submissionId),
      limite: libelleLimiteAppel(l.appelJusquAt),
    }),
    entityType: "ApporteurReseau",
    entityId: l.apporteurId,
    jobId: `demande-appel-rappeler-${l.id}-${numeroEssai}`,
  });
  return aussiResultat(r);
}

// ── C2 — au client, une seule fois ───────────────────────────────────────────────────────────────────────────────

/**
 * « Nous avons essayé de vous joindre ». UNE SEULE FOIS par demande : `c2DemandeAt` est posé par une écriture
 * conditionnelle (`where c2DemandeAt null`) ; seul l'appel qui l'a posée met en file. Mise en file refusée par la file :
 * la réservation est levée pour qu'un autre essai puisse la reprendre ; un message retenu (opposition) la garde.
 * L'adresse du client est lue ici, déchiffrée pour la mise en file, jamais journalisée ni mise dans le `jobId`.
 */
export async function emettreMessageClient(
  demandeId: string,
  maintenant: Date = new Date(),
): Promise<ResultatEmission> {
  const l = await lireLigne(demandeId);
  if (!l || l.c2DemandeAt !== null || l.c2EnvoyeAt !== null) return l ? "deja" : "ignore";
  if (l.repriseAt !== null || !l.appelJusquAt) return "ignore";
  const reserve = await prisma.teamMemberDemande.updateMany({
    where: { id: l.id, regime: REGIME_APPEL, c2DemandeAt: null, c2EnvoyeAt: null },
    data: { c2DemandeAt: maintenant },
  });
  if (reserve.count !== 1) return "deja";
  return mettreEnFileMessageClient(l.id, maintenant);
}

/**
 * La réservation `c2DemandeAt = reserveAt` est DÉJÀ posée (par `emettreMessageClient`, ou dans la transaction d'un geste
 * de l'apporteur) : met le message en file (`jobId` stable), puis pose `c2EnvoyeAt` seulement si la file l'a accepté.
 * File refusée ou adresse absente : la réservation est levée (un autre essai pourra la reprendre) et `c2EnvoyeAt` reste
 * vide ; un message retenu (opposition) garde la réservation. Ne lève jamais.
 */
export async function mettreEnFileMessageClient(
  demandeId: string,
  reserveAt: Date,
): Promise<ResultatEmission> {
  const lever = async () => {
    try {
      await prisma.teamMemberDemande.updateMany({
        where: { id: demandeId, c2DemandeAt: reserveAt, c2EnvoyeAt: null },
        data: { c2DemandeAt: null },
      });
    } catch {
      console.error("[appel] réservation du message client non levée");
    }
  };
  try {
    const l = await lireLigne(demandeId);
    if (!l || l.repriseAt !== null || !l.appelJusquAt) {
      await lever();
      return "ignore";
    }
    const resultat = await enfilerMessageClient(l);
    if (resultat === "mis-en-file") {
      await prisma.teamMemberDemande.updateMany({
        where: { id: l.id, c2EnvoyeAt: null },
        data: { c2EnvoyeAt: new Date() },
      });
    } else if (resultat === "indisponible") {
      await lever();
    }
    return resultat;
  } catch {
    await lever();
    return "indisponible";
  }
}

/**
 * La mise en file du message au client, SANS toucher à la réservation (`c2DemandeAt`) : lit l'adresse, met en file sous
 * le `jobId` stable. Appelée par l'émetteur (qui tient la réservation) et par le rattrapage (qui la trouve déjà posée).
 * Lève si la file lève : c'est à l'appelant d'en décider.
 */
export async function enfilerMessageClient(
  l: Pick<Ligne, "id" | "submissionId" | "apporteurId" | "appelJusquAt">,
): Promise<ResultatEmission> {
  const s = await prisma.submission.findUnique({
    where: { id: l.submissionId },
    select: { contactEmail: true },
  });
  const adresse = s ? decryptPii(s.contactEmail) : null;
  if (!adresse) return "indisponible";
  let prenom = "";
  if (l.apporteurId) {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: l.apporteurId },
      select: { prenom: true },
    });
    prenom = (a ? decryptPii(a.prenom) : "") ?? "";
  }
  const r = await enqueueEmail(
    "demande-appel-client-essai",
    adresse,
    "fr",
    charge(l.id, l.appelJusquAt, prenom ? { collaborateur: prenom } : {}),
    {
      jobId: jobIdClientEssai(l.id),
      entityType: "TeamMemberDemande",
      entityId: l.id,
    },
  );
  return aussiResultat(resultatDeLEnfilage(r));
}

/** `jobId` du message au client (sans deux-points, comme la file l'exige). */
export const jobIdClientEssai = (demandeId: string): string =>
  jobIdSansDeuxPoints(`demande-appel-client-essai-${demandeId}`)!;

// ── A7 — l'entreprise est réservée ───────────────────────────────────────────────────────────────────────────────

/** Règle partagée (`emissionAppelPermise`) : réception en service OU offre posée. Illisible = refusé. Ne lève jamais. */
async function emissionPermise(demandeId: string): Promise<boolean> {
  try {
    return await emissionAppelPermise(prisma as never, demandeId);
  } catch {
    return false;
  }
}

/** `finReservationAt` : fin de la réservation, décidée par l'appelant (geste « j'ai parlé au client »). */
export async function emettreReservee(
  demandeId: string,
  finReservationAt: Date,
  appelFaitAt?: Date,
): Promise<ResultatEmission> {
  const l = await lireLigne(demandeId);
  if (!l?.apporteurId) return "ignore";
  const qui = await lireApporteur(l.apporteurId);
  if (!qui) return "indisponible";
  const r = await envoyer({
    gabarit: "demande-appel-reservee",
    destinataire: qui.adresse,
    payload: charge(l.id, finReservationAt, {
      ...qui.salut,
      entreprise: await nomEntreprise(l.submissionId),
      dateFin: libelleJour(finReservationAt),
      ...(appelFaitAt
        ? { appelLe: `${libelleJour(appelFaitAt)} à ${libelleHeure(appelFaitAt)}` }
        : {}),
    }),
    entityType: "ApporteurReseau",
    entityId: l.apporteurId,
    jobId: `demande-appel-reservee-${l.id}`,
  });
  return aussiResultat(r);
}

// ── A9 — Axion-IA.com attribue l'entreprise ──────────────────────────────────────────────────────────────────────

/** `apporteurId` : le bénéficiaire de l'attribution (la ligne peut encore porter l'ancien). */
export async function emettreAttribuee(
  demandeId: string,
  apporteurId: string,
): Promise<ResultatEmission> {
  if (!UUID.test(apporteurId)) return "ignore";
  // Même règle que les autres envois du régime appel : réception en service OU offre déjà posée, sinon rien ne part.
  if (!UUID.test(demandeId) || !(await emissionPermise(demandeId))) return "ignore";
  const l = await lireLigne(demandeId);
  if (!l) return "ignore";
  const qui = await lireApporteur(apporteurId);
  if (!qui) return "indisponible";
  const r = await envoyer({
    gabarit: "demande-appel-attribuee",
    destinataire: qui.adresse,
    payload: charge(l.id, l.appelJusquAt ?? l.gardeJusquAt, {
      ...qui.salut,
      entreprise: await nomEntreprise(l.submissionId),
    }),
    entityType: "ApporteurReseau",
    entityId: apporteurId,
    jobId: `demande-appel-attribuee-${l.id}-${apporteurId}`,
  });
  return aussiResultat(r);
}

// ── A6 — le délai est fini ───────────────────────────────────────────────────────────────────────────────────────

/** `jobId` du délai fini : un e-mail par demande. */
export const jobIdDelaiFini = (demandeId: string): string =>
  `demande-appel-delai-fini-${demandeId}`;

/** Seulement une ligne reprise par Axion-IA.com (`repriseAt` posé) ET dont l'option est échue (`appelEtat = 'echue'`). */
export async function emettreDelaiFini(demandeId: string): Promise<ResultatEmission> {
  const l = await lireLigne(demandeId);
  if (!l?.apporteurId || l.repriseAt === null || l.appelEtat !== "echue") return "ignore";
  const qui = await lireApporteur(l.apporteurId);
  if (!qui) return "indisponible";
  const r = await envoyer({
    gabarit: "demande-appel-delai-fini",
    destinataire: qui.adresse,
    payload: charge(l.id, l.appelJusquAt, {
      ...qui.salut,
      entreprise: await nomEntreprise(l.submissionId),
    }),
    entityType: "ApporteurReseau",
    entityId: l.apporteurId,
    jobId: jobIdDelaiFini(l.id),
  });
  return aussiResultat(r);
}

// ── A8 — le client a répondu (appelée par le relevé des réponses), derrière `equipe.e_mail_reponse_client` ────────

/** L'interrupteur propre à A8 : éteint par défaut (clé absente, erreur de lecture ou build = éteint). */
export async function emailReponseClientAllume(): Promise<boolean> {
  try {
    return await interrupteurEquipeActif(CLES_EQUIPE.emailReponseClient);
  } catch {
    return false;
  }
}

/**
 * Une réponse du client = un e-mail (`jobId` par IDENTIFIANT DE RÉPONSE). L'appelant ne l'invoque jamais pour une
 * réponse automatique ni pour un message du dossier « Spam ». Interrupteur éteint : « ignore », la demande n'est pas lue.
 * Rien ne part non plus si la demande n'est pas du régime appel, si
 * elle n'a plus d'apporteur chargé, si l'entreprise lui a été retirée (`affectation = 'perdue'`), si Axion-IA.com a repris
 * la demande (`repriseAt`) ou si l'apporteur ne l'a pas encore prise (`appelPrisAt` vide) : il n'y aurait rien à lire pour lui.
 */
export async function emettreReponseClient(
  submissionId: string,
  replyId: string,
): Promise<ResultatEmission> {
  if (!(CUID.test(replyId) || UUID.test(replyId)) || !UUID.test(submissionId)) return "ignore";
  if (!(await emailReponseClientAllume())) return "ignore";
  const l = await prisma.teamMemberDemande.findUnique({
    where: { submissionId },
    select: SELECTION,
  });
  if (!l || l.regime !== REGIME_APPEL || !l.apporteurId || l.affectation === "perdue") {
    return "ignore";
  }
  if (l.repriseAt !== null || l.appelPrisAt === null) return "ignore";
  const qui = await lireApporteur(l.apporteurId);
  if (!qui) return "indisponible";
  const r = await envoyer({
    gabarit: "demande-appel-reponse",
    destinataire: qui.adresse,
    payload: charge(l.id, l.appelJusquAt ?? l.gardeJusquAt, {
      ...qui.salut,
      entreprise: await nomEntreprise(l.submissionId),
    }),
    entityType: "ApporteurReseau",
    entityId: l.apporteurId,
    jobId: `demande-appel-reponse-${replyId}`,
  });
  return aussiResultat(r);
}

// ── A2, A10a, A10b — e-mails de suivi, derrière `equipe.e_mails_demande_appel` ───────────────────────────────────

/**
 * L'interrupteur des trois e-mails de suivi : relu à CHAQUE envoi, éteint par défaut (clé absente, erreur ou build =
 * éteint). Éteint : rien n'est mis en file, rien n'est écrit.
 */
export async function emailsSuiviAllumes(): Promise<boolean> {
  try {
    return await interrupteurEquipeActif(CLES_EQUIPE.emailsDemandeAppel);
  } catch {
    return false;
  }
}

/** `jobId` du rappel de fin d'offre : un e-mail par demande. */
export const jobIdRappelOffre = (demandeId: string): string =>
  `demande-appel-rappel-offre-${demandeId}`;

/**
 * A2. Rappel avant la fin de l'offre, seulement si l'apporteur chargé de la demande l'a demandé (`rappelGardeActif`),
 * que l'offre est encore ouverte (ni prise, ni reprise, ni essai) et que l'heure du rappel est venue. Un seul e-mail
 * par demande : le passage revient toutes les 5 minutes, donc la clé est cherchée au journal ET dans la corbeille de
 * validation (que le `jobId` de la file ne protège pas) avant tout envoi : `deja`. Journal muet : l'erreur remonte ;
 * corbeille muette : `indisponible`. Dans les deux cas rien ne part. Les contrôles au départ relisent l'état.
 */
export async function emettreRappelOffre(
  demandeId: string,
  maintenant: Date = new Date(),
): Promise<ResultatEmission> {
  if (!(await emailsSuiviAllumes())) return "ignore";
  const l = await lireLigne(demandeId);
  if (!l?.apporteurId || !l.gardeJusquAt || l.gardeJusquAt.getTime() <= maintenant.getTime()) {
    return "ignore";
  }
  if (l.appelEtat !== null || l.appelPrisAt !== null || l.repriseAt !== null) return "ignore";
  if (heureRappelAvant(l.gardeJusquAt).getTime() > maintenant.getTime()) return "ignore";
  if (!(await rappelGardeActif(l.apporteurId))) return "ignore";
  const jobId = jobIdRappelOffre(l.id);
  // Importé à l'appel : ce module tire la facturation, que les gestes de l'apporteur ne chargent pas.
  const { dejaEnvoye } = await import("@/features/apporteurs-reseau/commissions");
  if (await dejaEnvoye(jobId)) return "deja";
  const gare = await jobIdDejaGare(jobId);
  if (gare !== false) return gare ? "deja" : "indisponible";
  const qui = await lireApporteur(l.apporteurId);
  if (!qui) return "indisponible";
  const r = await envoyer({
    gabarit: "demande-appel-rappel-offre",
    destinataire: qui.adresse,
    payload: charge(l.id, l.gardeJusquAt, {
      ...qui.salut,
      entreprise: await nomEntreprise(l.submissionId),
      limite: libelleLimiteAppel(l.gardeJusquAt),
    }),
    entityType: "ApporteurReseau",
    entityId: l.apporteurId,
    jobId,
  });
  return aussiResultat(r);
}

const DECISION_MAX = 300;
const MOTIF_MAX = 500;

export const jobIdQuestionDeclaration = (appelId: string): string =>
  `demande-appel-question-${appelId}`;
export const jobIdDecisionDeclaration = (appelId: string): string =>
  `demande-appel-decision-${appelId}`;

/**
 * La ligne du journal d'appel notée par un APPORTEUR et sa demande (régime `appel_v4`), ou `null`. Un appel saisi par
 * l'équipe (`auteur: "societe"`) porte aussi l'apporteur de la demande, qui n'a rien noté : il ne reçoit rien. Une ligne
 * sans apporteur non plus : celui de la demande peut être une autre personne. Jamais de charge reçue de l'appelant.
 */
async function lireDeclaration(appelId: string) {
  if (!UUID.test(appelId)) return null;
  const a = await prisma.teamMemberDemandeAppel.findUnique({
    where: { id: appelId },
    select: {
      id: true,
      demandeId: true,
      apporteurId: true,
      auteur: true,
      declareAt: true,
      controle: true,
      controleAt: true,
    },
  });
  if (!a || a.auteur !== "apporteur" || !a.apporteurId) return null;
  const l = await lireLigne(a.demandeId);
  return l ? { appel: a, ligne: l, apporteurId: a.apporteurId } : null;
}

/**
 * A10a, appelée par la console (`question-appel.ts`, qui réserve la place en base avant l'envoi). Une question sur une
 * déclaration d'appel pas encore tranchée (un examen ouvert n'est pas une décision). `question` est un texte écrit pour
 * l'apporteur (jamais un motif interne). Un seul e-mail par ligne du journal (`jobId` stable).
 */
export async function emettreQuestionDeclaration(
  appelId: string,
  question: string,
): Promise<ResultatEmission> {
  if (!(await emailsSuiviAllumes())) return "ignore";
  const texte = typeof question === "string" ? question.trim() : "";
  if (!texte || texte.length > QUESTION_MAX) return "ignore";
  const d = await lireDeclaration(appelId);
  if (!d || declarationTranchee(d.appel)) return "ignore";
  const qui = await lireApporteur(d.apporteurId);
  if (!qui) return "indisponible";
  const r = await envoyer({
    gabarit: "demande-appel-question-declaration",
    destinataire: qui.adresse,
    payload: charge(d.ligne.id, null, {
      ...qui.salut,
      appelId: d.appel.id,
      dateDeclaration: libelleJour(d.appel.declareAt),
      question: texte,
    }),
    entityType: "ApporteurReseau",
    entityId: d.apporteurId,
    jobId: jobIdQuestionDeclaration(d.appel.id),
  });
  return aussiResultat(r);
}

/**
 * A10b. La décision de la console sur une déclaration d'appel : `decision` et `motif` sont des textes écrits pour
 * l'apporteur. Un seul e-mail par ligne du journal (`jobId` stable). Un envoi impossible est tracé et rejoué par l'appelant
 * (`decision-maintenue.ts`).
 */
export async function emettreDecisionDeclaration(
  appelId: string,
  decision: string,
  motif: string,
): Promise<ResultatEmission> {
  if (!(await emailsSuiviAllumes())) return "ignore";
  const dec = typeof decision === "string" ? decision.trim() : "";
  const mot = typeof motif === "string" ? motif.trim() : "";
  if (!dec || dec.length > DECISION_MAX || !mot || mot.length > MOTIF_MAX) return "ignore";
  const d = await lireDeclaration(appelId);
  if (!d) return "ignore";
  const qui = await lireApporteur(d.apporteurId);
  if (!qui) return "indisponible";
  const r = await envoyer({
    gabarit: "demande-appel-decision-declaration",
    destinataire: qui.adresse,
    payload: charge(d.ligne.id, null, {
      ...qui.salut,
      appelId: d.appel.id,
      decision: dec,
      motif: mot,
    }),
    entityType: "ApporteurReseau",
    entityId: d.apporteurId,
    jobId: jobIdDecisionDeclaration(d.appel.id),
  });
  // Retiré du réseau : un refus voulu, pas une panne (rien à tracer ni à rejouer).
  return r === "fiche-retiree" ? "retenu" : aussiResultat(r);
}

export type { Ligne as LigneAppel };
