// LE FIL DE LA CONVERSATION d'une demande du site (lot L5b, 2026-12).
//
// Ce que Will lisait avant : une fiche avec le message d'origine, un bloc « réponses envoyées »,
// et rien de ce que la personne répondait (il lisait Zoho). Le fil réunit, DANS L'ORDRE, tout ce
// qui s'est écrit sur la demande : son message, l'accusé de réception et les autres envois
// automatiques, nos réponses de la console, ce qu'on a écrit à la main dans Zoho, et ses réponses.
//
// ── Deux étages ───────────────────────────────────────────────────────────
//   · `fusionnerFil` — fonction PURE : ordre, dédoublonnage, « Reçue » prouvée, source en panne
//     annoncée. Testée sans base.
//   · `lireFilConversation` — les lectures, UNE par source, chacune isolée : une source qui ne
//     répond pas est ANNONCÉE (« illisible pour l'instant »), jamais prise pour une source vide, et
//     ne fait jamais tomber la fiche.
//
// ── Ce qui est montré ─────────────────────────────────────────────────────
// TEXTE SEUL : jamais le HTML reçu. Le texte d'une réponse reçue est déchiffré ici (`decryptPii`) et
// seulement pour qui a le droit de lire les e-mails des fiches (`voitCorps`) ; sinon le fil dit que le
// texte est réservé. La partie CITÉE de notre message est séparée (`separerCitation`) pour que
// l'écran la replie. Les pièces jointes ne sont pas copiées : « à ouvrir dans Zoho ».
//
// ── « Reçue » seulement sur preuve (critique C31) ─────────────────────────
// Une réponse de la personne prouve qu'UN de nos messages est arrivé, pas forcément le dernier.
// Une réponse de la console est marquée « Reçue » (a) si la réponse de la personne la désigne par
// son en-tête (`reponseAId`), ou (b) à défaut d'en-tête, si elle est partie AVANT une réponse
// reçue rattachée par l'adresse. Jamais autrement.
//
// ⚠️ Atteint depuis la page d'admin (app) ; aucune écriture, aucune dépendance au worker.

import { prisma } from "@/lib/prisma";
import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import {
  estTableOuColonneAbsente,
  lienZoho,
  separerCitation,
} from "@/lib/commercial-application/reponse-entrante";
import { ENTITE_MESSAGE, GABARITS_ACCUSE_MESSAGE } from "@/lib/contact/accuse-attendu";
import { decoderEntites } from "@/lib/email/apercu-lecteur";

export type SourceFil = "demande" | "automatiques" | "console" | "zoho" | "recues";

/** Le libellé de chaque source, pour dire laquelle ne répond pas. */
export const LIBELLE_SOURCE: Readonly<Record<SourceFil, string>> = {
  demande: "le message d'origine",
  automatiques: "les e-mails automatiques",
  console: "les réponses envoyées depuis la console",
  zoho: "les e-mails écrits depuis Zoho",
  recues: "les réponses reçues",
};

export interface EntreeFil {
  /** Clé stable, unique dans le fil (sert au dédoublonnage et à l'affichage). */
  readonly cle: string;
  readonly source: SourceFil;
  readonly sens: "recu" | "envoye";
  readonly date: Date;
  readonly titre: string;
  /** Ce que la personne (ou nous) avons écrit, sans la citation. `null` : rien à montrer. */
  readonly texte: string | null;
  /** La partie citée de notre message, repliée à l'écran. */
  readonly citation: string | null;
  /** Le texte est réservé : l'appelant n'a pas le droit de le lire. */
  readonly texteReserve?: boolean;
  /** Seul un extrait est gardé (route « contenu » refusée, ou ancienne ligne). */
  readonly extraitSeul?: boolean;
  readonly automatique: boolean;
  /** Écrit par une autre adresse que celle de la personne (collègue en copie, adresse perso). */
  readonly autreExpediteur: boolean;
  readonly pieceJointe: boolean;
  readonly lienZoho: string | null;
  /** `SubmissionReply.id` : seulement pour une réponse de la console. */
  readonly idReponse?: string;
  /** `SubmissionReply.id` que cette réponse reçue désigne par en-tête. */
  readonly reponseAId?: string | null;
  /** 'entete' | 'adresse' : seulement pour une réponse reçue. */
  readonly rattachement?: string | null;
  /** Réponse de la console qui n'est PAS partie (en attente, échec, refusée) : jamais « Reçue ». */
  readonly nonPartie?: boolean;
  /** Réponse reçue venue du dossier « Spam » de Zoho (jamais lue par un humain avant le relevé). */
  readonly indesirable?: boolean;
  /** Posé par `fusionnerFil` : la personne a répondu, ce message est donc arrivé. */
  readonly recue?: boolean;
}

