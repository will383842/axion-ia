// RÉPONSES REÇUES DES CONTACTS (formulaire du site) — le relevé (lot L5b, 2026-12).
//
// Demande de Will du 11/12/2026 : quand une personne qui nous a écrit par le site répond à notre
// e-mail (l'accusé de réception ou une réponse partie de la console), sa réponse arrive dans la
// boîte Zoho contact@axion-ia.com — et personne ne la voit dans la console. Ce relevé la range sur
// la fiche de SA demande : la fiche montre le fil entier (`features/echanges/fil-conversation.ts`).
//
// ── Un relevé SÉPARÉ, comme celui des candidats ───────────────────────────
// Son propre curseur (`CLE_CURSEUR`), son propre interrupteur (`CONTACTS_REPONSES_RECUES_ENABLED`),
// son propre job (`contacts-reponses-entrantes`, file `apporteur-crons`, minutes 11/26/41/56).
// Le relevé des apporteurs (`reponses-entrantes-apporteur.ts`) et celui des candidats ne sont PAS
// retenus par une erreur d'ici : un curseur par relevé. Une seule exception, voulue (critique C18) :
// le relevé des apporteurs LAISSE PASSER un message dont l'en-tête désigne une réponse d'une demande
// qui n'est pas celle d'un apporteur (voir `reponse-laissee-aux-contacts.ts`).
//
// ── Ce que fait un passage ────────────────────────────────────────────────
//   1. lit la boîte de réception (et le dossier « Spam », pour les seuls expéditeurs reconnus)
//      depuis le curseur moins 2 h ; premier passage : 30 jours ;
//   2. écarte : les messages de NOTRE domaine (dont la sonde de livraison), les adresses mises à
//      l'écart (demande d'effacement) ;
//   3. rattache chaque message à une demande (`rattacherReponseContact`, fonction pure) :
//        a. par EN-TÊTE : `In-Reply-To` / `References` = `<reponse-<id>@axion-ia.com>` (le
//           `Message-ID` que pose le lot L4f) — même si la personne écrit d'une autre adresse ;
//        b. par ADRESSE EXACTE : la demande la plus récente de cette adresse, non supprimée, non
//           apporteur, ANTÉRIEURE au message ;
//        c. sinon rien : le message reste dans Zoho, le compte rendu le compte. Jamais de
//           rapprochement par le nom ou l'objet ;
//   4. pour chaque message retenu et NOUVEAU : lit son contenu (un appel), en tire le texte, le
//      chiffre (`encryptPii`) et l'enregistre en entier ; une réponse humaine remet la demande
//      « à traiter » ;
//   5. avance le curseur, seulement si tout s'est bien passé.
//
// ── Ce que le relevé NE fait PAS ──────────────────────────────────────────
//   · la notification Telegram (lot L5c) n'est pas faite dans la boucle d'écriture : un second temps,
//     après le passage, alerte chaque réponse HUMAINE enregistrée (`notifie_le` NULL, origine
//     « contact », reçue il y a moins de 24 h, hors dossier « Spam ») puis pose `notifie_le`. Une
//     alerte manquée (passage interrompu) est donc rattrapée au passage suivant, une seule fois ;
//     une réponse automatique, un message de plus de 24 h ou un message déjà rangé par le relevé
//     des apporteurs (autre `origine`) n'alerte jamais. Texte SANS donnée personnelle ;
//   · aucune suppression, aucun effacement automatique : « Supprimer définitivement » (cascade)
//     reste le seul geste, humain ;
//   · aucun texte, nom, adresse ni objet dans les journaux : des nombres et des noms d'erreurs ;
//   · il n'agit jamais sur les relances ni sur les rappels des apporteurs.
//
// ── Réponse automatique, adresse mise à l'écart ───────────────────────────
// Une réponse automatique (« je suis absent ») est écrite `auto`, sans effet ni alerte : Will la lit
// dans le fil, grisée. Une adresse MISE À L'ÉCART (`email_oppositions.effacement_demande_le`) : le
// relevé ne garde RIEN de ses messages, ni de ceux qui désignent une demande de cette adresse.
//
// ── Décision RGPD (Will, 2026-12) ─────────────────────────────────────────
// Texte ENTIER gardé, chiffré par `encryptPii`, ≤ 20 000 caractères avant chiffrement, jamais le
// HTML, pièces jointes non copiées (le fil renvoie vers Zoho), revue à 3 ans, aucune suppression
// automatique. Sans clé de chiffrement dans l'environnement du worker, `encryptPii` rendrait le
// texte EN CLAIR : le relevé refuse alors de garder le corps (il garde l'extrait, comme avant).
//
// ── Une personne qui est aussi apporteur (critiques C18, C28, C48) ────────
//   · une demande apporteur n'est jamais une cible : une nouvelle demande apporteur n'aspire pas
//     les réponses « contact » (la dernière demande NON apporteur est retenue) ;
//   · un message d'une personne invitée comme apporteur (invitation partie avant lui), sans en-tête
//     vers nous, reste au relevé des apporteurs ;
//   · les lecteurs des apporteurs qui comptent TOUTE réponse par empreinte (archivage « sans
//     nouvelles », rappels) verront aussi ces réponses « contact » : DÉCISION, testée — une
//     réponse d'une personne est un signe de vie, qu'elle réponde à un contact ou à une invitation.
//
// ── Ce qui l'arrête, sans jamais lever ────────────────────────────────────
//   · INTERRUPTEUR `CONTACTS_REPONSES_RECUES_ENABLED` différent de "true" : rien, sans un appel
//     réseau ni lecture de base, curseur intact (ÉTEINT PAR DÉFAUT) ;
//   · variables Zoho absentes : rien, dit UNE fois par processus ;
//   · build (`stub.invalid`) : rien ;
//   · table ou colonne absente (P2021 / P2022 : le worker atterrit ~50 min AVANT l'app, `AGENTS.md`,
//     « DEUX conteneurs ») : rien, curseur intact, repris au passage suivant ;
//   · Zoho injoignable : rien, curseur intact.
//
// ⚠️ Tourne dans le WORKER (tsx, hors Next) : ni `server-only`, ni `@/env`.

