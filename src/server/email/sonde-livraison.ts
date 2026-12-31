// SONDE DE LIVRAISON QUOTIDIENNE — lot L4e (échanges console, 2026-12).
//
// Une fois par jour, le worker envoie un message de contrôle depuis notre chaîne d'envoi (ZeptoMail,
// par SMTP) vers `sonde-livraison@axion-ia.com` (boîte Zoho), puis lit ses en-têtes et rend un verdict :
//   · SPF, DKIM et DMARC passent-ils (`Authentication-Results`) ?
//   · le `Message-ID` que nous avons posé est-il arrivé intact (le relais ne le réécrit pas) ?
//   · notre `References` est-il gardé ? S'il l'est, les réponses restent rattachées même quand le
//     `Message-ID` est réécrit : simple information, pas d'alerte.
//   · combien de temps le message a-t-il mis ?
// Le verdict est affiché sur l'écran « E-mails envoyés » (carte « Sonde de livraison »).
//
// ── Un passage = une petite machine à états (état dans la table `settings`, aucune migration) ─
//   · rien en cours et pas de sonde aujourd'hui → ENVOI, état « en attente » ;
//   · en attente → cherche le message (jeton dans l'objet) dans la boîte ; trouvé → verdict ;
//     pas trouvé après `DELAI_MAX_MS` → verdict « non reçu » (alerte Sentry neutre).
//   Planifié à 06:17, 06:27, 06:37 et 06:52 UTC (`PATTERN_SONDE_LIVRAISON`).
//
// ── Jamais de donnée personnelle ───────────────────────────────────────────────────────────
// La seule adresse en jeu est celle de la sonde (constante). Aucune adresse, aucun objet de client
// n'est lu, écrit ou journalisé. La sonde est écartée de TOUS les autres relevés (voir le client Zoho).
//
// ── Éteinte par défaut ────────────────────────────────────────────────────────────────────
// `SONDE_LIVRAISON_ENABLED=true` (WORKER seulement). Sinon : aucune lecture de base, aucun appel réseau.
//
// ⚠️ Tourne dans le WORKER (tsx, hors Next) : ni `server-only`, ni `@/env`.

