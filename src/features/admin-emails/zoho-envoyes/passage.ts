// E-MAILS ÉCRITS À LA MAIN DANS ZOHO → HISTORIQUE DES FICHES — le passage (2026-12).
//
// Décision de Will (03/12/2026) : un e-mail écrit à la main dans la boîte Zoho
// contact@axion-ia.com (ou un alias) à une personne que le site connaît doit apparaître tout seul
// dans l'« Historique des e-mails » de sa fiche. Conception : docs/conception/
// ZOHO-ENVOYES-HISTORIQUE-FICHES.md.
//
// ── Ce que fait un passage (toutes les 15 minutes, file `apporteur-crons`) ─
//   1. lit le dossier « Envoyés » depuis le curseur moins 2 h (premier passage : 30 jours) ;
//   2. ne garde que les destinataires CONNUS du site (par empreinte) ;
//   3. pour ces messages seulement, lit les en-têtes (réponse automatique ? `Message-ID` déjà
//      journalisé par le site ?) ;
//   4. enregistre dans `emails_zoho_envoyes` (idempotent : clé unique message × destinataire) ;
//   5. avance le curseur, seulement si tout s'est bien passé.
//
// ── Ce qu'il ne fait JAMAIS (verrouillé par test) ─────────────────────────
//   · écrire dans `email_logs` ou `emails_manuels` (lecture seule) ;
//   · enfiler un e-mail, arrêter une relance : on AFFICHE, on n'agit pas ;
//   · écrire une adresse, un objet ou un extrait dans les journaux ou Sentry ;
//   · lire autre chose que le compte déjà configuré (`ZOHO_MAIL_*`).
//
// ── Éteint par défaut ─────────────────────────────────────────────────────
// `ZOHO_ENVOYES_SYNC=true` (WORKER seulement) l'allume. Sinon : rien, aucun appel réseau.
//
// ⚠️ Tourne dans le WORKER (tsx, hors Next) : ni `server-only`, ni `@/env`.

import { prisma } from "@/lib/prisma";
import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import {
  adresseExpediteur,
  estReponseAutomatique,
  estTableAbsente,
  extraitCourt,
  objetEnregistre,
  type Entetes,
} from "@/lib/commercial-application/reponse-entrante";
import { extraireDestinataires } from "@/lib/zoho-mail/destinataires";
import {
  creerClientZohoMail,
  lireConfigZohoMail,
  type ClientZohoMailEnvoyes,
  type MessageZoho,
} from "@/server/zoho-mail/client";
import { erreurNeutre, nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import { empreintesConnues } from "./personnes-connues";

/** Clé du curseur dans la table `settings`. */
export const CLE_CURSEUR = "zoho.envoyes.curseur";
/** Recouvrement de sécurité entre deux passages. */
export const CHEVAUCHEMENT_MS = 2 * 60 * 60 * 1000;
/** Premier passage (aucun curseur) : jusqu'où remonter — l'e-mail du 03/12 doit apparaître. */
export const RATTRAPAGE_INITIAL_MS = 30 * 24 * 60 * 60 * 1000;

export function interrupteurAllume(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["ZOHO_ENVOYES_SYNC"]?.trim() === "true";
}

export interface CompteRenduEnvoyes {
  readonly suspendu?: "eteint" | "build" | "config-absente" | "table-absente" | "zoho-injoignable";
  /** Messages lus dans la fenêtre. */
  readonly lus: number;
  /** Messages dont au moins un destinataire est connu. */
  readonly rattaches: number;
  /** Lignes enregistrées (nouvelles). */
  readonly enregistres: number;
  readonly erreurs: number;
  readonly tronque?: true;
}

let eteintDit = false;
let configAbsenteDite = false;
/** Pour les tests : les journaux « dits une fois » redeviennent disponibles. */
export function reinitialiserJournaux(): void {
  eteintDit = false;
  configAbsenteDite = false;
}

function vide(suspendu?: CompteRenduEnvoyes["suspendu"], erreurs = 0): CompteRenduEnvoyes {
  return { ...(suspendu ? { suspendu } : {}), lus: 0, rattaches: 0, enregistres: 0, erreurs };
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
        "Relevé des e-mails écrits à la main dans Zoho (dossier Envoyés) : début du prochain passage.",
    },
    update: { value },
  });
}

/** Un message gardé : ses destinataires connus, avec leur empreinte. */
interface Garde {
  readonly message: MessageZoho;
  readonly destinataires: ReadonlyArray<{ empreinte: string; champ: "to" | "cc" }>;
}

/** Le `Message-ID` est-il déjà dans l'historique par le site ? (LECTURE SEULE des deux journaux.) */
async function dejaJournalise(internetMessageId: string): Promise<boolean> {
  const [manuel, journal] = await Promise.all([
    prisma.emailManuel.findFirst({ where: { messageId: internetMessageId }, select: { id: true } }),
    prisma.emailLog.findFirst({
      where: { providerMessageId: internetMessageId },
      select: { id: true },
    }),
  ]);
  return !!manuel || !!journal;
}

