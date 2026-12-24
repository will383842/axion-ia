/**
 * E-mails de la Search Console (O12) : actions manuelles et problèmes de sécurité n'existent dans AUCUNE
 * API de Google. Cette tâche lit, chaque heure, une boîte Zoho DÉDIÉE où ces messages sont transférés, et
 * alerte une seule fois par message.
 *
 * - ÉTEINTE PAR DÉFAUT : sans `SEO_EMAILS_GSC_ENABLED="true"` exact, ou sans identifiants, elle saute avant
 *   toute lecture de base et tout appel. Jamais de repli sur les identifiants de contact@.
 * - LECTURE SEULE : client Zoho du dépôt (liste et en-têtes, réception et « Spam »). Rien n'est déplacé,
 *   supprimé, marqué ni envoyé ; aucun lien suivi ; le corps et les pièces jointes ne sont jamais demandés.
 * - Le texte reçu est une DONNÉE : il sert à classer (règles fixes) et n'est ni gardé, ni journalisé, ni
 *   repris dans l'alerte. Aucune action automatique.
 * - Aucune migration : `ContentGenConfig`, clé `seo:emails-gsc` (identifiants techniques, dates, nombres).
 */
import { createHash } from "node:crypto";
import type { PrismaClient } from "../../../../prisma/generated/client";
import {
  creerClientZohoMail,
  ErreurZohoMail,
  lireConfigZohoMail,
  type ConfigZohoMail,
  type MessageZoho,
} from "../adaptateur/axion-server-zoho-mail-client";
import { buildStub } from "../interrupteur";
import { lireBorne, type Fetcher } from "../sondes/http";
import { estAdresseGoogle, estExpediteurSearchConsole, provenance } from "./authenticite";
import { classer, nommeNotreSite, type ClasseMessage } from "./classement";

export const CLE_EMAILS_GSC = "seo:emails-gsc";
/** Un message reste repris pendant 7 jours : panne de la boîte, de Telegram ou du worker. */
export const FENETRE_JOURS = 7;
/** Lectures d'en-têtes par passage : un afflux de faux messages ne retient pas la file du worker. */
export const ENTETES_MAX_PAR_PASSAGE = 50;
/** Au-delà, une réponse n'est pas gardée en mémoire. */
export const REPONSE_MAX = 5_000_000;
export const PANNE_ALERTE_HEURES = 24;
/** Un message en erreur n'arrête pas les autres ; au-delà, c'est la boîte qui est en panne. */
const ERREURS_MAX_PAR_PASSAGE = 3;
const H = 3_600_000;

type Env = Readonly<Record<string, string | undefined>>;

export function emailsGscActifs(env: Env = process.env): boolean {
  return env["SEO_EMAILS_GSC_ENABLED"] === "true";
}

export interface AlerteEmailsGsc {
  /** Clé stable : une alerte par clé. Jamais de texte du message. */
  readonly cle: string;
  readonly titre: string;
  readonly quoi: string;
  readonly action: string;
  /** `false` : avis technique sur la lecture elle-même. */
  readonly grave: boolean;
}

export type IssueEmailsGsc =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly lus: number;
      readonly authentiques: number;
      readonly nonProuves: number;
      readonly illisibles: number;
      readonly alertes: number;
      /** Prouvés de Google, mais ni graves ni courants : avis technique. */
      readonly nonReconnus: number;
      /** Messages repris au passage suivant (alerte non partie, ou plafond de lectures). */
      readonly enAttente: number;
    };

export interface DepsEmailsGsc {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  /** Envoie l'alerte UNE fois par clé ; rend `true` si elle est partie (ou l'était déjà). */
  readonly alerter: (a: AlerteEmailsGsc) => Promise<boolean>;
  readonly env?: Env;
  readonly fetcher?: Fetcher;
  readonly maintenant?: () => Date;
}