import { prisma } from "@/lib/prisma";
import type { Entetes } from "@/lib/commercial-application/reponse-entrante";
import { erreurNeutre, nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import {
  creerClientZohoMail,
  lireConfigZohoMail,
  type ClientZohoMail,
  type ClientZohoMailContact,
  type MessageZoho,
} from "@/server/zoho-mail/client";
import { ADRESSE_SONDE, sondeLivraisonAllumee } from "./sonde-livraison-adresse";
import {
  CLE_DERNIER,
  CLE_ETAT,
  lireDerniereSonde,
  lireValeur,
  type DerniereSonde,
  type ResultatAuth,
  type VerdictSonde,
} from "./sonde-livraison-etat";

export { ADRESSE_SONDE, CLE_DERNIER, CLE_ETAT, sondeLivraisonAllumee, lireDerniereSonde };
export type { DerniereSonde, ResultatAuth, VerdictSonde };

/** Au-delà, le message est déclaré « non reçu ». */
export const DELAI_MAX_MS = 30 * 60 * 1000;
/** Au-delà, un message arrivé est jugé lent (verdict non bon). */
export const DELAI_LENT_MS = 10 * 60 * 1000;
/** On cherche à partir de l'envoi, avec une marge pour l'écart d'horloge. */
const MARGE_RECHERCHE_MS = 5 * 60 * 1000;

export interface ContexteVerdict {
  /** `Message-ID` rendu par notre transporteur à l'envoi. */
  readonly messageIdEnvoye?: string | null;
  /** Identifiant posé par la sonde dans `References`. */
  readonly referenceEnvoyee?: string | null;
  readonly envoyeLe?: Date | null;
  readonly recuLe?: Date | null;
}

function formesMessageId(brut: string): string[] {
  const nu = brut.trim().replace(/^<+/, "").replace(/>+$/, "").trim().toLowerCase();
  return nu ? [nu] : [];
}

function lireAuth(texte: string, methode: "spf" | "dkim" | "dmarc"): ResultatAuth {
  const m = new RegExp(`\\b${methode}\\s*=\\s*([a-z]+)`, "i").exec(texte);
  if (!m?.[1]) return "absent";
  const v = m[1].toLowerCase();
  return v === "pass" ? "pass" : v === "fail" || v === "softfail" ? "fail" : "autre";
}

/**
 * Le verdict, PUR (aucune lecture, aucun effet). `entetes` : noms en minuscules (`normaliserEntetes`).
 * Sources : `authentication-results` (toutes ses occurrences), repli `received-spf` pour le SPF.
 */
export function verdictSonde(entetes: Entetes, contexte: ContexteVerdict = {}): VerdictSonde {
  const auth = (entetes["authentication-results"] ?? []).join(" ; ");
  let spf = lireAuth(auth, "spf");
  if (spf === "absent") {
    const recu = (entetes["received-spf"] ?? []).join(" ").trim().toLowerCase();
    if (recu) spf = recu.startsWith("pass") ? "pass" : recu.startsWith("fail") ? "fail" : "autre";
  }
  const dkim = lireAuth(auth, "dkim");
  const dmarc = lireAuth(auth, "dmarc");

  let messageIdIntact: boolean | null = null;
  const attendu = contexte.messageIdEnvoye ? formesMessageId(contexte.messageIdEnvoye) : [];
  const lus = (entetes["message-id"] ?? []).flatMap(formesMessageId);
  if (attendu.length > 0 && lus.length > 0) {
    messageIdIntact = attendu.some((a) => lus.includes(a));
  }

  let referencesGardees: boolean | null = null;
  const reference = contexte.referenceEnvoyee ? formesMessageId(contexte.referenceEnvoyee) : [];
  if (reference.length > 0) {
    const gardees = (entetes["references"] ?? [])
      .flatMap((v) => v.split(/[\s<>,]+/))
      .flatMap(formesMessageId);
    referencesGardees = reference.some((r) => gardees.includes(r));
  }

  const delaiMs =
    contexte.envoyeLe && contexte.recuLe
      ? Math.max(0, contexte.recuLe.getTime() - contexte.envoyeLe.getTime())
      : null;

  const problemes: string[] = [];
  const dit = { spf: "SPF", dkim: "DKIM", dmarc: "DMARC" } as const;
  for (const [cle, valeur] of [
    ["spf", spf],
    ["dkim", dkim],
    ["dmarc", dmarc],
  ] as const) {
    if (valeur !== "pass") {
      problemes.push(
        valeur === "absent"
          ? `${dit[cle]} : non lisible dans les en-têtes`
          : `${dit[cle]} : ${valeur === "fail" ? "échec" : "résultat inattendu"}`,
      );
    }
  }
  const informations: string[] = [];
  if (messageIdIntact === false && referencesGardees === true) {
    informations.push(
      "Message-ID réécrit par le relais, mais References est gardé : les réponses restent rattachées",
    );
  } else if (messageIdIntact === false) {
    problemes.push(
      referencesGardees === false
        ? "Message-ID réécrit par le relais, et References non gardé"
        : "Message-ID réécrit par le relais",
    );
  } else if (referencesGardees === false) {
    informations.push("References non gardé par le relais (le Message-ID n'est pas réécrit)");
  }
  if (delaiMs !== null && delaiMs > DELAI_LENT_MS) {
    problemes.push(`acheminement lent (${Math.round(delaiMs / 60000)} min)`);
  }

  return {
    ok: problemes.length === 0,
    spf,
    dkim,
    dmarc,
    messageIdIntact,
    referencesGardees,
    delaiMs,
    problemes,
    informations,
  };
}

// ── État et dernier résultat ────────────────────────────────────────────────────────────────

interface EtatEnAttente {
  readonly jour: string;
  readonly envoyeLe: string;
  readonly messageId: string;
  readonly jeton: string;
  /** Absent d'un message parti avant que la sonde ne pose `References`. */
  readonly references?: string;
}

const jourUtc = (d: Date): string => d.toISOString().slice(0, 10);

async function ecrireValeur(cle: string, value: object, description: string): Promise<void> {
  // Aller-retour JSON : la valeur est du JSON pur (aucune date, aucun `undefined`).
  const json = JSON.parse(JSON.stringify(value));
  await prisma.setting.upsert({
    where: { key: cle },
    create: { key: cle, value: json, description },
    update: { value: json },
  });
}

function lireEtat(v: Record<string, unknown> | null): EtatEnAttente | null {
  if (!v) return null;
  const { jour, envoyeLe, messageId, jeton, references } = v;
  return typeof jour === "string" &&
    typeof envoyeLe === "string" &&
    typeof messageId === "string" &&
    typeof jeton === "string"
    ? {
        jour,
        envoyeLe,
        messageId,
        jeton,
        ...(typeof references === "string" ? { references } : {}),
      }
    : null;
}

// ── Le passage ──────────────────────────────────────────────────────────────────────────────

export type ActionSonde =
  | "eteint"
  | "build"
  | "config-absente"
  | "rien"
  | "envoyee"
  | "envoi-echec"
  | "en-attente"
  | "verdict-ok"
  | "verdict-a-corriger"
  | "non-recu"
  | "trop-tard"
  | "erreur"
  | "table-absente";

export interface CompteRenduSonde {
  readonly action: ActionSonde;
}

/** Ce que la sonde appelle : la réception et les indésirables (pas la lecture du contenu). */
export type ClientSonde = ClientZohoMail &
  Pick<ClientZohoMailContact, "listerMessagesIndesirables">;

export interface OptionsSonde {
  readonly maintenant?: Date;
  readonly client?: ClientSonde;
  /** Envoi du message de contrôle (doublure des tests). */
  readonly envoyer?: (p: {
    to: string;
    subject: string;
    html: string;
    text: string;
    references: string;
  }) => Promise<{ messageId: string }>;
}

let eteintDit = false;
let configAbsenteDite = false;
/** Pour les tests : les journaux « dits une fois » redeviennent disponibles. */
export function reinitialiserJournauxSonde(): void {
  eteintDit = false;
  configAbsenteDite = false;
}

/** Au-delà de 06:40 UTC, un envoi ne pourrait plus être relu le jour même (dernière lecture 06:52). */
const MINUTE_LIMITE_ENVOI = 6 * 60 + 40;

function alerter(texte: string): void {
  captureWorkerError(
    "apporteur-crons",
    "apporteur-crons",
    undefined,
    new Error(`[sonde-livraison] ${texte}`),
  );
}

export async function passerSondeLivraison(opts: OptionsSonde = {}): Promise<CompteRenduSonde> {
  if (!sondeLivraisonAllumee()) {
    if (!eteintDit) {
      eteintDit = true;
      console.warn(
        "[sonde-livraison] interrupteur éteint (SONDE_LIVRAISON_ENABLED ≠ true) : aucune sonde.",
      );
    }
    return { action: "eteint" };
  }
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return { action: "build" };

  // Sans configuration Zoho, la sonde ne pourrait jamais relire son message : on n'envoie rien.
  let client = opts.client;
  if (!client) {
    const config = lireConfigZohoMail();
    if (!config) {
      if (!configAbsenteDite) {
        configAbsenteDite = true;
        console.warn("[sonde-livraison] variables ZOHO_MAIL_* absentes du worker : aucune sonde.");
      }
      return { action: "config-absente" };
    }
    // `inclureSonde` : seule la sonde retrouve son propre message ; les relevés l'écartent.
    client = creerClientZohoMail(config, fetch, { inclureSonde: true });
  }

  const maintenant = opts.maintenant ?? new Date();
  try {
    const enAttente = lireEtat(await lireValeur(CLE_ETAT));
    if (enAttente) {
      const perimee = enAttente.jour !== jourUtc(maintenant);
      const r = await chercher(enAttente, maintenant, client, perimee);
      // Un état de la veille est conclu (à sa date), puis la sonde du jour part dans le même passage.
      if (!perimee) return r;
    }

    const dernier = await lireDerniereSonde();
    if (dernier?.jour === jourUtc(maintenant)) return { action: "rien" };
    return await envoyer(maintenant, opts);
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code === "P2021") return { action: "table-absente" };
    // Jamais le message brut : un refus du relais peut citer une adresse.
    console.error(`[sonde-livraison] passage en échec : ${nomErreurNeutre(e)}`);
    captureWorkerError(
      "apporteur-crons",
      "apporteur-crons",
      undefined,
      erreurNeutre(e, "sonde-livraison"),
    );
    return { action: "erreur" };
  }
}

