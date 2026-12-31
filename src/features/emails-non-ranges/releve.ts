// E-MAILS NON RANGÉS : le relevé (lot du 28/12/2026, PR 2).
//
// Un message est « non rangé » si son identifiant Zoho n'est dans aucune des quatre tables de réponses, même
// si son expéditeur a une fiche. Ce relevé les inscrit dans `emails_non_ranges` pour qu'un humain les voie.
//
// ── Ce qu'il ne fait JAMAIS (verrouillé par `aucun-envoi-possible.spec.ts`) ─
//   · envoyer, notifier, enfiler une tâche, créer une fiche : le graphe d'imports n'y mène pas ;
//   · écrire ailleurs que dans `emails_non_ranges` et `settings`, ni supprimer une ligne ;
//   · lire le corps d'un message ou une pièce jointe ; modifier la boîte (GET seulement) ;
//   · journaliser autre chose que des nombres et des noms d'erreurs.
//
// ── Un passage, pour la réception puis pour le Spam (curseurs séparés) ─────
//   1. liste du plus ancien au plus récent depuis le curseur moins 2 h ; premier passage : 7 décembre 2026 ;
//      un message de moins de 45 minutes attend, pour laisser passer les autres relevés ;
//   2. messages déjà rangés ou déjà inscrits ; exclusions d'après l'expéditeur ; adresses mises à l'écart ;
//   3. en-têtes, 200 lectures au plus par passage ; tri (`classer.ts`) ; chiffrement ; écriture. Messages
//      automatiques et lettres de la réception : inscrits déjà rangés ;
//   4. curseur, identifiants déjà réglés (ni relus ni recomptés) et compte rendu, ensemble ; si un autre
//      passage a écrit entre-temps, celui-ci n'écrit ni curseur ni nombres : les siens feraient double compte.
// Puis le retrait automatique (`retrait.ts`).
//
// ── Relecture quotidienne de la réception ──────────────────────────────────
//   Un message remis du Spam à la réception garde sa date d'arrivée : le curseur l'a dépassé. Une fois par
//   jour, la liste des 30 derniers jours est comparée aux identifiants déjà vus en réception ; seuls les
//   autres sont examinés, APRÈS les messages ordinaires et sur le même plafond d'en-têtes. Coût : 10 pages de
//   liste au plus ; inachevée, elle est reprise au plus tôt une heure après. Elle ne retient pas le curseur.
//
// ── Changement de règle d'un dossier (Spam, puis réception) ────────────────
//   Ce que l'ancienne règle avait seulement compté est relu UNE fois : le curseur du dossier repart du début. Les
//   lignes déjà inscrites sont reconnues (aucun doublon, aucune touchée) et les nombres du dossier sont recomptés
//   depuis zéro. Même plafond par passage : en réception, les messages neufs passent après la relecture.
//
// Une fois aussi, les lignes de personnes que l'ancienne règle avait rangées d'office (`repechage.ts`).
//
// Un message illisible 5 fois pendant 24 h est inscrit sans objet ni extrait : jamais abandonné. S'il devait être
// exclu d'après son expéditeur, il est alors compté.
//
// ── Boîtes réservées (dpo, handicap, accessibilite) ────────────────────────
//   Jamais écartées ni seulement comptées, quel que soit l'expéditeur. Une copie cachée ne se voit que dans les
//   en-têtes : ils sont donc lus AVANT toute exclusion, réception et Spam, sur le même plafond.
//   Une copie cachée d'un message déjà inscrit fait passer sa ligne en réservée, sans texte.
//   Personne effacée : inscrit, sans texte, nom ni adresse, quelle que soit la date du message. La demande
//   reste à traiter : elle se lit dans Zoho.
//
// ── Effacement ─────────────────────────────────────────────────────────────
//   Deux preuves, lues avant et après chaque écriture : la marque de `email_oppositions`, et la trace non levée
//   d'un effacement ciblé par adresse (`empreintes_interdites`), qui ne pose pas cette marque.
//
// ── Interrupteur `EMAILS_NON_RANGES_ENABLED` (WORKER seulement), éteint par défaut ─
//   `true` : actif. `essai` : lit et compte, sans rien écrire ni avancer. Toute autre valeur : rien, ni
//   réseau ni base.
//
// ⚠️ Tourne dans le WORKER (tsx, hors Next) : ni `server-only`, ni `@/env`, ni Sentry.