export interface GroupeFil {
  readonly source: SourceFil;
  /** `null` : la lecture de cette source a échoué. */
  readonly entrees: readonly EntreeFil[] | null;
}

export interface Fil {
  readonly entrees: readonly EntreeFil[];
  /** Les sources dont la lecture a échoué, dans l'ordre de `LIBELLE_SOURCE`. */
  readonly enPanne: readonly SourceFil[];
}

const ORDRE_SOURCE: Readonly<Record<SourceFil, number>> = {
  demande: 0,
  automatiques: 1,
  console: 2,
  zoho: 3,
  recues: 4,
};

/**
 * Le fil : toutes les entrées, de la plus ANCIENNE à la plus récente (à égalité de date, l'ordre des
 * sources), sans doublon de clé, avec « Reçue » posé sur les réponses de la console quand la
 * personne a répondu.
 */
export function fusionnerFil(groupes: readonly GroupeFil[]): Fil {
  const enPanne = (Object.keys(LIBELLE_SOURCE) as SourceFil[]).filter((s) =>
    groupes.some((g) => g.source === s && g.entrees === null),
  );
  const vues = new Set<string>();
  const toutes: EntreeFil[] = [];
  for (const g of groupes) {
    for (const e of g.entrees ?? []) {
      if (vues.has(e.cle)) continue;
      vues.add(e.cle);
      toutes.push(e);
    }
  }
  const recues = toutes.filter((e) => e.source === "recues" && !e.automatique);
  const designees = new Set(recues.map((e) => e.reponseAId).filter((x): x is string => !!x));
  const parAdresse = recues.filter((e) => !e.rattachement?.startsWith("entete"));
  const marquees = toutes.map((e): EntreeFil => {
    if (e.source !== "console" || !e.idReponse || e.nonPartie) return e;
    const parEntete = designees.has(e.idReponse);
    const parDate = parAdresse.some((r) => e.date.getTime() < r.date.getTime());
    return parEntete || parDate ? { ...e, recue: true } : e;
  });
  marquees.sort(
    (a, b) =>
      a.date.getTime() - b.date.getTime() || ORDRE_SOURCE[a.source] - ORDRE_SOURCE[b.source],
  );
  return { entrees: marquees, enPanne };
}

/** Le fil a-t-il au moins une réponse REÇUE ? (sans elle, la fiche garde sa présentation d'avant.) */
export function filAReponseRecue(fil: Fil): boolean {
  return fil.entrees.some((e) => e.source === "recues");
}

// ── Les lectures ─────────────────────────────────────────────────────────────

const LIMITE_RECUES = 200;
const LIMITE_ENVOYES = 100;

function dechiffrer(valeur: string | null): string | null {
  if (!valeur) return null;
  try {
    const clair = decryptPii(valeur);
    return !clair || clair === PII_DECRYPT_PLACEHOLDER ? null : clair;
  } catch {
    return null;
  }
}

function objetOuDefaut(objet: string | null | undefined, defaut: string): string {
  const t = (objet ?? "").replace(/\s+/g, " ").trim();
  return t || defaut;
}

/** Les e-mails écrits depuis Zoho à une adresse (par empreinte), à partir de `depuis`, du plus ancien au plus récent. */
export async function lireEnvoyesZoho(
  destinataireHash: string,
  depuis: Date | null,
  limite: number = LIMITE_ENVOYES,
) {
  return prisma.emailZohoEnvoye.findMany({
    where: {
      destinataireHash,
      effaceLe: null,
      ...(depuis ? { envoyeLe: { gte: depuis } } : {}),
    },
    orderBy: { envoyeLe: "asc" },
    take: limite,
    select: {
      id: true,
      zohoMessageId: true,
      envoyeLe: true,
      objet: true,
      extraitChiffre: true,
    },
  });
}

export type LigneEnvoyeeZoho = Awaited<ReturnType<typeof lireEnvoyesZoho>>[number];

/** Combien d'e-mails Zoho au plus par fil (la limite de chaque demande). */
export const LIMITE_ENVOYES_PAR_FIL = LIMITE_ENVOYES;