async function envoyer(maintenant: Date, opts: OptionsSonde): Promise<CompteRenduSonde> {
  if (maintenant.getUTCHours() * 60 + maintenant.getUTCMinutes() > MINUTE_LIMITE_ENVOI) {
    return { action: "trop-tard" };
  }
  const jeton = `${jourUtc(maintenant).replaceAll("-", "")}-${Math.random().toString(36).slice(2, 8)}`;
  const references = `<sonde-${jeton}@axion-ia.com>`;
  // État PROVISOIRE avant l'envoi : si l'envoi réussit mais que l'écriture suivante échoue, le passage
  // suivant retrouve le jeton et cherche le message au lieu d'en renvoyer un autre.
  await ecrireValeur(
    CLE_ETAT,
    {
      jour: jourUtc(maintenant),
      envoyeLe: maintenant.toISOString(),
      messageId: "",
      jeton,
      references,
    },
    "Sonde de livraison : envoi en cours, en attente de lecture.",
  );
  const envoi =
    opts.envoyer ??
    (async (p) => {
      const { sendEmail } = await import("@/lib/email/client");
      return sendEmail(p);
    });
  let messageId: string;
  try {
    ({ messageId } = await envoi({
      to: ADRESSE_SONDE,
      references,
      subject: `Sonde de livraison Axion-IA.com ${jeton}`,
      text: "Message de contrôle automatique de la chaîne d'envoi. Aucune action n'est attendue.",
      html: "<p>Message de contrôle automatique de la chaîne d'envoi. Aucune action n'est attendue.</p>",
    }));
  } catch (e) {
    console.error(`[sonde-livraison] envoi impossible : ${nomErreurNeutre(e)}`);
    await conclure(jourUtc(maintenant), maintenant, "envoi-echec", null);
    alerter(`envoi impossible (${nomErreurNeutre(e)})`);
    return { action: "envoi-echec" };
  }
  // Une erreur d'écriture ici n'est PAS un envoi refusé : elle remonte au passage (action « erreur »).
  await ecrireValeur(
    CLE_ETAT,
    { jour: jourUtc(maintenant), envoyeLe: maintenant.toISOString(), messageId, jeton, references },
    "Sonde de livraison : message de contrôle envoyé, en attente de lecture.",
  );
  return { action: "envoyee" };
}