import { empreintesConnues } from "@/features/admin-emails/zoho-envoyes/personnes-connues";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import {
  estTableOuColonneAbsente,
  type Entetes,
} from "@/lib/commercial-application/reponse-entrante";
import { encryptPii, isEncryptedPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import {
  creerClientZohoMail,
  lireConfigZohoMail,
  type ClientZohoMail,
  type ClientZohoMailContact,
  type MessageZoho,
} from "@/server/zoho-mail/client";
import type {
  Categorie,
  Dossier,
  MotifRangement,
  MotifRetrait,
  RaisonExclusion,
  Situation,
} from "./categories";
import { chiffrerTexteOuNull } from "./chiffrer-texte";
import {
  ADRESSE_ILLISIBLE,
  aRetenirDuSpam,
  adresseDe,
  classer,
  exclusionSansReseau,
  pourBoiteReservee,
  sansCaractereInvalide,
  type MessageGarde,
} from "./classer";
import {
  ajouterExclusions,
  jourDeParis,
  oublierExclusions,
  type EtatDossier,
  type NombresParRaison,
} from "./compte-rendu";
import { CLE_COMPTE_RENDU, chargerCompteRendu } from "./compte-rendu-lecture";
import { estRangeAilleurs, identifiantsRanges } from "./rapprochement";
import { CLE_REPECHAGE, repecherLignesRangees } from "./repechage";
import { retirerLignesRangees } from "./retrait";
import { ADRESSE_EFFACEE, CATEGORIE_SANS_TEXTE } from "./valeurs";

export const INTERRUPTEUR = "EMAILS_NON_RANGES_ENABLED";
export type ModeReleve = "actif" | "essai" | "eteint";
export function modeReleve(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ModeReleve {
  const v = env[INTERRUPTEUR];
  return v === "true" ? "actif" : v === "essai" ? "essai" : "eteint";
}

/** Clés de la table `settings` : un curseur par dossier, et le compte rendu lu par l'écran. */
export const CLES_ETAT = {
  reception: "emails-non-ranges.curseur",
  spam: "emails-non-ranges.curseur-spam",
  compteRendu: CLE_COMPTE_RENDU,
  repechage: CLE_REPECHAGE,
} as const;

/** Début de la reprise : 7 décembre 2026, minuit à Paris. */
export const DEBUT_REPRISE = new Date("2026-12-06T23:00:00Z");
const CHEVAUCHEMENT_MS = 2 * 60 * 60 * 1000;
const ATTENTE_MS = 45 * 60 * 1000;
export const LECTURES_ENTETES_MAX = 200;
/** L'essai repart toujours du même point : sans cette part, une réception chargée cacherait le Spam. */
const LECTURES_SPAM_EN_ESSAI = 50;
const ECHECS_MAX = 5;
const ECHECS_DUREE_MIN_MS = 24 * 60 * 60 * 1000;
/** Au-delà, c'est Zoho (ou la base) qui ne répond plus, pas un message : le passage s'arrête. */
const ECHECS_DE_SUITE_MAX = 10;
/** La file est partagée (un seul passage à la fois) : un Zoho très lent ne doit pas retenir les autres. */
const DUREE_MAX_MS = 4 * 60 * 1000;
const JOUR_MS = 24 * 60 * 60 * 1000;
const FENETRE_RELECTURE_MS = 30 * JOUR_MS;
const RELECTURE_REPRISE_MS = 60 * 60 * 1000;
/** Garde-fou sur la taille du réglage : au-delà, les plus anciens identifiants sont oubliés. */
const VUS_MAX = 10_000;

/** Numéro de la règle d'un dossier, gardé avec son curseur. Un état sans ce numéro est relu depuis le début. */
const REGLES: Readonly<Record<Dossier, number>> = { reception: 2, spam: 3 };

/** Le client Zoho, réduit à ce que ce relevé a le droit d'appeler : ni contenu, ni dossier « Envoyés ». */
export type ClientReleve = Pick<ClientZohoMail, "listerMessagesRecus" | "lireEntetes"> &
  Pick<ClientZohoMailContact, "listerMessagesIndesirables">;

export interface BilanDossier {
  /** La liste n'a pas pu être lue : rien n'a bougé, repris au passage suivant. */
  readonly injoignable?: true;
  readonly lus: number;
  /** Lignes écrites (en essai : lignes qui l'auraient été). */
  readonly enregistres: number;
  readonly categories: Partial<Record<Categorie, number>>;
  readonly dejaRanges: number;
  readonly dejaConnus: number;
  readonly exclus: NombresParRaison;
  readonly enAttente: number;
  readonly illisibles: number;
  readonly complet: boolean;
  readonly plafond: boolean;
  readonly bloque: boolean;
  /** Relecture quotidienne, si elle a eu lieu : messages jamais vus en réception. */
  readonly relecture?: {
    readonly retrouves: number;
    readonly complet: boolean;
    readonly terminee: boolean;
  };
  /** Un autre passage a écrit entre-temps : ni curseur ni nombres enregistrés par celui-ci. */
  readonly devance?: true;
}

export interface BilanPassage {
  readonly mode: ModeReleve;
  readonly suspendu?:
    "eteint" | "build" | "config-absente" | "cle-absente" | "table-absente" | "base-illisible";
  readonly reception?: BilanDossier;
  readonly spam?: BilanDossier;
  readonly retires?: Record<MotifRetrait, number>;
  /** Lignes remises à traiter par le rattrapage, au passage où il a lieu. */
  readonly repechees?: number;
}

let configAbsenteDite = false;

function dire(quoi: string): void {
  console.warn(`[emails-non-ranges] ${quoi}`);
}

// ── État d'un dossier ───────────────────────────────────────────────────────

interface Etat {
  /** La valeur telle que lue : l'écriture finale vérifie qu'elle n'a pas changé. */
  readonly lu: string;
  readonly depuis: Date | null;
  /** Prochaine relecture de 30 jours, au plus tôt (réception seulement). */
  readonly relectureApres: Date | null;
  /** Règle sous laquelle le curseur a avancé. */
  readonly regle: unknown;
  /**
   * Identifiants déjà réglés (inscrits, rangés, exclus) : ni relus ni recomptés. Spam : ceux du recouvrement.
   * Réception : ceux des 30 derniers jours, pour que la relecture ne voie que les messages arrivés d'ailleurs.
   */
  readonly vus: ReadonlySet<string>;
  /** Échecs par message : nombre, et date du premier. */
  readonly echecs: Readonly<Record<string, { readonly n: number; readonly a: string }>>;
}

async function lireValeur(
  dossier: Dossier,
  db: Pick<typeof prisma, "setting"> = prisma,
): Promise<unknown> {
  const ligne = await db.setting.findUnique({
    where: { key: CLES_ETAT[dossier] },
    select: { value: true },
  });
  return ligne?.value ?? {};
}

function dateOuNull(v: unknown): Date | null {
  const t = typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? new Date(t) : null;
}

/** Une panne de base LÈVE (passage suspendu) : repartir du 7 décembre fausserait les comptes. */
async function lireEtat(dossier: Dossier): Promise<Etat> {
  const valeur = await lireValeur(dossier);
  const v = valeur as {
    depuis?: unknown;
    relectureApres?: unknown;
    vus?: unknown;
    echecs?: unknown;
    regle?: unknown;
  };
  const echecs: Record<string, { n: number; a: string }> = {};
  for (const [id, e] of Object.entries((v.echecs ?? {}) as Record<string, unknown>)) {
    const { n, a } = (e ?? {}) as { n?: unknown; a?: unknown };
    if (typeof n === "number" && typeof a === "string") echecs[id] = { n, a };
  }
  return {
    lu: JSON.stringify(valeur),
    depuis: dateOuNull(v.depuis),
    relectureApres: dateOuNull(v.relectureApres),
    regle: v.regle,
    vus: new Set(Array.isArray(v.vus) ? v.vus.filter((x) => typeof x === "string") : []),
    echecs,
  };
}

// ── Écriture d'une ligne ────────────────────────────────────────────────────

/** 🔑 Sans clé, `encryptPii` rend le texte EN CLAIR : on lève, rien n'est écrit. */
function chiffrer(clair: string | null): string | null {
  const chiffre = chiffrerTexteOuNull(clair);
  if (chiffre !== null && !isEncryptedPii(chiffre)) throw new Error("chiffrement indisponible");
  return chiffre;
}

type Issue = "enregistre" | "deja-connu" | "deja-range" | "mise-a-l-ecart";

async function enregistrer(
  dossier: Dossier,
  m: MessageZoho,
  g: MessageGarde,
  fromEmailHash: string,
  internetMessageId: string | null,
  situation: Situation,
  essai: boolean,
): Promise<Issue> {
  const reserve = g.categorie === CATEGORIE_SANS_TEXTE;
  if (internetMessageId) {
    // Le même message sous un autre identifiant Zoho : il a changé de dossier. La date d'arrivée compte : un
    // expéditeur peut réutiliser un `Message-ID` pour un autre message, qui doit rester visible.
    const jumeau = await prisma.emailNonRange.findFirst({
      where: {
        fromEmailHash,
        recuLe: m.receivedAt,
        // Une demande réservée masquée puis traitée n'a plus son identifiant : l'expéditeur et la date suffisent.
        OR: [{ internetMessageId }, { internetMessageId: null, categorie: CATEGORIE_SANS_TEXTE }],
      },
      select: {
        id: true,
        dossier: true,
        categorie: true,
        traiteLe: true,
        rangeLe: true,
        rangeMotif: true,
      },
    });
    if (jumeau) {
      if (!essai && reserve && jumeau.categorie !== CATEGORIE_SANS_TEXTE) {
        await passerEnReservee(jumeau, g.destinataire, fromEmailHash);
      }
      if (!essai && dossier === "reception" && jumeau.dossier === "spam") {
        await sortirDuSpam(jumeau.id, m);
      }
      return "deja-connu";
    }
    if (await estRangeAilleurs({ internetMessageId, fromEmailHash, receivedAt: m.receivedAt })) {
      return "deja-range";
    }
  }
  // Relu juste avant d'écrire : une demande d'effacement a pu arriver pendant le passage.
  const effaceLe = (await effacements([fromEmailHash])).get(fromEmailHash);
  if (effaceLe && !reserve) return "mise-a-l-ecart";
  const data = {
    zohoMessageId: m.messageId,
    zohoFolderId: m.folderId || null,
    internetMessageId,
    dossier,
    recuLe: m.receivedAt,
    fromEmailHash,
    adresseChiffree: chiffrer(g.adresse)!, // jamais vide : lue par `adresseDe`
    nomChiffre: chiffrer(g.nom),
    objetChiffre: chiffrer(g.objet),
    extraitChiffre: chiffrer(g.extrait),
    categorie: g.categorie,
    destinataire: g.destinataire,
    situation,
    aPieceJointe: m.aPieceJointe === true,
    ...(g.rangement ? { rangeLe: new Date(), rangeMotif: g.rangement } : {}),
    ...(effaceLe ? masque() : {}),
  };
  if (essai) return "enregistre";
  let id: string;
  try {
    ({ id } = await prisma.emailNonRange.create({ data, select: { id: true } }));
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code === "P2002") return "deja-connu";
    throw e;
  }
  // Un effacement pose sa preuve PUIS écarte les lignes : s'il est passé entre le contrôle et l'écriture, sa
  // preuve est là et cette ligne lui a échappé.
  const depuis = (await effacements([fromEmailHash])).get(fromEmailHash);
  if (!depuis) return "enregistre";
  if (reserve) {
    await prisma.emailNonRange.update({ where: { id }, data: masque() });
    return "enregistre";
  }
  await prisma.emailNonRange.update({ where: { id }, data: { ecarteLe: new Date() } });
  return "mise-a-l-ecart";
}

/** L'origine que pose `effacerCibleParAdresses` (`rgpd-erase.ts`, hors du graphe d'imports de ce relevé). */
const ORIGINE_EFFACEMENT_CIBLE = "cible_adresses";

/** Empreinte → date de l'effacement, la plus récente. Lecture impossible : LÈVE. */
async function effacements(empreintes: readonly string[]): Promise<Map<string, Date>> {
  const [marques, traces] = await Promise.all([
    prisma.emailOpposition.findMany({
      where: { emailHash: { in: [...empreintes] }, effacementDemandeLe: { not: null } },
      select: { emailHash: true, effacementDemandeLe: true },
    }),
    prisma.empreinteInterdite.findMany({
      where: {
        empreinte: { in: [...empreintes] },
        nature: "effacement",
        origine: ORIGINE_EFFACEMENT_CIBLE,
        leveeLe: null,
      },
      select: { empreinte: true, creeLe: true },
    }),
  ]);
  const dates = new Map<string, Date>();
  const noter = (empreinte: string, le: Date): void => {
    const deja = dates.get(empreinte);
    if (!deja || le > deja) dates.set(empreinte, le);
  };
  for (const o of marques) noter(o.emailHash, o.effacementDemandeLe!);
  for (const t of traces) noter(t.empreinte, t.creeLe);
  return dates;
}

/**
 * Demande réservée d'une personne effacée : ni nom ni adresse, quelle que soit la date du message. La marque
 * garde la date du PREMIER effacement : un message reçu après elle peut précéder une nouvelle demande.
 */
function masque(): { nomChiffre: null; adresseChiffree: string } {
  return { nomChiffre: null, adresseChiffree: chiffrer(ADRESSE_EFFACEE)! };
}

/** Rangements sans geste humain ni dossier : une demande réservée les annule. */
const RANGEMENTS_REVERSIBLES: ReadonlySet<string | null> = new Set<MotifRangement>([
  "fiche-creee",
  "rapport-automatique",
  "message-automatique",
  "lettre-information",
  "code-connexion",
]);

/**
 * La copie réservée d'un message déjà inscrit : la ligne perd son texte et suit les règles des boîtes
 * réservées. Retirée pour une fiche créée ou comme rapport, ou écartée par un effacement sans avoir été traitée : elle revient.
 */
async function passerEnReservee(
  ligne: {
    readonly id: string;
    readonly traiteLe: Date | null;
    readonly rangeLe: Date | null;
    readonly rangeMotif: string | null;
  },
  destinataire: string,
  fromEmailHash: string,
): Promise<void> {
  const efface = async (): Promise<boolean> =>
    (await effacements([fromEmailHash])).has(fromEmailHash);
  const effaceAvant = await efface();
  const retiree = RANGEMENTS_REVERSIBLES.has(ligne.rangeMotif);
  // Personne effacée, demande ouverte : visible dès CETTE écriture. Si la base coupe avant la suivante, la ligne
  // est déjà réservée et ne repasse plus ici : écartée, la demande resterait cachée.
  const aRouvrir = effaceAvant && !ligne.traiteLe && (!ligne.rangeLe || retiree);
  await prisma.emailNonRange.update({
    where: { id: ligne.id },
    data: {
      categorie: CATEGORIE_SANS_TEXTE,
      destinataire,
      objetChiffre: null,
      extraitChiffre: null,
      ...(retiree ? { rangeLe: null, rangeMotif: null } : {}),
      ...(effaceAvant ? masque() : {}),
      ...(aRouvrir ? { ecarteLe: null } : {}),
    },
  });
  // Relu APRÈS l'écriture : un effacement au même instant a pu écarter la ligne encore ordinaire.
  if (!(await efface())) return;
  const apres = await prisma.emailNonRange.findUniqueOrThrow({
    where: { id: ligne.id },
    select: { traiteLe: true, rangeLe: true, ecarteLe: true },
  });
  const ouverte = !apres.traiteLe && !apres.rangeLe;
  await prisma.emailNonRange.update({
    where: { id: ligne.id },
    data: { ...masque(), ...(ouverte && apres.ecarteLe ? { ecarteLe: null } : {}) },
  });
}

async function sortirDuSpam(id: string, m: MessageZoho): Promise<void> {
  await prisma.emailNonRange.update({
    where: { id },
    data: {
      dossier: "reception" satisfies Dossier,
      zohoMessageId: m.messageId,
      zohoFolderId: m.folderId || null,
    },
  });
}

/** Le `Message-ID`, sans caractère refusé par la base, 500 caractères au plus. */
function messageIdInternet(entetes: Entetes): string | null {
  const brut = entetes["message-id"]?.[0] ?? "";
  return (
    sansCaractereInvalide(
      brut
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .trim()
        .slice(0, 500),
    ) || null
  );
}

// ── Un dossier ──────────────────────────────────────────────────────────────

interface Passage {
  readonly client: ClientReleve;
  readonly maintenant: Date;
  readonly essai: boolean;
  /** Échéance réelle (horloge du processus). */
  readonly finMs: number;
  lectures: number;
}

const BILAN_VIDE: BilanDossier = {
  lus: 0,
  enregistres: 0,
  categories: {},
  dejaRanges: 0,
  dejaConnus: 0,
  exclus: {},
  enAttente: 0,
  illisibles: 0,
  complet: true,
  plafond: false,
  bloque: false,
};

interface Relecture {
  /** Messages de la réception jamais vus, arrivés avant la fenêtre ordinaire ; du plus ancien au plus récent. */
  readonly retrouves: readonly MessageZoho[];
  /** Tous les identifiants de la liste ; `null` : liste non lue. */
  readonly presents: ReadonlySet<string> | null;
  readonly complet: boolean;
}

/** `null` : pas l'heure. Premier passage : la reprise couvre déjà tout, rien à relire. */
async function relireReception(p: Passage, etat: Etat, depuis: Date): Promise<Relecture | null> {
  if (!etat.depuis) return null;
  if (etat.relectureApres && p.maintenant < etat.relectureApres) return null;
  const debut = new Date(
    Math.max(DEBUT_REPRISE.getTime(), p.maintenant.getTime() - FENETRE_RELECTURE_MS),
  );
  if (debut >= depuis) return { retrouves: [], presents: null, complet: true };
  try {
    // Du plus récent au plus ancien : cette lecture-là s'arrête à 10 pages (2 000 messages).
    const { messages, complet } = await p.client.listerMessagesRecus(debut);
    if (!complet)
      dire("relecture de 30 jours : liste trop longue, les plus anciens ne sont pas relus.");
    return {
      retrouves: messages
        .filter((m) => m.receivedAt < depuis && !etat.vus.has(m.messageId))
        .sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime()),
      presents: new Set(messages.map((m) => m.messageId)),
      complet,
    };
  } catch (e) {
    dire(`relecture de 30 jours impossible (${nomErreurNeutre(e)}) : retentée plus tard.`);
    return { retrouves: [], presents: null, complet: false };
  }
}

