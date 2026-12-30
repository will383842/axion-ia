// Messages REÇUS d'un apporteur, tracés sur sa fiche (2026-11-27).
//
// Deux sources, une seule table (`apporteur_messages_recus`) :
//   · `email`        — un e-mail relevé dans la boîte Zoho dont l'expéditeur a l'adresse d'une
//                      fiche apporteur, QUEL QUE SOIT l'état du dossier (le relevé des réponses à
//                      l'invitation, `reponses-entrantes-apporteur.ts`, l'appelle à chaque passage) ;
//   · `demande_aide` — une demande envoyée depuis l'espace de l'apporteur (`demande-aide.ts`).
//
// Idempotent par identifiant de message Zoho (index unique). Table absente (fenêtre app/worker) :
// le relevé le sait (`tableAbsente`) et ne fait pas avancer son curseur.

import { prisma } from "@/lib/prisma";
import { decryptPii, encryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import {
  adresseExpediteur,
  estReponseAutomatique,
  estTableAbsente,
  extraitCourt,
  objetEnregistre,
  type Entetes,
} from "@/lib/commercial-application/reponse-entrante";
import type { ClientZohoMail, MessageZoho } from "@/server/zoho-mail/client";
import { LIBELLE_SUJET_CONTESTATION } from "./demande-aide-textes";
import { nomErreurNeutre } from "./nom-erreur-neutre";

export const SOURCE_EMAIL = "email";
export const SOURCE_DEMANDE_AIDE = "demande_aide";
/** Nombre de messages montrés sur la fiche. */
export const MESSAGES_MAX = 50;

export interface CompteRenduMessagesApporteurs {
  readonly enregistres: number;
  readonly dejaConnus: number;
  readonly erreurs: number;
  readonly tableAbsente: boolean;
}

/**
 * Enregistre, pour chaque message dont l'expéditeur est un apporteur connu (adresse comparée par
 * empreinte, donc insensible à la casse), une ligne rattachée à sa fiche. Adresse inconnue : ignoré.
 * Ne lève jamais : une panne est comptée dans `erreurs`.
 */
export async function enregistrerMessagesApporteurs(
  messages: readonly MessageZoho[],
  client: Pick<ClientZohoMail, "lireEntetes">,
): Promise<CompteRenduMessagesApporteurs> {
  const compte = { enregistres: 0, dejaConnus: 0, erreurs: 0, tableAbsente: false };
  const parEmpreinte = new Map<string, MessageZoho[]>();
  for (const m of messages) {
    const adresse = adresseExpediteur(m.fromAddress);
    const empreinte = adresse ? hashEmailForLookup(adresse) : null;
    if (!empreinte) continue;
    parEmpreinte.set(empreinte, [...(parEmpreinte.get(empreinte) ?? []), m]);
  }
  if (parEmpreinte.size === 0) return compte;

  try {
    const apporteurs = await prisma.apporteurReseau.findMany({
      where: { emailHash: { in: [...parEmpreinte.keys()] } },
      select: { id: true, emailHash: true },
    });
    if (apporteurs.length === 0) return compte;
    const idParEmpreinte = new Map(apporteurs.map((a) => [a.emailHash, a.id]));
    const aTraiter = [...parEmpreinte].flatMap(([empreinte, liste]) =>
      idParEmpreinte.has(empreinte)
        ? liste.map((message) => ({
            message,
            empreinte,
            apporteurId: idParEmpreinte.get(empreinte)!,
          }))
        : [],
    );
    const deja = await prisma.apporteurMessageRecu.findMany({
      where: { zohoMessageId: { in: aTraiter.map((x) => x.message.messageId) } },
      select: { zohoMessageId: true },
    });
    const connus = new Set(deja.map((d) => d.zohoMessageId));

    for (const { message: m, empreinte, apporteurId } of aTraiter) {
      if (connus.has(m.messageId)) {
        compte.dejaConnus += 1;
        continue;
      }
      let entetes: Entetes | null = null;
      try {
        entetes = await client.lireEntetes(m.folderId, m.messageId);
      } catch {
        entetes = null; // l'objet seul décidera
      }
      const objet = objetEnregistre(m.subject);
      const extrait = extraitCourt(m.summary);
      try {
        await prisma.apporteurMessageRecu.create({
          data: {
            apporteurId,
            source: SOURCE_EMAIL,
            receivedAt: m.receivedAt,
            fromEmailHash: empreinte,
            subject: objet,
            excerpt: extrait ? encryptPii(extrait) : null,
            zohoMessageId: m.messageId,
            zohoFolderId: m.folderId || null,
            internetMessageId: entetes?.["message-id"]?.[0]?.trim().slice(0, 500) || null,
            auto: estReponseAutomatique({ entetes, objet }),
          },
          select: { id: true },
        });
        compte.enregistres += 1;
      } catch (e) {
        if ((e as { code?: unknown } | null)?.code === "P2002") {
          compte.dejaConnus += 1; // un autre passage l'a écrit entre-temps
          continue;
        }
        if (estTableAbsente(e)) throw e;
        compte.erreurs += 1;
        console.error("[messages-apporteurs] message non enregistré :", nomErreurNeutre(e));
      }
    }
  } catch (e) {
    if (estTableAbsente(e)) {
      console.warn(
        "[messages-apporteurs] table absente (migration pas encore jouée par l'app) : passage reporté.",
      );
      return { ...compte, tableAbsente: true };
    }
    compte.erreurs += 1;
    console.error("[messages-apporteurs] relevé impossible :", nomErreurNeutre(e));
  }
  return compte;
}

/**
 * Enregistre une demande d'aide de l'espace apporteur. `message` doit être DÉJÀ assaini (sans IBAN).
 * Ne lève jamais (la demande a déjà été transmise à l'équipe) : rend `false` en cas d'échec.
 */
export async function enregistrerDemandeAide(args: {
  apporteurId: string;
  sujet: string;
  message: string;
  maintenant?: Date;
}): Promise<boolean> {
  try {
    await prisma.apporteurMessageRecu.create({
      data: {
        apporteurId: args.apporteurId,
        source: SOURCE_DEMANDE_AIDE,
        receivedAt: args.maintenant ?? new Date(),
        subject: objetEnregistre(`Demande d'aide : ${args.sujet}`),
        excerpt: args.message ? encryptPii(args.message) : null,
      },
      select: { id: true },
    });
    return true;
  } catch {
    return false;
  }
}

export interface MessageRecuApporteur {
  readonly id: string;
  readonly source: "email" | "demande_aide";
  readonly recuLe: Date;
  readonly objet: string;
  /** Extrait déchiffré ; `null` s'il n'y en a pas ou s'il est illisible. */
  readonly extrait: string | null;
  readonly automatique: boolean;
  /** Date du clic « Répondu » ; `null` tant que personne ne l'a fait. */
  readonly traiteLe: Date | null;
}

/** Les plus récents d'abord, `MESSAGES_MAX` au plus. Table absente : liste vide. */
export async function lireMessagesRecus(apporteurId: string): Promise<MessageRecuApporteur[]> {
  let lignes;
  try {
    lignes = await prisma.apporteurMessageRecu.findMany({
      where: { apporteurId },
      orderBy: { receivedAt: "desc" },
      take: MESSAGES_MAX,
      select: {
        id: true,
        source: true,
        receivedAt: true,
        subject: true,
        excerpt: true,
        auto: true,
        traiteAt: true,
      },
    });
  } catch (e) {
    if (estTableAbsente(e)) return [];
    throw e;
  }
  return lignes.map((l) => {
    let extrait: string | null = null;
    try {
      extrait = l.excerpt ? decryptPii(l.excerpt) : null;
      if (extrait === PII_DECRYPT_PLACEHOLDER) extrait = null;
    } catch {
      extrait = null;
    }
    return {
      id: l.id,
      source: l.source === SOURCE_DEMANDE_AIDE ? SOURCE_DEMANDE_AIDE : SOURCE_EMAIL,
      recuLe: l.receivedAt,
      objet: l.subject,
      extrait,
      automatique: l.auto,
      traiteLe: l.traiteAt ?? null,
    };
  });
}

/**
 * Borne FIXE de la ligne « Messages sans réponse » d'« À traiter » : mise en service du suivi des
 * réponses. Avant cette date, rien ne disait si l'on avait répondu ; après, rien ne s'efface seul.
 */
export const DEPUIS_MESSAGES_A_TRAITER = new Date("2026-12-22T00:00:00+01:00");
/** Réponse motivée à une contestation due sous 30 jours : la ligne alerte dès 20. */
export const JOURS_ALERTE_CONTESTATION = 20;

/** Une contestation : le sujet dédié de la page Aide. Comptée dans SA ligne, pas deux fois. */
const CONTESTATION = {
  source: SOURCE_DEMANDE_AIDE,
  subject: objetEnregistre(`Demande d'aide : ${LIBELLE_SUJET_CONTESTATION}`),
};

/** Messages sans réponse, écrits par une personne, hors contestations ; le plus ancien d'abord. */
export async function lireMessagesSansReponse() {
  return prisma.apporteurMessageRecu.findMany({
    where: {
      traiteAt: null,
      auto: false,
      receivedAt: { gte: DEPUIS_MESSAGES_A_TRAITER },
      NOT: CONTESTATION,
    },
    orderBy: { receivedAt: "asc" },
    select: { apporteurId: true, receivedAt: true },
  });
}

/** Contestations (sujet dédié de la page Aide) sans réponse, quelle que soit leur ancienneté. */
export async function lireContestationsSansReponse() {
  return prisma.apporteurMessageRecu.findMany({
    where: { traiteAt: null, ...CONTESTATION },
    orderBy: { receivedAt: "asc" },
    select: { apporteurId: true, receivedAt: true },
  });
}

/** Valeurs de `traite_mode` ; NULL = moyen non noté. */
export const MODES_REPONSE = ["email", "telephone", "sans_reponse_a_donner"] as const;
export type ModeReponse = (typeof MODES_REPONSE)[number];

export function lireModeReponse(v: unknown): ModeReponse | null {
  return MODES_REPONSE.find((m) => m === v) ?? null;
}

/**
 * Pose « répondu » une seule fois, avec son moyen s'il est connu. Rend `false` si rien n'a été changé.
 * « Sans réponse à donner » ne s'applique jamais à une contestation : sa réponse motivée est due.
 */
export async function marquerMessageRepondu(
  id: string,
  adminId: string | null,
  maintenant: Date = new Date(),
  mode: ModeReponse | null = null,
): Promise<boolean> {
  const r = await prisma.apporteurMessageRecu.updateMany({
    where: {
      id,
      traiteAt: null,
      ...(mode === "sans_reponse_a_donner" ? { NOT: CONTESTATION } : {}),
    },
    data: { traiteAt: maintenant, traitePar: adminId, ...(mode ? { traiteMode: mode } : {}) },
  });
  return r.count > 0;
}

/** Une ligne de la page « Messages » de la console (toutes les fiches). */
export interface MessageDeLaPage {
  readonly id: string;
  readonly apporteurId: string;
  /** Prénom et nom ; `null` quand la fiche n'existe plus. */
  readonly nom: string | null;
  readonly source: "email" | "demande_aide";
  readonly recuLe: Date;
  readonly objet: string;
  readonly extrait: string | null;
  readonly contestation: boolean;
  readonly traiteLe: Date | null;
  /** Moyen de la réponse ; `null` s'il n'a pas été noté. */
  readonly mode: ModeReponse | null;
}

/** Réponse motivée à une contestation : due sous 30 jours. */
export const JOURS_REPONSE_CONTESTATION = 30;

/** Nombre de messages au plus dans chaque liste de la page. */
export const MESSAGES_PAGE_MAX = 100;

/**
 * Page « Messages » : les messages écrits par une personne (jamais les réponses automatiques), de
 * toutes les fiches. Sans réponse notée : les contestations d'abord (délai de 30 jours), la plus ancienne en
 * tête, puis les plus récents ; `MESSAGES_PAGE_MAX` au plus de chaque sorte, pour qu'aucune ne soit masquée ;
 * répondus : les derniers marqués d'abord. Les comptes portent sur tout, pas seulement les lignes lues.
 */
export async function lireMessagesDeLaPage(repondus: boolean): Promise<{
  lignes: MessageDeLaPage[];
  aRepondre: number;
  repondus: number;
}> {
  const sansReponse = { auto: false, traiteAt: null };
  const avecReponse = { auto: false, traiteAt: { not: null } };
  const select = {
    id: true,
    apporteurId: true,
    source: true,
    receivedAt: true,
    subject: true,
    excerpt: true,
    traiteAt: true,
    traiteMode: true,
  } as const;
  const [contestations, autres, nbSans, nbAvec] = await Promise.all([
    repondus
      ? []
      : prisma.apporteurMessageRecu.findMany({
          where: { ...sansReponse, ...CONTESTATION },
          orderBy: { receivedAt: "asc" },
          take: MESSAGES_PAGE_MAX,
          select,
        }),
    prisma.apporteurMessageRecu.findMany({
      where: repondus ? avecReponse : { ...sansReponse, NOT: CONTESTATION },
      orderBy: repondus ? { traiteAt: "desc" } : { receivedAt: "desc" },
      take: MESSAGES_PAGE_MAX,
      select,
    }),
    prisma.apporteurMessageRecu.count({ where: sansReponse }),
    prisma.apporteurMessageRecu.count({ where: avecReponse }),
  ]);
  const lues = [...contestations, ...autres];
  const fiches = lues.length
    ? await prisma.apporteurReseau.findMany({
        where: { id: { in: [...new Set(lues.map((l) => l.apporteurId))] } },
        select: { id: true, prenom: true, nom: true },
      })
    : [];
  const noms = new Map(
    fiches.map((f) => [
      f.id,
      `${decryptPii(f.prenom) ?? ""} ${decryptPii(f.nom) ?? ""}`.trim() || "(sans nom)",
    ]),
  );
  return {
    aRepondre: nbSans,
    repondus: nbAvec,
    lignes: lues.map((l) => {
      let extrait: string | null = null;
      try {
        extrait = l.excerpt ? decryptPii(l.excerpt) : null;
        if (extrait === PII_DECRYPT_PLACEHOLDER) extrait = null;
      } catch {
        extrait = null;
      }
      return {
        id: l.id,
        apporteurId: l.apporteurId,
        nom: noms.get(l.apporteurId) ?? null,
        source: l.source === SOURCE_DEMANDE_AIDE ? SOURCE_DEMANDE_AIDE : SOURCE_EMAIL,
        recuLe: l.receivedAt,
        objet: l.subject,
        extrait,
        contestation: l.source === CONTESTATION.source && l.subject === CONTESTATION.subject,
        traiteLe: l.traiteAt ?? null,
        mode: lireModeReponse(l.traiteMode),
      };
    }),
  };
}