/** `jour` : le jour de l'ENVOI (pas celui de la conclusion). */
async function conclure(
  jour: string,
  maintenant: Date,
  etat: DerniereSonde["etat"],
  verdict: VerdictSonde | null,
): Promise<void> {
  await ecrireValeur(
    CLE_DERNIER,
    { jour, finLe: maintenant.toISOString(), etat, verdict },
    "Sonde de livraison : dernier résultat (affiché sur l'écran des e-mails envoyés).",
  );
  await viderEtat();
}

/** Neutralise l'état « en attente » (valeur vide, ligne gardée) : `lireEtat` la lit comme « rien en cours ». */
async function viderEtat(): Promise<void> {
  await ecrireValeur(CLE_ETAT, { vide: true }, "Sonde de livraison : aucun message en attente.");
}

async function chercher(
  attente: EtatEnAttente,
  maintenant: Date,
  client: ClientSonde,
  perimee: boolean,
): Promise<CompteRenduSonde> {
  const envoyeLe = new Date(attente.envoyeLe);

  let trouve: MessageZoho | undefined;
  let enIndesirables = false;
  let lectureComplete = false;
  try {
    const depuis = new Date(envoyeLe.getTime() - MARGE_RECHERCHE_MS);
    const liste = await client.listerMessagesRecus(depuis);
    trouve = liste.messages.find((m) => m.subject.includes(attente.jeton));
    lectureComplete = liste.complet;
    // Pas dans la boîte de réception : il a peut-être été classé en indésirables.
    if (!trouve) {
      const spam = await client.listerMessagesIndesirables(depuis);
      trouve = spam.messages.find((m) => m.subject.includes(attente.jeton));
      enIndesirables = trouve !== undefined;
      lectureComplete = liste.complet && spam.complet;
    }
  } catch (e) {
    lectureComplete = false;
    console.warn(`[sonde-livraison] boîte illisible (${nomErreurNeutre(e)}) — repris au suivant.`);
  }

  if (trouve) {
    let entetes: Entetes | null = null;
    try {
      entetes = await client.lireEntetes(trouve.folderId, trouve.messageId);
    } catch (e) {
      console.warn(
        `[sonde-livraison] en-têtes illisibles (${nomErreurNeutre(e)}) — repris au suivant.`,
      );
    }
    if (!entetes) {
      if (perimee) {
        // État de la veille dont la lecture échoue : on l'abandonne pour ne pas bloquer la sonde du jour.
        await viderEtat();
        console.warn("[sonde-livraison] sonde de la veille abandonnée (en-têtes illisibles).");
      }
      return { action: "en-attente" };
    }
    const brut = verdictSonde(entetes, {
      messageIdEnvoye: attente.messageId,
      referenceEnvoyee: attente.references ?? null,
      envoyeLe,
      recuLe: trouve.receivedAt,
    });
    const verdict: VerdictSonde = enIndesirables
      ? { ...brut, ok: false, problemes: [...brut.problemes, "arrivé en indésirables"] }
      : brut;
    await conclure(attente.jour, maintenant, "recu", verdict);
    if (!verdict.ok) {
      alerter(`verdict à corriger : ${verdict.problemes.join(" ; ")}`);
      return { action: "verdict-a-corriger" };
    }
    return { action: "verdict-ok" };
  }

  const tropAttendu = maintenant.getTime() - envoyeLe.getTime() > DELAI_MAX_MS || perimee;
  // « Non reçu » ne se dit que sur une lecture réussie ET complète : une boîte illisible n'est pas une preuve.
  if (tropAttendu && lectureComplete) {
    await conclure(attente.jour, maintenant, "non-recu", null);
    alerter("message de contrôle non reçu dans les 30 minutes");
    return { action: "non-recu" };
  }
  if (perimee) {
    // État de la veille et boîte illisible : on l'abandonne sans verdict pour ne pas bloquer le jour.
    await viderEtat();
    console.warn("[sonde-livraison] sonde de la veille abandonnée (boîte illisible).");
  }
  return { action: "en-attente" };
}