import { prisma } from "@/lib/prisma";
import { encryptPii, isEncryptedPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { resolveSubmissionLabel } from "@/features/admin-submissions/type-labels";
import { ETAT_COMMERCIAL } from "@/features/dossier-client/etat-commercial";
import { estApporteur } from "@/lib/commercial-application/est-apporteur";
import {
  ADRESSE_SONDE_LIVRAISON,
  LONGUEUR_CORPS_MAX,
  LONGUEUR_EXTRAIT_MAX,
  adresseExpediteur,
  estAdresseDeNotreDomaine,
  estReponseAutomatique,
  estTableOuColonneAbsente,
  extraitCourt,
  idReponseDepuisEntetes,
  objetEnregistre,
  objetEstUneReponse,
  separerCitation,
  texteDepuisHtml,
  tronquerCorps,
  type Entetes,
} from "@/lib/commercial-application/reponse-entrante";
import {
  ErreurZohoMail,
  creerClientZohoMail,
  lireConfigZohoMail,
  type ClientZohoMailContact,
  type MessageZoho,
} from "@/server/zoho-mail/client";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { tracerIssueEmission } from "@/server/equipe/demandes/trace-emission";
import { INTERRUPTEUR_CONTACTS } from "@/features/commercial-application/reponse-laissee-aux-contacts";
// Constante seulement (lecture) : le gabarit de l'invitation apporteur, pour savoir si le relevé des
// apporteurs rattachera ce message. Rien n'y est modifié.
import { GABARIT_INVITATION } from "@/features/commercial-application/relance-invitation-etat";

/** Interrupteur d'environnement : ÉTEINT si absent, seule la valeur exacte "true" l'allume. */
export const INTERRUPTEUR = INTERRUPTEUR_CONTACTS;
export function releveAllume(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env[INTERRUPTEUR] === "true";
}

/** Clé du curseur dans la table `settings` — distincte de celles des apporteurs et des candidats. */
export const CLE_CURSEUR = "contacts.reponses-entrantes.curseur";
/** Recouvrement de sécurité entre deux passages (l'idempotence par identifiant Zoho le rend gratuit). */
export const CHEVAUCHEMENT_MS = 2 * 60 * 60 * 1000;
/** Premier passage (aucun curseur) : jusqu'où remonter. */
export const RATTRAPAGE_INITIAL_MS = 30 * 24 * 60 * 60 * 1000;
/** Lectures d'en-têtes par passage pour les « Re : » d'expéditeurs INCONNUS (quota Zoho inconnu, critique C34). */
export const LECTURES_ENTETES_INCONNUS_MAX = 50;
/** Lectures de contenu par passage : le reste est repris au passage suivant (curseur retenu). */
export const LECTURES_CONTENU_MAX = 100;
/** Clé du compteur d'échecs par message (table `settings`). */
export const CLE_ECHECS = "contacts.reponses-entrantes.echecs";
/**
 * Échecs d'un MÊME message avant de ne plus retenir le curseur pour lui (L5b2) : un message qui
 * échoue toujours (en-têtes ou contenu illisibles, écriture refusée) ne bloque pas les suivants
 * indéfiniment. Il reste dans Zoho et il est dit dans le compte rendu (`abandonnes`).
 */
export const ECHECS_MAX_PAR_MESSAGE = 5;
/** Un message n'est abandonné que s'il échoue depuis au moins cette durée (une panne passagère de Zoho ne suffit pas). */
export const ECHECS_DUREE_MIN_MS = 24 * 60 * 60 * 1000;
/** Une alerte Telegram n'est faite que pour une réponse reçue il y a moins de 24 h. */
export const ALERTE_FENETRE_MS = 24 * 60 * 60 * 1000;
/** Alertes envoyées par passage au plus (ceinture contre un rattrapage massif). */
export const ALERTES_MAX_PAR_PASSAGE = 15;

// ── Rattachement : fonction PURE ─────────────────────────────────────────────

/** Une demande (ligne `Submission`) vue par le rattachement. */
export interface DemandeCandidate {
  readonly id: string;
  readonly contactEmailHash: string | null;
  readonly submittedAt: Date;
  readonly estApporteur: boolean;
}

export type RaisonSansRattachement =
  "aucune-demande" | "demande-posterieure" | "apporteur" | "ecartee";

export type Rattachement =
  | { readonly mode: "entete"; readonly submissionId: string; readonly reponseAId: string }
  | { readonly mode: "adresse"; readonly submissionId: string }
  | { readonly mode: "aucun"; readonly raison: RaisonSansRattachement };

/**
 * À quelle demande ce message répond-il ? Par ordre de fiabilité :
 *   1. l'EN-TÊTE : `reponsesParId` donne, pour chaque identifiant `<reponse-<id>@…>` lu, la demande
 *      de cette réponse. La première réponse connue gagne. Une demande apporteur n'est pas retenue
 *      (elle relève du relevé des apporteurs) ;
 *   2. l'ADRESSE EXACTE : la demande de cette empreinte la plus RÉCENTE, non apporteur, arrivée
 *      AVANT le message (règle A4 : après la demande, pas après la première réponse — beaucoup de
 *      personnes répondent à l'accusé de réception automatique) ;
 *   3. sinon rien.
 * Jamais de rapprochement par le nom ou l'objet.
 */
export function rattacherReponseContact(entree: {
  readonly recuLe: Date;
  readonly empreinteExpediteur: string | null;
  /** Identifiants `SubmissionReply` désignés par les en-têtes, dans l'ordre. */
  readonly idsReponses: readonly string[];
  /** `SubmissionReply.id` → demande de cette réponse (seulement les identifiants que la base connaît). */
  readonly reponsesParId: ReadonlyMap<string, { readonly submissionId: string }>;
  /** Les demandes non supprimées lues par ce passage (par en-tête OU par empreinte). */
  readonly demandes: readonly DemandeCandidate[];
}): Rattachement {
  const parId = new Map(entree.demandes.map((d) => [d.id, d]));
  let vuApporteur = false;
  for (const idReponse of entree.idsReponses) {
    const reponse = entree.reponsesParId.get(idReponse);
    if (!reponse) continue;
    const demande = parId.get(reponse.submissionId);
    if (!demande) continue; // demande supprimée ou illisible : la réponse n'a plus de fiche
    if (demande.estApporteur) {
      vuApporteur = true;
      continue;
    }
    return { mode: "entete", submissionId: demande.id, reponseAId: idReponse };
  }
  if (vuApporteur) return { mode: "aucun", raison: "apporteur" };

  const empreinte = entree.empreinteExpediteur;
  if (!empreinte) return { mode: "aucun", raison: "aucune-demande" };
  const deLAdresse = entree.demandes.filter(
    (d) => d.contactEmailHash === empreinte && !d.estApporteur,
  );
  if (deLAdresse.length === 0) return { mode: "aucun", raison: "aucune-demande" };
  const avant = deLAdresse
    .filter((d) => d.submittedAt.getTime() < entree.recuLe.getTime())
    .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
  const derniere = avant[0];
  if (!derniere) return { mode: "aucun", raison: "demande-posterieure" };
  return { mode: "adresse", submissionId: derniere.id };
}

// ── Le relevé ────────────────────────────────────────────────────────────────

export interface CompteRenduContacts {
  readonly suspendu?:
    | "eteint"
    | "config-absente"
    | "build"
    | "table-absente"
    | "colonnes-absentes"
    | "zoho-injoignable";
  /** Messages lus dans la fenêtre (boîte de réception + spam). */
  readonly lus: number;
  /** Messages rattachés à une demande. */
  readonly reconnus: number;
  readonly enregistrees: { humaines: number; automatiques: number };
  /** Déjà enregistrés (recouvrement, ou un autre relevé les a pris). */
  readonly dejaConnues: number;
  /** Messages laissés dans Zoho, par raison. */
  readonly ecartes: Readonly<Record<string, number>>;
  /** Enregistrés avec l'extrait seul (route « contenu » refusée, ou pas de clé de chiffrement). */
  readonly sansCorps: number;
  /** Lectures de contenu non faites faute de plafond : reprises au passage suivant. */
  readonly reportes: number;
  readonly erreurs: number;
  readonly tronque?: true;
  /** Messages qui ont échoué ECHECS_MAX_PAR_MESSAGE fois : plus retenus (L5b2). Absent si zéro. */
  readonly abandonnes?: number;
  /** Alertes Telegram envoyées par ce passage (L5c). Absent si zéro. */
  readonly alertes?: number;
}

let configAbsenteDite = false;
/** Pour les tests : le journal « variables absentes » redevient disponible. */
export function reinitialiserJournalConfig(): void {
  configAbsenteDite = false;
}

function vide(suspendu?: CompteRenduContacts["suspendu"]): CompteRenduContacts {
  return {
    ...(suspendu ? { suspendu } : {}),
    lus: 0,
    reconnus: 0,
    enregistrees: { humaines: 0, automatiques: 0 },
    dejaConnues: 0,
    ecartes: {},
    sansCorps: 0,
    reportes: 0,
    erreurs: 0,
  };
}

async function lireCurseur(): Promise<Date | null> {
  try {
    const ligne = await prisma.setting.findUnique({
      where: { key: CLE_CURSEUR },
      select: { value: true },
    });
    const brut = (ligne?.value as { depuis?: unknown } | null)?.depuis;
    const t = typeof brut === "string" ? Date.parse(brut) : NaN;
    return Number.isFinite(t) ? new Date(t) : null;
  } catch {
    return null; // curseur illisible : on repart de la fenêtre de rattrapage
  }
}

async function ecrireCurseur(depuis: Date): Promise<void> {
  const value = { depuis: depuis.toISOString() };
  await prisma.setting.upsert({
    where: { key: CLE_CURSEUR },
    create: {
      key: CLE_CURSEUR,
      value,
      description:
        "Relevé des réponses des contacts du site dans Zoho Mail : début du prochain passage.",
    },
    update: { value },
  });
}

/** Un message gardé pour examen : l'expéditeur, son empreinte, d'où il vient. */
interface Candidat {
  readonly message: MessageZoho;
  readonly adresse: string;
  readonly empreinte: string;
  readonly indesirable: boolean;
}

interface LigneDemande {
  id: string;
  contactEmailHash: string | null;
  details: unknown;
  submittedAt: Date;
}

const SELECTION_DEMANDE = {
  id: true,
  contactEmailHash: true,
  details: true,
  submittedAt: true,
} as const;

function enDemande(l: LigneDemande): DemandeCandidate {
  return {
    id: l.id,
    contactEmailHash: l.contactEmailHash,
    submittedAt: l.submittedAt,
    estApporteur: estApporteur(l.details),
  };
}

function compter(table: Record<string, number>, raison: string): void {
  table[raison] = (table[raison] ?? 0) + 1;
}

/** L'erreur du contenu dit-elle « route ou portée refusée » (jamais une panne passagère) ? */
function contenuRefuse(e: unknown): boolean {
  return e instanceof ErreurZohoMail && (e.statut === 401 || e.statut === 403 || e.statut === 404);
}

/** Les échecs connus par message (identifiant Zoho → nombre et première date). */
type TableEchecs = Map<string, { n: number; a: string }>;

/** L'état d'un passage qui survit au passage : compteurs d'échecs par message (L5b2). */
interface ContextePassage {
  echecs: TableEchecs;
  /** Vrai si `echecs` a changé : à enregistrer en fin de passage. */
  modifie: boolean;
  abandonnes: number;
}

async function lireEchecs(maintenant: Date): Promise<{ table: TableEchecs; modifie: boolean }> {
  const table: TableEchecs = new Map();
  let modifie = false;
  try {
    const ligne = await prisma.setting.findUnique({
      where: { key: CLE_ECHECS },
      select: { value: true },
    });
    const brut = (ligne?.value as { messages?: unknown } | null)?.messages;
    if (brut && typeof brut === "object") {
      for (const [id, v] of Object.entries(brut as Record<string, unknown>)) {
        const e = v as { n?: unknown; a?: unknown } | null;
        const n = typeof e?.n === "number" ? e.n : 0;
        const a = typeof e?.a === "string" ? e.a : "";
        const t = Date.parse(a);
        // Un message plus vieux que la fenêtre de rattrapage ne sera plus relu : on l'oublie.
        if (n > 0 && Number.isFinite(t) && maintenant.getTime() - t < RATTRAPAGE_INITIAL_MS) {
          table.set(id, { n, a });
        } else {
          modifie = true;
        }
      }
    }
  } catch {
    // Compteurs illisibles : on repart de zéro (le curseur reste prudent, jamais plus laxiste).
  }
  return { table, modifie };
}

async function ecrireEchecs(table: TableEchecs): Promise<void> {
  const value = { messages: Object.fromEntries(table) };
  try {
    await prisma.setting.upsert({
      where: { key: CLE_ECHECS },
      create: {
        key: CLE_ECHECS,
        value,
        description:
          "Relevé des réponses des contacts : échecs par message (un message qui échoue toujours ne retient pas le curseur).",
      },
      update: { value },
    });
  } catch (e) {
    console.warn(`[reponses-contacts] compteurs d'échecs non enregistrés (${nomErreurNeutre(e)}).`);
  }
}

/**
 * Note un échec sur CE message. Renvoie vrai quand il a atteint le plafond : l'appelant ne compte
 * alors PAS d'erreur (le curseur n'est plus retenu par lui). Sinon l'erreur retient le curseur.
 */
function echecAbandonne(ctx: ContextePassage, messageId: string, maintenant: Date): boolean {
  const avant = ctx.echecs.get(messageId);
  const n = (avant?.n ?? 0) + 1;
  ctx.echecs.set(messageId, { n, a: avant?.a ?? maintenant.toISOString() });
  ctx.modifie = true;
  if (n < ECHECS_MAX_PAR_MESSAGE) return false;
  const premier = Date.parse(avant?.a ?? "");
  // Moins de 24 h depuis le premier échec : probablement une panne passagère, on continue de retenir.
  if (Number.isFinite(premier) && maintenant.getTime() - premier < ECHECS_DUREE_MIN_MS)
    return false;
  ctx.abandonnes += 1;
  console.warn(
    `[reponses-contacts] un message échoue depuis ${n} passages : il ne retient plus le curseur (laissé dans Zoho).`,
  );
  return true;
}

/** Ce message est passé (enregistré ou déjà connu) : son compteur d'échecs est effacé. */
function echecEfface(ctx: ContextePassage, messageId: string): void {
  if (!ctx.echecs.has(messageId)) return;
  ctx.echecs = new Map([...ctx.echecs].filter(([id]) => id !== messageId));
  ctx.modifie = true;
}

export async function passerReponsesContacts(
  opts: {
    maintenant?: Date;
    client?: ClientZohoMailContact;
    env?: Readonly<Record<string, string | undefined>>;
  } = {},
): Promise<CompteRenduContacts> {
  const maintenant = opts.maintenant ?? new Date();
  const ctx: ContextePassage = { echecs: new Map(), modifie: false, abandonnes: 0 };
  const compte = await releverContacts({ ...opts, maintenant }, ctx);
  // Un passage suspendu (éteint, build, config, table ou colonnes absentes, Zoho injoignable) ne
  // touche ni à la base ni à Telegram : rien à enregistrer, rien à alerter.
  if (compte.suspendu) return compte;
  if (ctx.modifie) await ecrireEchecs(ctx.echecs);
  const alertes = await alerterReponsesRecues(maintenant);
  return alertes > 0 ? { ...compte, alertes } : compte;
}

async function releverContacts(
  opts: {
    maintenant: Date;
    client?: ClientZohoMailContact;
    env?: Readonly<Record<string, string | undefined>>;
  },
  ctx: ContextePassage,
): Promise<CompteRenduContacts> {
  // 🔑 Éteint : AUCUN appel, ni réseau ni base.
  if (!releveAllume(opts.env)) return vide("eteint");
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return vide("build");

  let client = opts.client;
  if (!client) {
    const config = lireConfigZohoMail();
    if (!config) {
      if (!configAbsenteDite) {
        configAbsenteDite = true;
        console.warn(
          "[reponses-contacts] ZOHO_MAIL_CLIENT_ID / ZOHO_MAIL_CLIENT_SECRET / " +
            "ZOHO_MAIL_REFRESH_TOKEN absents de l'environnement du worker : les réponses " +
            "des contacts ne sont pas relevées.",
        );
      }
      return vide("config-absente");
    }
    client = creerClientZohoMail(config);
  }

  const debut = opts.maintenant;
  {
    const lus = await lireEchecs(debut);
    ctx.echecs = lus.table;
    ctx.modifie = lus.modifie;
  }
  const curseur = await lireCurseur();
  const depuis = new Date(
    curseur ? curseur.getTime() - CHEVAUCHEMENT_MS : debut.getTime() - RATTRAPAGE_INITIAL_MS,
  );

  // ── 1. Les messages ────────────────────────────────────────────────────────
  let reception: Awaited<ReturnType<ClientZohoMailContact["listerMessagesRecus"]>>;
  try {
    reception = await client.listerMessagesRecus(depuis, { plusAnciensDabord: true });
  } catch (e) {
    console.warn(
      `[reponses-contacts] boîte Zoho illisible (${nomErreurNeutre(e)}) — passage abandonné, repris au suivant.`,
    );
    return vide("zoho-injoignable");
  }
  // Le dossier « Spam » : une panne ici ne retient pas le curseur (le passage serait bloqué pour
  // toujours par un dossier illisible) ; elle est dite, et comptée.
  let indesirables: readonly MessageZoho[] = [];
  let erreurs = 0;
  try {
    indesirables = (await client.listerMessagesIndesirables(depuis)).messages;
  } catch (e) {
    console.warn(
      `[reponses-contacts] dossier Spam illisible (${nomErreurNeutre(e)}) — ignoré pour ce passage.`,
    );
  }

  // L5b3 : la boîte est lue du plus ANCIEN au plus récent. Une fenêtre TRONQUÉE (trop dense) a donc
  // lu les plus anciens messages : le curseur avance jusqu'au plus récent message réellement lu (au
  // plus tard à `a`, le `curseurMax` du passage : si le plafond des en-têtes s'applique, `a` peut être
  // PLUS ANCIEN que le curseur courant, donc le curseur peut reculer ; il reprend alors de là). Le
  // passage suivant relit avec 2 h de recouvrement, messages déjà vus ignorés : aucun doublon.
  // LIMITE : si plus de MESSAGES_MAX_ENVOYES (2 000) messages tombent dans ces 2 h de recouvrement
  // (`dernierLu <= curseur`), le curseur ne peut plus avancer : le passage le dit dans le journal
  // (ci-dessous) et reste bloqué jusqu'à intervention. Une fenêtre de plus de ~95 000 messages fait
  // lever « trop dense » au client : le passage s'abandonne en `zoho-injoignable`, curseur figé.
  const dernierLu = reception.messages.reduce<Date | null>(
    (max, m) => (max === null || m.receivedAt > max ? m.receivedAt : max),
    null,
  );
  const curseurBloque =
    !reception.complet && (dernierLu === null || (curseur !== null && dernierLu <= curseur));
  const avancer = (a: Date): Promise<void> => {
    if (reception.complet) return avancerCurseur(a, erreurs);
    if (dernierLu === null || curseurBloque) return Promise.resolve();
    return avancerCurseur(dernierLu < a ? dernierLu : a, erreurs);
  };

  const ecartes: Record<string, number> = {};
  const vus = new Set<string>();
  const tous: Array<{ message: MessageZoho; indesirable: boolean }> = [];
  for (const m of reception.messages) {
    if (vus.has(m.messageId)) continue;
    vus.add(m.messageId);
    tous.push({ message: m, indesirable: false });
  }
  for (const m of indesirables) {
    if (vus.has(m.messageId)) continue;
    vus.add(m.messageId);
    tous.push({ message: m, indesirable: true });
  }

  // ── 2. Notre domaine, la sonde : écartés AVANT toute lecture de base ───────
  const candidats: Candidat[] = [];
  for (const { message, indesirable } of tous) {
    const adresse = adresseExpediteur(message.fromAddress);
    if (!adresse) {
      compter(ecartes, "expediteur-illisible");
      continue;
    }
    if (adresse === ADRESSE_SONDE_LIVRAISON || estAdresseDeNotreDomaine(adresse)) {
      compter(ecartes, "domaine-axion");
      continue;
    }
    const empreinte = hashEmailForLookup(adresse);
    if (!empreinte) {
      compter(ecartes, "empreinte-indisponible");
      continue;
    }
    candidats.push({ message, adresse, empreinte, indesirable });
  }

  const compteRendu = (partiel: Partial<CompteRenduContacts>): CompteRenduContacts => ({
    ...vide(),
    lus: tous.length,
    ecartes,
    erreurs,
    ...(reception.complet ? {} : { tronque: true as const }),
    ...(ctx.abandonnes > 0 ? { abandonnes: ctx.abandonnes } : {}),
    ...partiel,
  });

  if (candidats.length === 0) {
    await avancer(debut);
    return compteRendu({});
  }

  // ── 3. Qui est connu, qui est mis à l'écart ────────────────────────────────
  let demandesParEmpreinte: LigneDemande[];
  let ecartees: Set<string>;
  try {
    const empreintes = [...new Set(candidats.map((c) => c.empreinte))];
    demandesParEmpreinte = (await prisma.submission.findMany({
      where: { contactEmailHash: { in: empreintes }, deletedAt: null },
      select: SELECTION_DEMANDE,
    })) as LigneDemande[];
    const oppositions = await prisma.emailOpposition.findMany({
      where: { emailHash: { in: empreintes }, effacementDemandeLe: { not: null } },
      select: { emailHash: true },
    });
    ecartees = new Set(oppositions.map((o) => o.emailHash));
  } catch (e) {
    console.warn(`[reponses-contacts] lecture des demandes impossible (${nomErreurNeutre(e)}).`);
    return compteRendu({ erreurs: erreurs + 1 });
  }
  const connus = new Set(
    demandesParEmpreinte.map((d) => d.contactEmailHash).filter((h): h is string => !!h),
  );

  // ── 4. Les en-têtes : expéditeur connu (toujours), « Re : » inconnu (plafonné) ──
  // Du plus ancien au plus récent : quand le plafond coupe, le curseur n'avance que jusqu'au premier
  // message non lu (`curseurMax`), jamais au-delà — le passage suivant reprend de là.
  const entetesParMessage = new Map<string, Entetes | null>();
  let lecturesInconnus = 0;
  let curseurMax = debut;
  candidats.sort((a, b) => a.message.receivedAt.getTime() - b.message.receivedAt.getTime());
  for (const c of candidats) {
    const connu = connus.has(c.empreinte);
    if (c.indesirable && !connu) {
      compter(ecartes, "indesirable-inconnu"); // « Spam » : seulement les expéditeurs reconnus
      continue;
    }
    if (!connu) {
      if (!objetEstUneReponse(c.message.subject)) {
        compter(ecartes, "inconnu");
        continue;
      }
      if (lecturesInconnus >= LECTURES_ENTETES_INCONNUS_MAX) {
        compter(ecartes, "plafond-entetes");
        if (c.message.receivedAt < curseurMax) curseurMax = c.message.receivedAt;
        continue;
      }
      lecturesInconnus += 1;
    }
    try {
      entetesParMessage.set(
        c.message.messageId,
        await client.lireEntetes(c.message.folderId, c.message.messageId),
      );
    } catch (e) {
      // En-têtes illisibles : on ne devine pas (réponse automatique ? en-tête vers nous ?). Rien n'est
      // écrit pour ce message, le curseur est retenu, il est relu au passage suivant.
      if (!echecAbandonne(ctx, c.message.messageId, debut)) erreurs += 1;
      console.warn(`[reponses-contacts] en-têtes illisibles (${nomErreurNeutre(e)}).`);
    }
  }

  // ── 5. Les réponses que les en-têtes désignent ─────────────────────────────
  const idsLus = new Set<string>();
  for (const e of entetesParMessage.values())
    for (const id of idReponseDepuisEntetes(e)) idsLus.add(id);
  const reponsesParId = new Map<string, { submissionId: string }>();
  let demandes: LigneDemande[] = demandesParEmpreinte;
  if (idsLus.size > 0) {
    try {
      const reponses = await prisma.submissionReply.findMany({
        where: { id: { in: [...idsLus] } },
        select: { id: true, submissionId: true },
      });
      for (const r of reponses) reponsesParId.set(r.id, { submissionId: r.submissionId });
      const manquantes = [...new Set(reponses.map((r) => r.submissionId))].filter(
        (id) => !demandes.some((d) => d.id === id),
      );
      if (manquantes.length > 0) {
        const lues = (await prisma.submission.findMany({
          where: { id: { in: manquantes }, deletedAt: null },
          select: SELECTION_DEMANDE,
        })) as LigneDemande[];
        demandes = [...demandes, ...lues];
      }
    } catch (e) {
      console.warn(`[reponses-contacts] lecture des réponses impossible (${nomErreurNeutre(e)}).`);
      return compteRendu({ erreurs: erreurs + 1 });
    }
  }
  const demandesVues = demandes.map(enDemande);
  const empreinteDeDemande = new Map(demandes.map((d) => [d.id, d.contactEmailHash]));

  // ── 6. Le rattachement ─────────────────────────────────────────────────────
  interface Retenu {
    readonly c: Candidat;
    readonly entetes: Entetes | null;
    readonly rattachement: Exclude<Rattachement, { mode: "aucun" }>;
  }
  const retenus: Retenu[] = [];
  for (const c of candidats) {
    if (!entetesParMessage.has(c.message.messageId)) continue; // déjà compté dans `ecartes`
    const entetes = entetesParMessage.get(c.message.messageId) ?? null;
    if (ecartees.has(c.empreinte)) {
      compter(ecartes, "ecartee");
      continue;
    }
    const r = rattacherReponseContact({
      recuLe: c.message.receivedAt,
      empreinteExpediteur: c.empreinte,
      idsReponses: idReponseDepuisEntetes(entetes),
      reponsesParId,
      demandes: demandesVues,
    });
    if (r.mode === "aucun") {
      compter(ecartes, r.raison);
      continue;
    }
    // La demande visée appartient-elle à une adresse mise à l'écart ? Rien n'en est gardé.
    const empreinteDemande = empreinteDeDemande.get(r.submissionId) ?? null;
    try {
      if (
        empreinteDemande &&
        empreinteDemande !== c.empreinte &&
        (await adresseEcartee(empreinteDemande, ecartees))
      ) {
        compter(ecartes, "ecartee");
        continue;
      }
      // Une personne invitée COMME apporteur avant ce message, sans en-tête vers nous : c'est au
      // relevé des apporteurs de le ranger (même règle que le relevé des candidats, [I13]).
      if (r.mode === "adresse" && (await invitationApporteurAvant(c, demandes))) {
        compter(ecartes, "laisse-aux-apporteurs");
        continue;
      }
    } catch (e) {
      // Doute : on ne garde rien, le curseur est retenu, le message est relu au passage suivant.
      if (!echecAbandonne(ctx, c.message.messageId, debut)) erreurs += 1;
      console.warn(`[reponses-contacts] vérification impossible (${nomErreurNeutre(e)}).`);
      continue;
    }
    retenus.push({ c, entetes, rattachement: r });
  }
  if (retenus.length === 0) {
    await avancer(curseurMax);
    return compteRendu({});
  }

  // ── 7. Ce qui est déjà enregistré (un autre relevé, ou le recouvrement) ────
  let dejaVus: Set<string>;
  try {
    const deja = await prisma.submissionInboundReply.findMany({
      where: { zohoMessageId: { in: retenus.map((r) => r.c.message.messageId) } },
      select: { zohoMessageId: true },
    });
    dejaVus = new Set(deja.map((d) => d.zohoMessageId));
  } catch (e) {
    if (estTableOuColonneAbsente(e)) {
      console.warn(
        "[reponses-contacts] table des réponses absente (migration pas encore jouée par l'app) : passage reporté.",
      );
      return { ...vide("table-absente"), lus: tous.length };
    }
    console.warn(
      `[reponses-contacts] lecture des réponses reçues impossible (${nomErreurNeutre(e)}).`,
    );
    return compteRendu({ erreurs: erreurs + 1 });
  }

  // ── 8. L'enregistrement ────────────────────────────────────────────────────
  const enregistrees = { humaines: 0, automatiques: 0 };
  let dejaConnues = 0;
  let sansCorps = 0;
  let reportes = 0;
  let lecturesContenu = 0;
  for (const r of retenus) {
    const m = r.c.message;
    if (dejaVus.has(m.messageId)) {
      dejaConnues += 1;
      echecEfface(ctx, m.messageId);
      continue;
    }
    if (lecturesContenu >= LECTURES_CONTENU_MAX) {
      reportes += 1; // repris au passage suivant : le curseur est retenu
      continue;
    }
    lecturesContenu += 1;

    const objet = objetEnregistre(m.subject);
    const auto = estReponseAutomatique({ entetes: r.entetes, objet });
    const internetMessageId = r.entetes?.["message-id"]?.[0]?.trim().slice(0, 500) || null;
    const inReplyTo = r.entetes?.["in-reply-to"]?.[0]?.trim().slice(0, 500) || null;

    // Le texte : un appel. « Route ou portée refusée » (critique C9) → l'extrait seul, le passage
    // continue ; toute autre panne → ce message n'est pas enregistré, le curseur est retenu.
    let texte: string | null = null;
    try {
      texte = texteDepuisHtml(await client.lireContenu(m.folderId, m.messageId)) || null;
    } catch (e) {
      if (!contenuRefuse(e)) {
        if (!echecAbandonne(ctx, m.messageId, debut)) erreurs += 1;
        console.warn(
          `[reponses-contacts] contenu illisible (${nomErreurNeutre(e)}) — repris au suivant.`,
        );
        continue;
      }
    }
    const corps = texte ? tronquerCorps(texte, LONGUEUR_CORPS_MAX) : null;
    let corpsChiffre: string | null = null;
    if (corps) {
      const chiffre = encryptPii(corps);
      // 🔑 Sans clé, `encryptPii` rend le texte EN CLAIR : jamais gardé ainsi (décision RGPD).
      corpsChiffre = isEncryptedPii(chiffre) ? chiffre : null;
    }
    if (!corpsChiffre) sansCorps += 1;
    const extrait = texte
      ? (extraitCourt(separerCitation(texte).reponse) ?? extraitCourt(m.summary))
      : extraitCourt(m.summary);
    const extraitTaille = extrait ? extrait.slice(0, LONGUEUR_EXTRAIT_MAX) : null;
    // 🔑 Même garde que le corps (L5b2) : sans clé, `encryptPii` rend le texte EN CLAIR, jamais gardé.
    let extraitChiffre: string | null = null;
    if (extraitTaille) {
      const chiffre = encryptPii(extraitTaille);
      extraitChiffre = isEncryptedPii(chiffre) ? chiffre : null;
    }

    let idReponse: string | null = null;
    try {
      const cree = await prisma.submissionInboundReply.create({
        select: { id: true },
        data: {
          submissionId: r.rattachement.submissionId,
          receivedAt: m.receivedAt,
          fromEmailHash: r.c.empreinte,
          subject: objet,
          excerpt: extraitChiffre,
          zohoMessageId: m.messageId,
          zohoFolderId: m.folderId || null,
          internetMessageId,
          auto,
          corpsChiffre,
          origine: "contact",
          // « +spam » : le message était dans le dossier « Spam » de Zoho (colonne de 12 caractères).
          rattachement: `${r.rattachement.mode}${r.c.indesirable ? "+spam" : ""}`,
          reponseAId: r.rattachement.mode === "entete" ? r.rattachement.reponseAId : null,
          inReplyTo,
          piecesJointes: m.aPieceJointe ? 1 : null,
          notifieLe: null, // posé par `alerterReponsesRecues` (lot L5c), une fois l'alerte faite
        },
      });
      idReponse = typeof cree?.id === "string" ? cree.id : null;
    } catch (e) {
      const code = (e as { code?: unknown } | null)?.code;
      if (code === "P2002") {
        dejaConnues += 1; // un autre passage, ou l'autre relevé, l'a écrit entre-temps
        echecEfface(ctx, m.messageId);
        continue;
      }
      if (estTableOuColonneAbsente(e)) {
        // Les colonnes du lot L5a ne sont pas là (app pas encore migrée) : rien d'écrit, curseur intact.
        console.warn(
          "[reponses-contacts] colonnes des réponses absentes (migration pas encore jouée par l'app) : passage reporté.",
        );
        return {
          ...vide("colonnes-absentes"),
          lus: tous.length,
          reconnus: retenus.length,
          enregistrees,
          dejaConnues,
        };
      }
      if (!echecAbandonne(ctx, m.messageId, debut)) erreurs += 1;
      console.error(`[reponses-contacts] réponse non enregistrée (${nomErreurNeutre(e)}).`);
      continue;
    }
    echecEfface(ctx, m.messageId);
    if (auto) {
      enregistrees.automatiques += 1;
      continue;
    }
    enregistrees.humaines += 1;
    // Un message classé indésirable par Zoho n'a pas été vu par un humain : il s'ajoute au fil mais
    // ne remet pas la demande « à traiter » (le fil le dit).
    if (!r.c.indesirable) {
      await remettreAtraiter(r.rattachement.submissionId);
      // Règle « appel réel » : un e-mail à l'apporteur PAR réponse humaine (jamais une réponse automatique, jamais un
      // message du dossier « Spam », ni ci-dessus ni ici). Rien ne part si la demande n'est pas du régime appel.
      if (idReponse) await prevenirApporteurDeLaReponse(r.rattachement.submissionId, idReponse);
    }
  }

  if (reportes === 0) await avancer(curseurMax);
  if (curseurBloque) {
    console.warn(
      "[reponses-contacts] fenêtre tronquée sans progrès possible : plus de 2 000 messages dans le " +
        "recouvrement du curseur — le curseur ne peut pas avancer, intervention nécessaire.",
    );
  }
  if (!reception.complet) {
    console.warn(
      `[reponses-contacts] fenêtre tronquée : plus de ${reception.messages.length} messages depuis ` +
        `${depuis.toISOString()} — les plus récents seront lus au passage suivant.`,
    );
  }
  return compteRendu({
    reconnus: retenus.length,
    enregistrees,
    dejaConnues,
    sansCorps,
    reportes,
    erreurs,
  });
}

/** Jamais bloquant : le relevé ne dépend pas de l'e-mail à l'apporteur (aucune coordonnée au journal). */
async function prevenirApporteurDeLaReponse(
  submissionId: string,
  idReponse: string,
): Promise<void> {
  try {
    const { emettreReponseClient } = await import("@/server/equipe/demandes/emetteurs-appel");
    const issue = await emettreReponseClient(submissionId, idReponse);
    // Le résultat est lu : un refus ou un « indisponible » laisse une ligne de fiche (avec l'identifiant de la réponse).
    await tracerIssueEmission({
      submissionId,
      gabarit: "demande-appel-reponse",
      issue,
      replyId: idReponse,
    });
  } catch (e) {
    console.warn(
      `[reponses-contacts] e-mail à l'apporteur non mis en file (${nomErreurNeutre(e)}).`,
    );
    await tracerIssueEmission({
      submissionId,
      gabarit: "demande-appel-reponse",
      issue: "echec",
      replyId: idReponse,
    });
  }
}

/**
 * Demande sous option d'appel EN COURS (régime `appel_v4`, option ou essai dont l'heure n'est pas passée) : l'heure
 * avant laquelle personne ne doit rappeler le client. `null` partout ailleurs, et sur toute lecture en échec.
 */
export async function pasRappelerAvant(
  submissionId: string,
  maintenant: Date,
): Promise<Date | null> {
  try {
    const d = await prisma.teamMemberDemande.findUnique({
      where: { submissionId },
      select: { regime: true, appelEtat: true, appelJusquAt: true },
    });
    if (
      d?.regime === "appel_v4" &&
      (d.appelEtat === "option" || d.appelEtat === "essai") &&
      d.appelJusquAt &&
      d.appelJusquAt.getTime() > maintenant.getTime()
    ) {
      return d.appelJusquAt;
    }
  } catch {
    // Pas d'indication plutôt qu'une alerte perdue.
  }
  return null;
}

// ── L5c : l'alerte Telegram ──────────────────────────────────────────────────

/**
 * Alerte Telegram pour chaque réponse HUMAINE enregistrée et pas encore signalée (`notifie_le`
 * NULL), reçue il y a moins de 24 h. Sert aussi de RATTRAPAGE : une alerte manquée (passage
 * interrompu, Telegram en panne) est refaite au passage suivant, tant que la réponse a moins de
 * 24 h. Jamais pour : une réponse automatique, un message du dossier « Spam », un message de plus
 * de 24 h, une ligne d'une autre origine (relevé des apporteurs, qui alerte lui-même).
 *
 * La ligne est RÉSERVÉE avant l'envoi (`notifie_le` posé seulement si encore NULL) : deux passages
 * qui se chevauchent n'envoient qu'une alerte. Si l'envoi échoue, la réservation est levée.
 * Le texte ne porte aucune donnée personnelle (voir `lignesContactReplied`). Ne lève jamais ;
 * renvoie le nombre d'alertes envoyées.
 */
export async function alerterReponsesRecues(maintenant: Date): Promise<number> {
  let lignes: Array<{
    id: string;
    submissionId: string;
    receivedAt: Date;
    submission: {
      type: string;
      details: unknown;
      submittedAt: Date;
      ficheClientId: string | null;
    };
  }>;
  try {
    const lues = await prisma.submissionInboundReply.findMany({
      where: {
        origine: "contact",
        auto: false,
        notifieLe: null,
        receivedAt: { gte: new Date(maintenant.getTime() - ALERTE_FENETRE_MS) },
        NOT: { rattachement: { endsWith: "+spam" } },
        submission: { deletedAt: null },
      },
      orderBy: { receivedAt: "asc" },
      take: ALERTES_MAX_PAR_PASSAGE,
      select: {
        id: true,
        submissionId: true,
        receivedAt: true,
        submission: {
          select: { type: true, details: true, submittedAt: true, ficheClientId: true },
        },
      },
    });
    if (!Array.isArray(lues)) return 0;
    lignes = lues as typeof lignes;
  } catch (e) {
    // Colonne absente (« DEUX conteneurs ») ou panne : rien, repris au passage suivant.
    if (!estTableOuColonneAbsente(e)) {
      console.warn(`[reponses-contacts] alertes : lecture impossible (${nomErreurNeutre(e)}).`);
    }
    return 0;
  }
  if (lignes.length === 0) return 0;

  let envoyees = 0;
  let notify: typeof import("@/server/notifications").notify;
  try {
    // Import PARESSEUX : le hub tire ses canaux ; seul un passage qui a quelque chose à dire le charge.
    ({ notify } = await import("@/server/notifications"));
  } catch (e) {
    console.warn(`[reponses-contacts] alertes : hub indisponible (${nomErreurNeutre(e)}).`);
    return 0;
  }
  for (const l of lignes) {
    try {
      const reserve = await prisma.submissionInboundReply.updateMany({
        where: { id: l.id, notifieLe: null },
        data: { notifieLe: maintenant },
      });
      if (reserve.count !== 1) continue; // un autre passage l'a déjà signalée
      let ok = false;
      try {
        const d = l.submission.details;
        const unifie =
          typeof d === "object" && d !== null && !Array.isArray(d)
            ? (d as Record<string, unknown>)["unifiedType"]
            : undefined;
        const avantLe = await pasRappelerAvant(l.submissionId, maintenant);
        const resultat = await notify({
          category: "CONTACT_REPLIED",
          payload: {
            ...(avantLe ? { pasRappelerAvant: avantLe.toISOString() } : {}),
            submissionId: l.submissionId,
            typeDemande: resolveSubmissionLabel(
              l.submission.type,
              typeof unifie === "string" ? unifie : null,
            ),
            recueLe: l.submission.submittedAt.toISOString(),
            receivedAt: l.receivedAt.toISOString(),
            etat: await etatDeLaFiche(l.submission.ficheClientId),
          },
          dedupKey: `contact-replied:${l.id}`,
          dedupTtlSec: 24 * 60 * 60,
        });
        // Plafond horaire du hub atteint : l'alerte n'est PAS partie, on la reprendra au passage suivant.
        ok = resultat.ok !== false && resultat.rateLimited !== true;
      } catch (e) {
        console.warn(`[reponses-contacts] alerte non envoyée (${nomErreurNeutre(e)}).`);
      }
      if (ok) {
        envoyees += 1;
      } else {
        // Non envoyée : la réservation est levée, le prochain passage réessaie (dans les 24 h).
        await leverReservation(l.id);
      }
    } catch (e) {
      console.warn(`[reponses-contacts] alerte impossible (${nomErreurNeutre(e)}).`);
    }
  }
  return envoyees;
}

/** Lève la réservation d'une alerte non partie ; un nouvel essai, puis un journal neutre (sans identifiant). */
async function leverReservation(id: string): Promise<void> {
  for (let essai = 1; essai <= 2; essai++) {
    try {
      await prisma.submissionInboundReply.updateMany({ where: { id }, data: { notifieLe: null } });
      return;
    } catch (e) {
      if (essai === 2) {
        console.warn(
          `[reponses-contacts] réservation d'une alerte non levée après 2 essais (${nomErreurNeutre(e)}) : cette alerte ne sera pas renvoyée.`,
        );
      }
    }
  }
}

/** « client » seulement si la fiche prospect est devenue cliente (devis accepté) ; sinon « prospect ». */
async function etatDeLaFiche(ficheClientId: string | null): Promise<"prospect" | "client"> {
  if (!ficheClientId) return "prospect";
  try {
    const fiche = await prisma.client.findUnique({
      where: { id: ficheClientId },
      select: { statut: true },
    });
    return fiche && ETAT_COMMERCIAL[fiche.statut].estClient ? "client" : "prospect";
  } catch {
    return "prospect";
  }
}

/** Le curseur n'avance que sur un passage SANS erreur : un message raté est relu au passage suivant. */
async function avancerCurseur(a: Date, nbErreurs: number): Promise<void> {
  if (nbErreurs > 0) return;
  try {
    await ecrireCurseur(a);
  } catch (e) {
    console.warn(
      `[reponses-contacts] curseur non enregistré (${nomErreurNeutre(e)}) — le prochain passage relira plus large.`,
    );
  }
}

/**
 * Le message vient-il d'une personne invitée COMME apporteur (invitation partie avant lui) ? Alors
 * le relevé des apporteurs le rangera sur sa fiche apporteur : celui-ci s'abstient. Lève si la base
 * ne répond pas (l'appelant n'enregistre alors rien).
 */
async function invitationApporteurAvant(
  c: Candidat,
  demandes: readonly LigneDemande[],
): Promise<boolean> {
  const fichesApporteur = demandes.filter(
    (d) => d.contactEmailHash === c.empreinte && estApporteur(d.details),
  );
  if (fichesApporteur.length === 0) return false;
  const invitations = await prisma.emailLog.findMany({
    where: {
      template: GABARIT_INVITATION,
      entityType: "Submission",
      entityId: { in: fichesApporteur.map((d) => d.id) },
      status: "sent",
    },
    select: { createdAt: true, sentAt: true },
  });
  return invitations.some(
    (i) => (i.sentAt ?? i.createdAt).getTime() < c.message.receivedAt.getTime(),
  );
}

/** L'empreinte de la demande est-elle celle d'une adresse mise à l'écart ? (lit la base si inconnue). */
async function adresseEcartee(empreinte: string, deja: Set<string>): Promise<boolean> {
  if (deja.has(empreinte)) return true;
  // Une panne de lecture LÈVE : l'appelant ne garde rien et retient le curseur.
  const ligne = await prisma.emailOpposition.findFirst({
    where: { emailHash: empreinte, effacementDemandeLe: { not: null } },
    select: { id: true },
  });
  if (ligne) deja.add(empreinte);
  return ligne !== null;
}

/**
 * Une réponse HUMAINE remet la demande « à traiter » : une demande rangée « traitée » repasse « en
 * cours », et le drapeau d'attention est posé. Une demande archivée ou supprimée n'est pas rouverte.
 * Best-effort : un échec ici ne fait pas reculer le curseur.
 */
async function remettreAtraiter(submissionId: string): Promise<void> {
  try {
    await prisma.submission.updateMany({
      where: { id: submissionId, status: "processed", archivedAt: null, deletedAt: null },
      data: { status: "in_progress", needsAttention: true },
    });
    await prisma.submission.updateMany({
      where: {
        id: submissionId,
        status: { in: ["new", "in_progress"] },
        archivedAt: null,
        deletedAt: null,
      },
      data: { needsAttention: true },
    });
  } catch (e) {
    console.warn(`[reponses-contacts] demande non remise « à traiter » (${nomErreurNeutre(e)}).`);
  }
}