export interface OptionsFil {
  /** L'appelant peut lire le texte des e-mails des fiches (`peutVoirEmailsDesFiches`). */
  readonly voitCorps: boolean;
  /**
   * Lecture des e-mails Zoho d'une adresse (L6 bis) : par défaut une requête par demande ;
   * `lireFilPersonne` y met une lecture PARTAGÉE entre les demandes de la même empreinte.
   */
  readonly lireEnvoyes?: (destinataireHash: string, depuis: Date) => Promise<LigneEnvoyeeZoho[]>;
}

/**
 * Les lectures du fil d'UNE demande. Ne lève jamais : une source qui échoue est rendue `null` dans
 * son groupe, et `fusionnerFil` l'annonce. `onErreur` reçoit l'erreur (Sentry, côté page).
 */
export async function lireFilConversation(
  submissionId: string,
  options: OptionsFil,
  onErreur: (source: SourceFil, e: unknown) => void = () => {},
): Promise<Fil> {
  const garde = async (source: SourceFil, lire: () => Promise<EntreeFil[]>): Promise<GroupeFil> => {
    try {
      return { source, entrees: await lire() };
    } catch (e) {
      onErreur(source, e);
      return { source, entrees: null };
    }
  };

  // La demande elle-même : sa date et l'empreinte de l'adresse servent aux autres lectures.
  let demande: { submittedAt: Date; contactEmailHash: string | null; details: unknown } | null =
    null;
  let demandeIllisible = false;
  try {
    demande = await prisma.submission.findUnique({
      where: { id: submissionId },
      select: { submittedAt: true, contactEmailHash: true, details: true },
    });
  } catch (e) {
    demandeIllisible = true;
    onErreur("demande", e);
  }
  if (!demande) {
    return fusionnerFil([{ source: "demande", entrees: demandeIllisible ? null : [] }]);
  }
  const { submittedAt, contactEmailHash } = demande;
  const dc = process.env["ZOHO_MAIL_DC"]?.trim().toLowerCase() || "eu";

  const groupes = await Promise.all([
    garde("demande", async () => {
      const d = demande?.details;
      const message =
        d &&
        typeof d === "object" &&
        !Array.isArray(d) &&
        typeof (d as Record<string, unknown>)["message"] === "string"
          ? String((d as Record<string, unknown>)["message"]).trim()
          : "";
      return [
        {
          cle: `demande:${submissionId}`,
          source: "demande",
          sens: "recu",
          date: submittedAt,
          titre: "Message reçu par le site",
          texte: message || null,
          citation: null,
          automatique: false,
          autreExpediteur: false,
          pieceJointe: false,
          lienZoho: null,
        },
      ];
    }),

    garde("automatiques", async () => {
      const lignes = await prisma.emailLog.findMany({
        where: {
          entityType: ENTITE_MESSAGE,
          entityId: submissionId,
          template: { in: [...GABARITS_ACCUSE_MESSAGE] },
          status: "sent",
        },
        orderBy: { createdAt: "asc" },
        take: LIMITE_ENVOYES,
        select: { id: true, createdAt: true, sentAt: true, contenu: { select: { subject: true } } },
      });
      return lignes.map((l): EntreeFil => ({
        cle: `auto:${l.id}`,
        source: "automatiques",
        sens: "envoye",
        date: l.sentAt ?? l.createdAt,
        titre: objetOuDefaut(l.contenu?.subject, "Accusé de réception automatique"),
        texte: null,
        citation: null,
        automatique: true,
        autreExpediteur: false,
        pieceJointe: false,
        lienZoho: null,
      }));
    }),

    garde("console", async () => {
      const lignes = await prisma.submissionReply.findMany({
        where: { submissionId },
        orderBy: { repliedAt: "asc" },
        take: LIMITE_ENVOYES,
        select: {
          id: true,
          repliedAt: true,
          sentAt: true,
          subject: true,
          bodyText: true,
          deliveryStatus: true,
          failedAt: true,
        },
      });
      return lignes.map((l): EntreeFil => ({
        cle: `console:${l.id}`,
        source: "console",
        sens: "envoye",
        date: l.sentAt ?? l.repliedAt,
        titre: objetOuDefaut(l.subject, "Réponse envoyée"),
        texte: options.voitCorps ? l.bodyText.trim() || null : null,
        citation: null,
        texteReserve: !options.voitCorps,
        automatique: false,
        autreExpediteur: false,
        pieceJointe: false,
        lienZoho: null,
        idReponse: l.id,
        nonPartie: !["sent", "delivered"].includes(String(l.deliveryStatus)),
      }));
    }),

    garde("zoho", async () => {
      // Sans le droit de lire les e-mails des fiches : ni objet ni lien, la source n'est pas lue.
      if (!options.voitCorps || !contactEmailHash) return [];
      const lignes = await (options.lireEnvoyes ?? lireEnvoyesZoho)(contactEmailHash, submittedAt);
      return lignes.map((l): EntreeFil => ({
        cle: `zoho:${l.id}`,
        source: "zoho",
        sens: "envoye",
        date: l.envoyeLe,
        titre: objetOuDefaut(l.objet, "(sans objet)"),
        texte: options.voitCorps ? dechiffrer(l.extraitChiffre) : null,
        citation: null,
        texteReserve: !options.voitCorps,
        extraitSeul: true,
        automatique: false,
        autreExpediteur: false,
        pieceJointe: false,
        lienZoho: lienZoho(dc, l.zohoMessageId, "sent"),
      }));
    }),

    garde("recues", async () => {
      const brut = await lireRecues(submissionId);
      return brut.map((l): EntreeFil => {
        const entier = options.voitCorps ? dechiffrer(l.corpsChiffre) : null;
        const extrait = options.voitCorps && !entier ? dechiffrer(l.excerpt) : null;
        const coupe = entier ? separerCitation(entier) : null;
        const texte = coupe ? coupe.reponse || null : extrait ? decoderEntites(extrait) : null;
        return {
          cle: `recue:${l.id}`,
          source: "recues",
          sens: "recu",
          date: l.receivedAt,
          titre: options.voitCorps
            ? objetOuDefaut(l.subject, "(sans objet)")
            : "Réponse de la personne",
          texte,
          citation: coupe?.citation ?? null,
          indesirable: !!l.rattachement?.endsWith("+spam"),
          texteReserve: !options.voitCorps,
          extraitSeul: !entier && !!extrait,
          automatique: l.auto,
          autreExpediteur:
            !!contactEmailHash && l.fromEmailHash !== "" && l.fromEmailHash !== contactEmailHash,
          pieceJointe: (l.piecesJointes ?? 0) > 0,
          lienZoho: lienZoho(dc, l.zohoMessageId),
          reponseAId: l.reponseAId,
          rattachement: l.rattachement,
        };
      });
    }),
  ]);
  return fusionnerFil(groupes);
}