export async function passerEnvoyesZoho(
  opts: { maintenant?: Date; client?: ClientZohoMailEnvoyes } = {},
): Promise<CompteRenduEnvoyes> {
  if (!interrupteurAllume()) {
    if (!eteintDit) {
      eteintDit = true;
      console.warn(
        "[zoho-envoyes] interrupteur éteint (ZOHO_ENVOYES_SYNC ≠ true) : le dossier « Envoyés » n'est pas relevé.",
      );
    }
    return vide("eteint");
  }
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return vide("build");

  let client = opts.client;
  if (!client) {
    const config = lireConfigZohoMail();
    if (!config) {
      if (!configAbsenteDite) {
        configAbsenteDite = true;
        console.warn(
          "[zoho-envoyes] variables ZOHO_MAIL_* absentes de l'environnement du worker : rien n'est relevé.",
        );
      }
      return vide("config-absente");
    }
    client = creerClientZohoMail(config);
  }

  const debut = opts.maintenant ?? new Date();
  const curseur = await lireCurseur();
  const depuis = new Date(
    curseur ? curseur.getTime() - CHEVAUCHEMENT_MS : debut.getTime() - RATTRAPAGE_INITIAL_MS,
  );

  let liste: Awaited<ReturnType<ClientZohoMailEnvoyes["listerMessagesEnvoyes"]>>;
  try {
    liste = await client.listerMessagesEnvoyes(depuis);
  } catch (e) {
    // Jamais le message brut de Zoho : il peut citer une adresse.
    console.warn(
      `[zoho-envoyes] dossier Envoyés illisible (${nomErreurNeutre(e)}) — repris au suivant.`,
    );
    return vide("zoho-injoignable", 1);
  }

  let erreurs = 0;
  let enregistres = 0;
  let gardes: Garde[] = [];
  try {
    // 1. Destinataires de chaque message, empreintes, puis UNE requête de rapprochement.
    const analyses = liste.messages.map((message) => ({
      message,
      destinataires: extraireDestinataires(message.toAddress, message.ccAddress).flatMap((d) => {
        const empreinte = hashEmailForLookup(d.adresse);
        return empreinte ? [{ adresse: d.adresse, empreinte, champ: d.champ }] : [];
      }),
    }));
    const adressesParEmpreinte = new Map<string, string>();
    for (const a of analyses)
      for (const d of a.destinataires) adressesParEmpreinte.set(d.empreinte, d.adresse);
    const connues = await empreintesConnues([...adressesParEmpreinte.keys()], adressesParEmpreinte);
    gardes = analyses
      .map((a) => ({
        message: a.message,
        destinataires: a.destinataires
          .filter((d) => connues.has(d.empreinte))
          .map((d) => ({ empreinte: d.empreinte, champ: d.champ })),
      }))
      .filter((g) => g.destinataires.length > 0);

    // 2. En-têtes des seuls messages gardés, puis écriture.
    const lignes: Array<{
      zohoMessageId: string;
      zohoFolderId: string | null;
      zohoAccountId: string | null;
      destinataireHash: string;
      champ: string;
      expediteur: string;
      envoyeLe: Date;
      objet: string;
      extraitChiffre: string | null;
      internetMessageId: string | null;
    }> = [];
    for (const g of gardes) {
      const m = g.message;
      let entetes: Entetes | null = null;
      try {
        entetes = await client.lireEntetes(m.folderId, m.messageId);
      } catch {
        entetes = null; // on enregistre quand même, sans `internetMessageId`
      }
      const objet = objetEnregistre(m.subject);
      if (estReponseAutomatique({ entetes, objet })) continue;
      const internetMessageId = entetes?.["message-id"]?.[0]?.trim().slice(0, 500) || null;
      if (internetMessageId && (await dejaJournalise(internetMessageId))) continue;
      const extrait = extraitCourt(m.summary);
      for (const d of g.destinataires) {
        lignes.push({
          zohoMessageId: m.messageId,
          zohoFolderId: m.folderId || null,
          zohoAccountId: m.accountId ?? null,
          destinataireHash: d.empreinte,
          champ: d.champ,
          expediteur: (adresseExpediteur(m.fromAddress) ?? m.fromAddress).slice(0, 320),
          envoyeLe: m.receivedAt,
          objet,
          extraitChiffre: extrait ? encryptPii(extrait) : null,
          internetMessageId,
        });
      }
    }
    if (lignes.length > 0) {
      // La clé unique (message × destinataire) fait l'idempotence : le recouvrement de 2 h est gratuit.
      const r = await prisma.emailZohoEnvoye.createMany({ data: lignes, skipDuplicates: true });
      enregistres = r.count;
    }
  } catch (e) {
    if (estTableAbsente(e)) {
      console.warn(
        "[zoho-envoyes] table absente (migration pas encore jouée par l'app) : passage reporté.",
      );
      return { ...vide("table-absente"), lus: liste.messages.length };
    }
    erreurs += 1;
    console.error(`[zoho-envoyes] passage en échec : ${nomErreurNeutre(e)}`);
    captureWorkerError(
      "apporteur-crons",
      "apporteur-crons",
      undefined,
      erreurNeutre(e, "zoho-envoyes"),
    );
  }

  // Le curseur n'avance que sur un passage SANS erreur.
  if (erreurs === 0) {
    try {
      await ecrireCurseur(debut);
    } catch (e) {
      console.warn(`[zoho-envoyes] curseur non enregistré (${nomErreurNeutre(e)}).`);
    }
  }
  if (!liste.complet) {
    console.warn(
      "[zoho-envoyes] fenêtre tronquée : les messages les plus anciens n'ont pas été lus.",
    );
  }

  return {
    lus: liste.messages.length,
    rattaches: gardes.length,
    enregistres,
    erreurs,
    ...(liste.complet ? {} : { tronque: true as const }),
  };
}