async function releverDossier(p: Passage, dossier: Dossier): Promise<BilanDossier> {
  const { client, maintenant, essai } = p;
  const lu = await lireEtat(dossier);
  const aRelire = lu.depuis !== null && lu.regle !== REGLES[dossier];
  const etat: Etat = aRelire ? { ...lu, depuis: null, vus: new Set() } : lu;
  const depuis = new Date(
    Math.max(DEBUT_REPRISE.getTime(), etat.depuis ? etat.depuis.getTime() - CHEVAUCHEMENT_MS : 0),
  );
  const options = { plusAnciensDabord: true } as const;
  let liste: Awaited<ReturnType<ClientReleve["listerMessagesRecus"]>>;
  try {
    liste =
      dossier === "reception"
        ? await client.listerMessagesRecus(depuis, options)
        : await client.listerMessagesIndesirables(depuis, options);
  } catch (e) {
    dire(`dossier ${dossier} illisible (${nomErreurNeutre(e)}) : repris au passage suivant.`);
    return { ...BILAN_VIDE, injoignable: true };
  }

  const limite = new Date(maintenant.getTime() - ATTENTE_MS);
  const nouveaux = liste.messages.filter((m) => !etat.vus.has(m.messageId));
  const murs = nouveaux
    .filter((m) => m.receivedAt <= limite)
    .sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());

  const relecture = dossier === "reception" ? await relireReception(p, etat, depuis) : null;
  const retrouves = relecture?.retrouves ?? [];
  const idsRetrouves = new Set(retrouves.map((m) => m.messageId));

  // ── Ce que la base sait déjà, en une fois ─────────────────────────────────
  const aExaminer = [...murs, ...retrouves];
  const aRegarder = aExaminer.map((m) => {
    const adresse = adresseDe(m) ?? ADRESSE_ILLISIBLE;
    return { id: m.messageId, adresse, empreinte: hashEmailForLookup(adresse)! };
  });
  const empreinteDe = new Map(aRegarder.map((x) => [x.id, x.empreinte]));
  const empreintes = [...new Set(aRegarder.map((x) => x.empreinte))];
  const ids = aRegarder.map((x) => x.id);
  const [ranges, inscrits, effaces, connues] = await Promise.all([
    identifiantsRanges(ids),
    prisma.emailNonRange.findMany({
      where: { zohoMessageId: { in: ids } },
      select: { id: true, zohoMessageId: true, dossier: true },
    }),
    effacements(empreintes),
    empreintesConnues(empreintes, new Map(aRegarder.map((x) => [x.empreinte, x.adresse]))),
  ]);
  const inscrit = new Map(inscrits.map((l) => [l.zohoMessageId, l]));

  // ── Message par message, du plus ancien au plus récent ────────────────────
  const exclus: NombresParRaison = {};
  const exclusParJour: Record<string, NombresParRaison> = {};
  const categories: Partial<Record<Categorie, number>> = {};
  const vus = new Set(etat.vus);
  const echecs = { ...etat.echecs };
  /** Le plus ancien message non réglé : le curseur ne le dépasse pas. */
  let enSuspens: Date | null = null;
  let enregistres = 0;
  let dejaRanges = 0;
  let dejaConnus = 0;
  let illisibles = 0;
  let echecsDeSuite = 0;
  let entetesLus = 0;
  let echecsRepetes = 0;
  let plafond = false;
  const lecturesAvant = p.lectures;
  const lecturesMax =
    LECTURES_ENTETES_MAX - (essai && dossier === "reception" ? LECTURES_SPAM_EN_ESSAI : 0);

  const exclure = (m: MessageZoho, raison: RaisonExclusion): void => {
    vus.add(m.messageId);
    delete echecs[m.messageId];
    exclus[raison] = (exclus[raison] ?? 0) + 1;
    const jour = (exclusParJour[jourDeParis(m.receivedAt)] ??= {});
    jour[raison] = (jour[raison] ?? 0) + 1;
  };
  const inscrire = async (
    m: MessageZoho,
    entetes: Entetes | null,
    empreinte: string,
    raison: RaisonExclusion | null,
  ): Promise<void> => {
    // Un expéditeur automatique n'écarte plus à lui seul : `classer` range le message (réception) ou le compte.
    const automate = raison === "robot" || raison === "code-connexion";
    if (raison && !automate && !pourBoiteReservee(m, entetes)) return exclure(m, raison);
    const tri = classer(m, entetes, dossier);
    if ("exclu" in tri) return exclure(m, tri.exclu);
    // Spam : un avis d'administration qui ressemble à une publicité reste compté.
    if (automate && dossier === "spam" && !aRetenirDuSpam(m)) return exclure(m, "spam-autre");
    const issue = await enregistrer(
      dossier,
      m,
      tri.garde,
      empreinte,
      entetes ? messageIdInternet(entetes) : null,
      connues.has(empreinte) ? "connu" : "inconnu",
      essai,
    );
    if (issue === "mise-a-l-ecart") return exclure(m, issue);
    delete echecs[m.messageId];
    vus.add(m.messageId);
    if (issue === "deja-connu") {
      dejaConnus += 1;
      return;
    }
    if (issue === "deja-range") {
      dejaRanges += 1;
      return;
    }
    enregistres += 1;
    categories[tri.garde.categorie] = (categories[tri.garde.categorie] ?? 0) + 1;
  };

  for (const m of aExaminer) {
    const retrouve = idsRetrouves.has(m.messageId);
    const empreinte = empreinteDe.get(m.messageId)!;
    if (ranges.has(m.messageId)) {
      vus.add(m.messageId);
      dejaRanges += 1;
      continue;
    }
    const ligne = inscrit.get(m.messageId);
    if (ligne) {
      if (!essai && dossier === "reception" && ligne.dossier === "spam") {
        await sortirDuSpam(ligne.id, m);
      }
      vus.add(m.messageId);
      dejaConnus += 1;
      continue;
    }
    const effaceLe = effaces.get(empreinte);
    // Exclu, sauf si ses en-têtes montrent une boîte réservée (`inscrire`).
    const raison =
      exclusionSansReseau(m) ??
      (effaceLe ? "mise-a-l-ecart" : null) ??
      (dossier === "spam" && !aRetenirDuSpam(m) ? "spam-autre" : null);
    if (p.lectures >= lecturesMax || Date.now() >= p.finMs) {
      if (retrouve) break; // la relecture reprendra ; le relevé ordinaire, lui, est à jour
      plafond = true;
      enSuspens ??= m.receivedAt;
      break;
    }
    p.lectures += 1;
    try {
      const entetes = await client.lireEntetes(m.folderId, m.messageId);
      entetesLus += 1;
      await inscrire(m, entetes, empreinte, raison);
      echecsDeSuite = 0;
    } catch (e) {
      if (estTableOuColonneAbsente(e)) throw e;
      const avant = echecs[m.messageId];
      if (avant) echecsRepetes += 1;
      const n = (avant?.n ?? 0) + 1;
      const a = avant?.a ?? maintenant.toISOString();
      echecs[m.messageId] = { n, a };
      if (
        !essai &&
        n >= ECHECS_MAX &&
        maintenant.getTime() - Date.parse(a) >= ECHECS_DUREE_MIN_MS
      ) {
        try {
          await inscrire(m, null, empreinte, raison);
          continue;
        } catch (e2) {
          if (estTableOuColonneAbsente(e2)) throw e2;
        }
      }
      illisibles += 1;
      if (!retrouve) enSuspens ??= m.receivedAt;
      dire(`un message n'a pas pu être lu ou inscrit (${nomErreurNeutre(e)}) : il sera repris.`);
      // Un message déjà en échec ne dit rien de l'état de Zoho : il n'arrête pas le passage.
      if (!avant && ++echecsDeSuite >= ECHECS_DE_SUITE_MAX) break;
    }
  }

  // ── Curseur ───────────────────────────────────────────────────────────────
  // Jamais en arrière : un message en suspens est au pire dans le recouvrement, donc relu.
  const dernierLu = liste.messages.reduce((max, m) => Math.max(max, m.receivedAt.getTime()), 0);
  const but = Math.min(
    limite.getTime(),
    liste.complet ? Infinity : dernierLu,
    enSuspens ? enSuspens.getTime() : Infinity,
  );
  // Un dossier qui n'a rien pu lire parce que l'autre a pris tout le plafond n'est pas bloqué : il attend son tour.
  const tourPasse = p.lectures > lecturesAvant;
  const ancien = etat.depuis?.getTime() ?? DEBUT_REPRISE.getTime();
  const curseur = new Date(Math.max(ancien, but));
  const immobile = etat.depuis !== null && curseur.getTime() <= ancien;
  // Panne durable : le curseur peut avancer un peu (messages inscrits sans texte après 24 h) alors qu'aucun
  // en-tête ne se lit plus.
  const entetesEnPanne = entetesLus === 0 && echecsRepetes > 0;
  const bloque =
    entetesEnPanne || (immobile && ((plafond && tourPasse) || !liste.complet || illisibles > 0));
  if (bloque) dire(`dossier ${dossier} : le relevé n'avance plus, à regarder.`);
  const terminee =
    relecture !== null &&
    (relecture.presents !== null || relecture.complet) &&
    retrouves.every((m) => vus.has(m.messageId));

  const bilan: BilanDossier = {
    lus: liste.messages.length,
    enregistres,
    categories,
    dejaRanges,
    dejaConnus,
    exclus,
    enAttente: nouveaux.length - murs.length,
    illisibles,
    complet: liste.complet,
    plafond,
    bloque,
    ...(relecture
      ? { relecture: { retrouves: retrouves.length, complet: relecture.complet, terminee } }
      : {}),
  };
  if (essai) return bilan;

  const debutSuivant = curseur.getTime() - CHEVAUCHEMENT_MS;
  const encoreLus = new Set(
    liste.messages.filter((m) => m.receivedAt.getTime() >= debutSuivant).map((m) => m.messageId),
  );
  const presents = relecture?.presents;
  const aGarder = (id: string): boolean =>
    encoreLus.has(id) || (dossier === "reception" && (!presents || presents.has(id)));
  const prochaine = (): Date | null => {
    if (dossier === "spam") return null;
    if (!relecture) return etat.relectureApres ?? new Date(maintenant.getTime() + JOUR_MS);
    return new Date(maintenant.getTime() + (terminee ? JOUR_MS : RELECTURE_REPRISE_MS));
  };
  const etatDossier: EtatDossier = {
    passeLe: maintenant.toISOString(),
    curseur: curseur.toISOString(),
    complet: bilan.complet,
    plafond,
    bloque,
    illisibles,
    enAttente: bilan.enAttente,
  };
  const oubliEchecs = maintenant.getTime() - FENETRE_RELECTURE_MS;
  const valeur = {
    depuis: curseur.toISOString(),
    relectureApres: prochaine()?.toISOString() ?? null,
    vus: [...vus].filter(aGarder).slice(-VUS_MAX),
    regle: REGLES[dossier],
    echecs: Object.fromEntries(
      Object.entries(echecs).filter(([, { a }]) => Date.parse(a) >= oubliEchecs),
    ),
  };
  // Ensemble ou pas du tout, et un seul passage à la fois : sinon un exclu serait compté deux fois.
  const ecrit = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('emails-non-ranges'))`;
    if (JSON.stringify(await lireValeur(dossier, tx)) !== etat.lu) return false;
    const avant = await chargerCompteRendu(tx);
    const compteRendu = {
      ...ajouterExclusions(
        aRelire ? oublierExclusions(avant, dossier) : avant,
        dossier,
        exclusParJour,
        maintenant,
      ),
      [dossier]: etatDossier,
    };
    await tx.setting.upsert({
      where: { key: CLES_ETAT[dossier] },
      create: {
        key: CLES_ETAT[dossier],
        value: valeur,
        description: `Relevé des e-mails non rangés (${dossier}) : début du prochain passage.`,
      },
      update: { value: valeur },
    });
    await tx.setting.upsert({
      where: { key: CLES_ETAT.compteRendu },
      create: {
        key: CLES_ETAT.compteRendu,
        value: compteRendu,
        description: "Relevé des e-mails non rangés : compte rendu affiché dans la console.",
      },
      update: { value: compteRendu },
    });
    return true;
  });
  if (ecrit) return bilan;
  dire(`dossier ${dossier} : un autre passage a écrit entre-temps, le sien fait foi.`);
  return { ...bilan, devance: true };
}

// ── Le passage ──────────────────────────────────────────────────────────────

export async function passerEmailsNonRanges(
  opts: {
    readonly maintenant?: Date;
    readonly client?: ClientReleve;
    readonly env?: Readonly<Record<string, string | undefined>>;
  } = {},
): Promise<BilanPassage> {
  const mode = modeReleve(opts.env);
  if (mode === "eteint") return { mode, suspendu: "eteint" };
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return { mode, suspendu: "build" };
  if (!isEncryptedPii(encryptPii("essai"))) {
    dire("clé de chiffrement absente : rien n'est lu ni écrit.");
    return { mode, suspendu: "cle-absente" };
  }
  let client = opts.client;
  if (!client) {
    const config = lireConfigZohoMail();
    if (!config) {
      if (!configAbsenteDite) dire("variables ZOHO_MAIL_* absentes du worker : rien n'est relevé.");
      configAbsenteDite = true;
      return { mode, suspendu: "config-absente" };
    }
    client = creerClientZohoMail(config);
  }

  const maintenant = opts.maintenant ?? new Date();
  const essai = mode === "essai";
  const passage: Passage = {
    client,
    maintenant,
    essai,
    finMs: Date.now() + DUREE_MAX_MS,
    lectures: 0,
  };
  try {
    await prisma.emailNonRange.findFirst({ select: { id: true } }); // table présente ?
    const reception = await releverDossier(passage, "reception");
    const spam = await releverDossier(passage, "spam");
    let retires: BilanPassage["retires"];
    let repechees: number | undefined;
    if (!essai) {
      if (!reception.injoignable) {
        try {
          repechees = await repecherLignesRangees(client, maintenant, passage.finMs);
        } catch (e) {
          if (estTableOuColonneAbsente(e)) throw e;
          dire(`rattrapage interrompu (${nomErreurNeutre(e)}) : repris au passage suivant.`);
        }
      }
      try {
        retires = await retirerLignesRangees(maintenant);
      } catch (e) {
        dire(`retrait automatique interrompu (${nomErreurNeutre(e)}) : repris au passage suivant.`);
      }
    }
    return {
      mode,
      reception,
      spam,
      ...(retires ? { retires } : {}),
      ...(repechees === undefined ? {} : { repechees }),
    };
  } catch (e) {
    if (estTableOuColonneAbsente(e)) {
      dire("table absente (migration pas encore jouée) : passage reporté.");
      return { mode, suspendu: "table-absente" };
    }
    dire(`passage interrompu (${nomErreurNeutre(e)}) : repris au suivant.`);
    return { mode, suspendu: "base-illisible" };
  }
}