interface Etat {
  readonly dernierLe: string | null;
  readonly panneDepuis: string | null;
  /** Identifiant Zoho d'un message déjà traité, ou clé d'une alerte grave déjà partie → date de réception (oublié après la fenêtre). */
  readonly traites: Readonly<Record<string, string>>;
}

function lireConfig(env: Env): ConfigZohoMail | "identifiants_absents" | "boite_non_dediee" {
  const config = lireConfigZohoMail({
    ZOHO_MAIL_CLIENT_ID: env["GSC_BOITE_ZOHO_CLIENT_ID"],
    ZOHO_MAIL_CLIENT_SECRET: env["GSC_BOITE_ZOHO_CLIENT_SECRET"],
    ZOHO_MAIL_REFRESH_TOKEN: env["GSC_BOITE_ZOHO_REFRESH_TOKEN"],
    ZOHO_MAIL_ACCOUNT_ID: env["GSC_BOITE_ZOHO_ACCOUNT_ID"],
  });
  if (!config) return "identifiants_absents";
  const memeJeton = config.refreshToken === env["ZOHO_MAIL_REFRESH_TOKEN"]?.trim();
  const memeCompte =
    config.accountId !== null && config.accountId === env["ZOHO_MAIL_ACCOUNT_ID"]?.trim();
  return memeJeton || memeCompte ? "boite_non_dediee" : config;
}

class ReponseTropGrosse extends Error {}
class BoiteNonDediee extends Error {}

/**
 * `fetch` borné : pas de redirection suivie, lecture arrêtée au plafond. Refuse toute lecture du compte de
 * contact@, même découvert par l'API (jeton distinct, `GSC_BOITE_ZOHO_ACCOUNT_ID` absent).
 */
function fetchBorne(fetcher: Fetcher, compteContact: string | undefined): Fetcher {
  return async (url, init) => {
    if (compteContact && `${String(url)}/`.includes(`/api/accounts/${compteContact}/`)) {
      throw new BoiteNonDediee();
    }
    const res = await fetcher(url, { ...init, redirect: "error" });
    const { texte, coupe } = await lireBorne(res, REPONSE_MAX);
    if (coupe) throw new ReponseTropGrosse();
    return new Response(texte || null, { status: res.status });
  };
}