interface LigneRecue {
  id: string;
  receivedAt: Date;
  fromEmailHash: string;
  subject: string;
  excerpt: string | null;
  zohoMessageId: string;
  auto: boolean;
  corpsChiffre: string | null;
  rattachement: string | null;
  reponseAId: string | null;
  piecesJointes: number | null;
}

/**
 * Les réponses reçues d'une demande. Tolère l'app qui atterrit AVANT la migration L5a (`P2021` /
 * `P2022`) : retombe sur les colonnes d'avant (extrait seul), jamais une page cassée.
 */
async function lireRecues(submissionId: string): Promise<LigneRecue[]> {
  const base = {
    where: { submissionId },
    // Les PLUS RÉCENTES d'abord, puis on remet dans l'ordre : quand le plafond coupe, ce sont les
    // plus anciennes qui disparaissent du fil, jamais la dernière réponse reçue (L5b2).
    orderBy: { receivedAt: "desc" as const },
    take: LIMITE_RECUES,
  };
  try {
    const recentes = await prisma.submissionInboundReply.findMany({
      ...base,
      select: {
        id: true,
        receivedAt: true,
        fromEmailHash: true,
        subject: true,
        excerpt: true,
        zohoMessageId: true,
        auto: true,
        corpsChiffre: true,
        rattachement: true,
        reponseAId: true,
        piecesJointes: true,
      },
    });
    return recentes.reverse();
  } catch (e) {
    if (!estTableOuColonneAbsente(e)) throw e;
    const anciennes = await prisma.submissionInboundReply.findMany({
      ...base,
      select: {
        id: true,
        receivedAt: true,
        fromEmailHash: true,
        subject: true,
        excerpt: true,
        zohoMessageId: true,
        auto: true,
      },
    });
    return anciennes.reverse().map((l) => ({
      ...l,
      corpsChiffre: null,
      rattachement: null,
      reponseAId: null,
      piecesJointes: null,
    }));
  }
}