function objetSimple(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function lireEtat(brut: unknown, depuis: Date): Etat {
  const v = objetSimple(brut);
  const date = (x: unknown): string | null =>
    typeof x === "string" && !Number.isNaN(Date.parse(x)) ? x : null;
  const traites: Record<string, string> = {};
  for (const [id, le] of Object.entries(objetSimple(v["traites"]))) {
    const d = date(le);
    if (d && Date.parse(d) >= depuis.getTime()) traites[id] = d;
  }
  return { dernierLe: date(v["dernierLe"]), panneDepuis: date(v["panneDepuis"]), traites };
}

type ClasseGrave = Exclude<ClasseMessage, "autre" | "inconnu">;
const LIBELLES: Readonly<Record<ClasseGrave, string>> = {
  securite: "un problème de sécurité",
  action_manuelle: "une action manuelle",
};
const OU_REGARDER =
  "Ouvrir soi-même search.google.com/search-console (sans cliquer de lien reçu par e-mail), puis le menu « Sécurité et actions manuelles ». Rien n'est corrigé automatiquement.";

const empreinte = (s: string): string => createHash("sha256").update(s).digest("hex").slice(0, 32);

function alerteMessage(
  classe: ClasseGrave,
  m: MessageZoho,
  messageId: string | undefined,
): AlerteEmailsGsc {
  const recu = m.receivedAt.toISOString();
  return {
    cle: `seo-emails-gsc:${empreinte(messageId?.trim() || m.messageId)}`,
    grave: true,
    titre: `Google a écrit au sujet d'${LIBELLES[classe]}`,
    quoi: `Message de la Search Console reçu le ${recu.slice(0, 10)} à ${recu.slice(11, 16)} UTC, expéditeur Google vérifié. ${
      nommeNotreSite(m.subject, m.summary)
        ? "Il nomme axion-ia.com."
        : "Son objet ne nomme pas axion-ia.com : vérifier d'abord quel site il concerne."
    }`,
    action: OU_REGARDER,
  };
}

const avisNonProuve = (maintenant: Date): AlerteEmailsGsc => ({
  // Un avis par mois au plus : n'importe qui peut écrire à la boîte.
  cle: `seo-emails-gsc:non-prouve:${maintenant.toISOString().slice(0, 7)}`,
  grave: false,
  titre: "Boîte Search Console : expéditeur Google non vérifié",
  quoi: "Au moins un message se présente comme venant de la Search Console sans que ce soit prouvé. Il n'a pas été pris en compte : faux message, ou transfert qui abîme la signature de Google.",
  action: `${OU_REGARDER} Si un vrai message y est, revoir le transfert vers la boîte (runbook R37).`,
});

const avisNonReconnu = (premier: MessageZoho): AlerteEmailsGsc => ({
  // Un avis par passage au plus, pour tous les messages non reconnus de ce passage.
  cle: `seo-emails-gsc:non-reconnu:${empreinte(premier.messageId)}`,
  grave: false,
  titre: "Boîte Search Console : message de Google non reconnu",
  quoi: "Au moins un message vérifié comme venant de Google n'est ni un message courant connu, ni reconnu comme une action manuelle ou un problème de sécurité.",
  action: `Lire le message dans la boîte dédiée, sans cliquer de lien. ${OU_REGARDER}`,
});

const avisPanne = (depuis: string): AlerteEmailsGsc => ({
  cle: `seo-emails-gsc:panne:${depuis}`,
  grave: false,
  titre: "Boîte Search Console illisible depuis plus de 24 h",
  quoi: `Lecture impossible ou incomplète depuis le ${depuis.slice(0, 10)}. Une action manuelle ou un problème de sécurité ne serait pas signalé.`,
  action:
    "Vérifier que la boîte existe toujours et que son jeton de lecture n'a pas été révoqué (runbook R37).",
});

/** Le motif d'une panne, sans le message d'erreur (il porte des identifiants de compte). */
function motifPanne(e: unknown): string {
  if (e instanceof ReponseTropGrosse) return "reponse_trop_grosse";
  // Zoho refuse un jeton révoqué avec 200, 400 ou 401 : toute erreur portant un statut < 429 est un refus.
  return e instanceof ErreurZohoMail && e.statut !== null && e.statut < 429
    ? "boite_refusee"
    : "boite_injoignable";
}

export async function tacheEmailsGsc(deps: DepsEmailsGsc): Promise<IssueEmailsGsc> {
  const env = deps.env ?? process.env;
  if (!emailsGscActifs(env)) return { issue: "saute", motif: "eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "build_stub" };
  const config = lireConfig(env);
  if (typeof config === "string") return { issue: "saute", motif: config };

  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const depuis = new Date(maintenant.getTime() - FENETRE_JOURS * 24 * H);
  let etat: Etat;
  try {
    const l = await deps.prisma.contentGenConfig.findUnique({
      where: { key: CLE_EMAILS_GSC },
      select: { value: true },
    });
    etat = lireEtat(l?.value, depuis);
  } catch {
    return { issue: "saute", motif: "etat_illisible" };
  }
  const ecrire = async (e: Etat): Promise<boolean> => {
    const value = { version: 1, ...e } as never;
    try {
      await deps.prisma.contentGenConfig.upsert({
        where: { key: CLE_EMAILS_GSC },
        create: { key: CLE_EMAILS_GSC, value, updatedBy: "seo-emails-gsc" },
        update: { value, updatedBy: "seo-emails-gsc" },
      });
      return true;
    } catch {
      return false;
    }
  };

  const traites: Record<string, string> = { ...etat.traites };
  const panne = async (e: unknown): Promise<IssueEmailsGsc> => {
    if (e instanceof BoiteNonDediee) return { issue: "saute", motif: "boite_non_dediee" };
    const panneDepuis = etat.panneDepuis ?? maintenant.toISOString();
    await ecrire({ ...etat, traites, panneDepuis });
    if (maintenant.getTime() - Date.parse(panneDepuis) > PANNE_ALERTE_HEURES * H) {
      await deps.alerter(avisPanne(panneDepuis)).catch(() => false);
    }
    return { issue: "saute", motif: motifPanne(e) };
  };

  const client = creerClientZohoMail(
    config,
    fetchBorne(deps.fetcher ?? fetch, env["ZOHO_MAIL_ACCOUNT_ID"]?.trim()),
  );
  let messages: MessageZoho[];
  try {
    const recus = await client.listerMessagesRecus(depuis);
    const spam = await client.listerMessagesIndesirables(depuis);
    messages = [...recus.messages, ...spam.messages];
  } catch (e) {
    return panne(e);
  }

  const aVoir = messages
    .filter((m) => !(m.messageId in traites) && estAdresseGoogle(m.fromAddress))
    .sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());
  const traiter = (m: MessageZoho): void => {
    traites[m.messageId] = m.receivedAt.toISOString();
  };
  const nonProuves: MessageZoho[] = [];
  const nonReconnus: MessageZoho[] = [];
  const erreurs: unknown[] = [];
  let authentiques = 0;
  let illisibles = 0;
  let alertes = 0;
  let enAttente = Math.max(0, aVoir.length - ENTETES_MAX_PAR_PASSAGE);

  for (const m of aVoir.slice(0, ENTETES_MAX_PAR_PASSAGE)) {
    let entetes: Awaited<ReturnType<typeof client.lireEntetes>>;
    try {
      entetes = await client.lireEntetes(m.folderId, m.messageId);
    } catch (e) {
      // Un message énorme ou supprimé entre-temps n'arrête pas les autres ; une panne, si.
      if (e instanceof ReponseTropGrosse || (e instanceof ErreurZohoMail && e.statut === 404)) {
        illisibles += 1;
        traiter(m);
        continue;
      }
      // Repris au passage suivant ; il ne doit pas cacher un vrai message arrivé après lui.
      erreurs.push(e);
      if (erreurs.length >= ERREURS_MAX_PAR_PASSAGE) break;
      continue;
    }
    if (provenance(entetes) !== "prouvee") {
      nonProuves.push(m);
      continue;
    }
    authentiques += 1;
    const classe = classer(m.subject, m.summary);
    if (
      classe === "inconnu" ||
      (classe !== "autre" && !estExpediteurSearchConsole(m.fromAddress))
    ) {
      nonReconnus.push(m);
      continue;
    }
    if (classe !== "autre") {
      const a = alerteMessage(classe, m, entetes["message-id"]?.[0]);
      // Autre copie d'un message déjà signalé : la base le sait, même si Redis est vide.
      if (!(a.cle in traites)) {
        if (!(await deps.alerter(a).catch(() => false))) {
          enAttente += 1;
          continue;
        }
        alertes += 1;
        traites[a.cle] = m.receivedAt.toISOString();
      }
    }
    traiter(m);
  }

  if (nonProuves.length > 0) {
    const parti = await deps.alerter(avisNonProuve(maintenant)).catch(() => false);
    if (parti) nonProuves.forEach(traiter);
    else enAttente += nonProuves.length;
  }
  if (nonReconnus.length > 0) {
    const parti = await deps.alerter(avisNonReconnu(nonReconnus[0]!)).catch(() => false);
    if (parti) nonReconnus.forEach(traiter);
    else enAttente += nonReconnus.length;
  }
  if (erreurs.length > 0) return panne(erreurs[0]);

  const ecrit = await ecrire({ dernierLe: maintenant.toISOString(), panneDepuis: null, traites });
  if (!ecrit) return { issue: "saute", motif: "ecriture_impossible" };
  return {
    issue: "fait",
    lus: messages.length,
    authentiques,
    nonProuves: nonProuves.length,
    illisibles,
    alertes,
    nonReconnus: nonReconnus.length,
    enAttente,
  };
}
