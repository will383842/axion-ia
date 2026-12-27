/**
 * Worker — départ d'un e-mail écrit à la main depuis la console (job « email-manuel »).
 *
 * Ce module n'envoie RIEN lui-même : il fournit l'adaptateur et le contrôle au départ que
 * `email-worker.ts` branche sur le circuit « un seul envoi » des réponses écrites à la main
 * (verrou Redis, marqueur « le relais a accepté », issue inconnue jamais rejouée).
 *
 * La charge du job ne porte QUE des identifiants : `{ emailManuelId, piecesIds, n }`. `n` est le
 * numéro de mise en file (`emails_manuels.tentatives`) : un job dont le `n` est périmé ne fait
 * rien. L'adresse est relue en base et ne transite jamais par Redis ; le HTML et le texte sont
 * ceux de l'aperçu (rendu figé).
 *
 * Correspondance des états : seul `en_file` vaut `pending` ; `envoye` vaut `sent` ; `echec` ne
 * vaut PAS `failed` (que le circuit accepte de renvoyer) : il ne repart que par un rejeu explicite.
 *
 * Imports : base, déchiffrement, verdict, pièces, blocages apporteur et liste d'essai (graphe sûr
 * sous `tsx`, comme `verdict-envoi`) ; jamais `suppression.ts` ni rien qui tire `next-auth`.
 */

import { oppositionSansRetourActive } from "@/features/apporteurs-reseau/changement-email-blocages";
import type { SendEmailParams } from "@/lib/email/client";
import { FORMATS_PIECE_JOINTE } from "@/lib/contact/pieces-jointes";
import {
  NOMBRE_MAX_PIECES_EMAIL,
  TAILLE_MAX_TOTALE_EMAIL_OCTETS,
  estFormatSortant,
  prefixesStockageEmail,
} from "@/lib/email-manuel/pieces-jointes";
import {
  MOTIF_ISSUE_INCONNUE,
  PREFIXE_ISSUE_INCONNUE,
  PREUVE_ABSENCE_VERROU_MS,
} from "@/lib/email/reponse-manuelle-etat";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import {
  resoudreDestinataires,
  type EntiteDestinataire,
} from "@/server/email-manuel/destinataires";
import { prestationRefusee } from "@/server/email-manuel/projet";
import { blocInformationPresent, informationDue } from "@/server/email-manuel/information";
import { suivrePersonne } from "@/server/email-manuel/personne";
import { lireTrace } from "@/server/email-manuel/trace-effacement";
import { suppressionDemandee } from "@/server/email-manuel/suppression-stagiaire";
import { ficheDEssai } from "@/server/qualiopi/essai/fiche-d-essai";
import { jetonOpposition } from "@/server/email/opposition-jeton";
import { resoudrePiecesJointes } from "@/server/email/pieces-jointes";
import { lireRebondDur, verdictAvantEnvoi } from "@/server/email/verdict-envoi";
import {
  CLE_ADRESSES_ESSAI,
  adressesDepuisValeur,
  destinatairesAutorises,
} from "@/server/qualiopi/essai/liste-blanche";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUTS_AU_CIRCUIT: Readonly<Record<string, string>> = {
  en_file: "pending",
  envoye: "sent",
  rebondi: "bounced",
};

export const estIdentifiantEmailManuel = (v: unknown): v is string =>
  typeof v === "string" && UUID.test(v);

// `select` explicite : aucune colonne qu'une migration future ajouterait n'est lue (le worker
// peut être en ligne avant elle). `projetId` vient d'une migration déjà fusionnée (lot 7).
const SELECTION = {
  id: true,
  entiteType: true,
  entiteId: true,
  contactId: true,
  projetId: true,
  destinataireChiffre: true,
  destinataireHash: true,
  expediteurNom: true,
  objet: true,
  corpsHtml: true,
  corpsTexte: true,
  messageId: true,
  statut: true,
  motif: true,
  tentatives: true,
  envoyeLe: true,
  idRelais: true,
  misEnFileLe: true,
  modifieLe: true,
} as const;

async function lireLigne(id: string) {
  return prisma.emailManuel.findUnique({ where: { id }, select: SELECTION });
}
type LigneBase = NonNullable<Awaited<ReturnType<typeof lireLigne>>>;

/** La ligne vue par le circuit « un seul envoi ». */
export type LigneEmailManuel = LigneBase & {
  toEmail: string;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  deliveryStatus: string;
  sentAt: Date | null;
  providerMessageId: string | null;
  errorMsg: string | null;
};

export type ControleDepart =
  { readonly arret: true } | { readonly arret: false; readonly params: Partial<SendEmailParams> };

/** Traduit l'état du circuit en colonnes d'`emails_manuels`. `tentatives` n'est jamais touché. */
function colonnes(data: Record<string, unknown>): Record<string, unknown> {
  const motif = data["errorMsg"];
  return {
    ...(data["deliveryStatus"] === "failed" ? { statut: "echec", echecLe: data["failedAt"] } : {}),
    ...(typeof motif === "string" ? { motif: motif.slice(0, 2000) } : {}),
    modifieLe: new Date(),
  };
}

const SANS_ISSUE_INCONNUE = [
  { motif: null },
  { NOT: { motif: { startsWith: PREFIXE_ISSUE_INCONNUE } } },
];

export function adaptateurEmailManuel(payload: Record<string, unknown>) {
  const n = payload["n"];
  const numero = typeof n === "number" && Number.isInteger(n) ? n : null;
  // Toute écriture d'échec vise CETTE mise en file, encore `en_file` : jamais une ligne rejouée,
  // retenue ou envoyée.
  const cible = (id: string) => ({
    id,
    envoyeLe: null,
    statut: "en_file",
    ...(numero === null ? {} : { tentatives: numero }),
  });

  const retenir = async (id: string, motif: string): Promise<ControleDepart> => {
    await prisma.emailManuel.updateMany({
      where: cible(id),
      data: { statut: "retenu", motif, modifieLe: new Date() },
    });
    return { arret: true };
  };
  const echec = async (id: string, motif: string): Promise<ControleDepart> => {
    await prisma.emailManuel.updateMany({
      where: cible(id),
      data: { statut: "echec", echecLe: new Date(), motif, modifieLe: new Date() },
    });
    return { arret: true };
  };

  return {
    gabarit: "email-manuel" as const,
    // Le marqueur « parti » se lit aussi sur une ligne que le site a close entre-temps.
    marqueurAussiSur: ["echec", "retenu"] as readonly string[],

    async lire(id: string): Promise<LigneEmailManuel | null> {
      const l = await lireLigne(id);
      if (!l) return null;
      // Job périmé (ou sans numéro) : la ligne n'est pas à lui, il ne fait rien.
      const perime = numero === null || l.tentatives !== numero;
      return {
        ...l,
        toEmail: l.destinataireChiffre,
        subject: l.objet,
        bodyHtml: l.corpsHtml ?? "",
        bodyText: l.corpsTexte ?? "",
        deliveryStatus:
          perime && l.statut === "en_file" ? "perime" : (STATUTS_AU_CIRCUIT[l.statut] ?? l.statut),
        sentAt: l.envoyeLe,
        providerMessageId: l.idRelais,
        errorMsg: l.motif,
      };
    },

    ecrireSiNonEnvoye: (id: string, data: Record<string, unknown>) =>
      prisma.emailManuel.updateMany({ where: cible(id), data: colonnes(data) }),
    ecrireSiNiEnvoyeNiIssueInconnue: (id: string, data: Record<string, unknown>) =>
      prisma.emailManuel.updateMany({
        where: { ...cible(id), OR: SANS_ISSUE_INCONNUE },
        data: colonnes(data),
      }),
    ecrireSiEncorePendingSansIssueInconnue: (id: string, data: Record<string, unknown>) =>
      prisma.emailManuel.updateMany({
        where: { ...cible(id), OR: SANS_ISSUE_INCONNUE },
        data: colonnes(data),
      }),
    reparerEnvoye: (id: string) =>
      prisma.emailManuel.updateMany({
        where: { id, statut: { in: ["en_file", "echec"] }, envoyeLe: { not: null } },
        data: { statut: "envoye", modifieLe: new Date() },
      }),
    // L'e-mail EST parti : on l'écrit quel que soit le numéro de mise en file, même sur une ligne
    // retenue entre-temps (le contenu vidé par une neutralisation n'est pas remis).
    marquerEnvoye: (ligne: { id: string }, messageId: string, maintenant: Date) =>
      prisma.emailManuel.updateMany({
        where: { id: ligne.id, envoyeLe: null, statut: { in: ["en_file", "echec", "retenu"] } },
        data: {
          statut: "envoye",
          envoyeLe: maintenant,
          idRelais: messageId.slice(0, 500),
          echecLe: null,
          motif: null,
          modifieLe: maintenant,
        },
      }),

    // Issue inconnue : SANS condition sur `tentatives` (un rejeu déjà posé ne doit pas partir).
    // Une ligne retenue le reste, mais sa trace ne doit pas laisser croire que rien n'est parti.
    async noterIssueInconnue(id: string, motif: string = MOTIF_ISSUE_INCONNUE): Promise<void> {
      const maintenant = new Date();
      await prisma.emailManuel.updateMany({
        where: { id, envoyeLe: null, statut: { in: ["en_file", "echec"] } },
        data: {
          statut: "echec",
          echecLe: maintenant,
          motif,
          modifieLe: maintenant,
        },
      });
      await prisma.emailManuel.updateMany({
        where: { id, envoyeLe: null, statut: "retenu" },
        data: { motif, modifieLe: maintenant },
      });
    },

    /**
     * Mise en file si ancienne que l'absence de verrou et de marqueur ne prouve plus rien (ils ont
     * pu expirer) : rien ne part, et la ligne est close en « issue inconnue », jamais « rien n'est
     * parti ». Même délai que la veille.
     */
    horsDelai(ligne: LigneEmailManuel): boolean {
      const depuis = ligne.misEnFileLe ?? ligne.modifieLe;
      return Date.now() - depuis.getTime() >= PREUVE_ABSENCE_VERROU_MS;
    },

    /** Dernière relecture, juste avant l'envoi : la ligne est-elle toujours à ce job ? */
    async encoreAEnvoyer(ligne: { id: string }): Promise<boolean> {
      const l = await lireLigne(ligne.id);
      return l !== null && l.statut === "en_file" && l.tentatives === numero;
    },

    /**
     * Contrôles au DÉPART, appelés SOUS LE VERROU avant l'envoi. Une lecture impossible LÈVE :
     * le job réessaie, rien ne part.
     */
    async avantEnvoi(ligne: LigneEmailManuel, adresse: string): Promise<ControleDepart> {
      // Interrupteur relu au départ : éteint après la mise en file, rien ne part. « echec » sans
      // lever d'erreur : aucun essai automatique, « Réessayer » reste possible une fois rallumé.
      // ⚠️ La variable doit donc être posée sur le WORKER comme sur le site.
      if (process.env["EMAIL_MANUEL_ACTIF"] !== "true") {
        return echec(ligne.id, "envoi des e-mails écrits à la main éteint : rien n'est parti");
      }
      const claire = normalizeEmail(adresse);
      if (claire.startsWith("erased:") || claire.endsWith("@anonymise.invalid")) {
        return echec(ligne.id, "adresse effacée : rien n'est parti");
      }
      if (hashEmailForLookup(adresse) !== ligne.destinataireHash) {
        return echec(ligne.id, "l'adresse ne correspond pas à son empreinte : rien n'est parti");
      }
      if (
        !ligne.objet.trim() ||
        !ligne.corpsHtml?.trim() ||
        !ligne.corpsTexte?.trim() ||
        !ligne.messageId
      ) {
        return echec(ligne.id, "rendu figé absent : rien n'est parti");
      }

      // Pièces : TOUTES celles du job, ou rien. Lues D'ABORD : le téléchargement est long, et
      // rebond, opposition et réseau doivent être jugés APRÈS lui.
      const demandees = payload["piecesIds"];
      if (
        !Array.isArray(demandees) ||
        demandees.length > NOMBRE_MAX_PIECES_EMAIL ||
        !demandees.every(estIdentifiantEmailManuel) ||
        new Set(demandees).size !== demandees.length
      ) {
        return echec(ligne.id, "liste des pièces jointes invalide : rien n'est parti");
      }
      const pieces =
        demandees.length === 0
          ? []
          : await prisma.emailManuelPieceJointe.findMany({
              where: { id: { in: demandees }, emailManuelId: ligne.id },
              orderBy: { creeLe: "asc" },
              select: {
                nomFichier: true,
                format: true,
                tailleOctets: true,
                cleStockage: true,
                statut: true,
                antivirus: true,
              },
            });
      const dossier = prefixesStockageEmail(ligne.id)[0];
      const jointes: Array<{ filename: string; r2Key: string; contentType: string }> = [];
      for (const p of pieces) {
        if (
          p.statut !== "acceptee" ||
          p.antivirus !== "sain" ||
          !p.cleStockage.startsWith(dossier) ||
          p.cleStockage.includes("..") ||
          !estFormatSortant(p.format)
        ) {
          break;
        }
        jointes.push({
          filename: p.nomFichier,
          r2Key: p.cleStockage,
          contentType: FORMATS_PIECE_JOINTE[p.format].mime,
        });
      }
      if (jointes.length !== demandees.length) {
        return echec(ligne.id, "une pièce jointe n'est plus disponible : rien n'est parti");
      }
      if (pieces.reduce((t, p) => t + p.tailleOctets, 0) > TAILLE_MAX_TOTALE_EMAIL_OCTETS) {
        return echec(ligne.id, "pièces jointes trop lourdes (10 Mo au plus) : rien n'est parti");
      }
      // Mode STRICT : aucune pièce `facultative` ; introuvable = le job réessaie.
      const resolues = await resoudrePiecesJointes(jointes, { silencieux: true });

      // Rebond dur : lu ICI sans repli (le verdict, lui, laisse passer si la lecture échoue).
      if ((await lireRebondDur(adresse)) !== null) {
        return retenir(ligne.id, "retenu au départ : adresse en rebond définitif");
      }
      // Opposition et mise à l'écart, échange en cours ou non (règle QD2).
      const verdict = await verdictAvantEnvoi(adresse, {
        template: "email-manuel",
        marketing: false,
        sollicitation: true,
        auDepart: true,
      });
      if (verdict.retenu) return retenir(ligne.id, `retenu au départ : ${verdict.motif}`);
      // … sur TOUTES les adresses connues de la personne.
      // Même règle que le choix du destinataire : la fiche est relue. Refus (fiche effacée,
      // adresse liée illisible, adresse retirée de la fiche) = rien ne part.
      const fiche = await resoudreDestinataires({
        entiteType: ligne.entiteType as EntiteDestinataire,
        entiteId: ligne.entiteId,
      });
      if (!fiche.ok) return echec(ligne.id, `${fiche.message} Rien n'est parti.`);
      const choix = fiche.choix.filter((c) => c.empreinte === ligne.destinataireHash);
      if (choix.length === 0) {
        return echec(ligne.id, "cette adresse n'est plus sur la fiche : rien n'est parti");
      }
      const duContact = choix.find((c) => c.contactId === ligne.contactId) ?? choix[0]!;
      const { clientId } = duContact;
      // E-mail d'une prestation : toujours celle du client du destinataire.
      if (await prestationRefusee(ligne.projetId, clientId)) {
        return echec(ligne.id, "la prestation n'est pas celle de ce client : rien n'est parti");
      }
      // Toutes les adresses connues de la personne, anciennes comprises : même règle qu'à l'envoi.
      const personne = await suivrePersonne({
        empreintes: choix.flatMap((c) => c.empreintesDeLaPersonne),
        contactId: duContact.contactId,
        fiche: ligne,
        adresses: [adresse],
      });
      if (personne === null) {
        return echec(
          ligne.id,
          "impossible de vérifier toutes les adresses de cette personne : rien n'est parti",
        );
      }
      const { empreintes } = personne;
      if (await suppressionDemandee(personne.stagiaires)) {
        return retenir(ligne.id, "retenu au départ : suppression demandée par un stagiaire");
      }
      if (personne.ficheVidee) {
        return retenir(
          ligne.id,
          "retenu au départ : les informations sur cette personne ont été effacées",
        );
      }
      // Trace durable d'un effacement. Lecture impossible : l'erreur remonte, rien ne part.
      const trace = await lireTrace(personne);
      if (trace === "effacement") {
        return retenir(
          ligne.id,
          "retenu au départ : les informations sur cette personne ont été effacées",
        );
      }
      if (trace === "opposition") {
        return retenir(ligne.id, "retenu au départ : opposition sur une adresse de la personne");
      }
      if (trace === "inconnu") {
        return retenir(ligne.id, "retenu au départ : traces d'effacement à vérifier");
      }
      // Information due (art. 14) : sans origine connue (personne effacée, doute), rien ne part,
      // bloc présent ou non ; avec une origine, le rendu figé doit porter le bloc.
      // Jugé sur CE contact, comme à l'envoi.
      const information = await informationDue({
        ...duContact,
        empreintesDeLaPersonne: empreintes,
        clientId,
      });
      if (information.due && information.effacee) {
        return retenir(
          ligne.id,
          "retenu au départ : les informations sur cette personne ont été effacées",
        );
      }
      if (
        information.due &&
        (information.origine === null || !blocInformationPresent(ligne.corpsHtml))
      ) {
        return retenir(ligne.id, "retenu au départ : information sur l'origine de l'adresse due");
      }
      const opposee = await prisma.emailOpposition.findFirst({
        where: { emailHash: { in: empreintes } },
        select: { id: true },
      });
      if (opposee !== null) {
        return retenir(ligne.id, "retenu au départ : opposition sur une adresse de la personne");
      }
      // Apporteur opposé à l'animation du réseau : lecture stricte, on ne lui écrit pas.
      const apporteurs = await prisma.apporteurReseau.findMany({
        where: { emailHash: { in: empreintes } },
        select: { id: true },
      });
      // … et par une adresse qu'il a QUITTÉE (changement confirmé).
      const quittees = await prisma.apporteurChangementEmail.findMany({
        where: { ancienEmailHash: { in: empreintes }, statut: "confirmee" },
        select: { apporteurId: true },
      });
      const ids = [...apporteurs.map((a) => a.id), ...quittees.map((q) => q.apporteurId)];
      if (ids.length > 0) {
        const reseau = await prisma.apporteurReseauOpposition.findFirst({
          where: { apporteurId: { in: ids } },
          select: { opposeeLe: true },
        });
        if (reseau !== null) return retenir(ligne.id, "retenu au départ : oppose (réseau)");
        for (const apporteurId of new Set(ids)) {
          if (await oppositionSansRetourActive(apporteurId)) {
            return retenir(ligne.id, "retenu au départ : oppose (sans retour)");
          }
        }
      }
      // Fiche d'essai : seule la liste blanche reçoit. Lue ici SANS repli (`lireAdressesDEssai`
      // rend une liste vide sur une panne) : lecture impossible = le job réessaie.
      const essai = await ficheDEssai({
        entiteType: ligne.entiteType,
        entiteId: ligne.entiteId,
        clientId,
      });
      if (essai) {
        const reglage = await prisma.setting.findUnique({
          where: { key: CLE_ADRESSES_ESSAI },
          select: { value: true },
        });
        if (!destinatairesAutorises([adresse], adressesDepuisValeur(reglage?.value))) {
          return retenir(ligne.id, "retenu au départ : fiche d'essai, adresse hors liste d'essai");
        }
      }

      return {
        arret: false,
        params: {
          // JAMAIS marketing : un message écrit à la main n'est pas une lettre d'information.
          marketing: false,
          messageId: ligne.messageId,
          fromName: ligne.expediteurNom,
          unsubscribeToken: jetonOpposition(adresse),
          ...(resolues.pieces.length > 0 ? { attachments: resolues.pieces } : {}),
        },
      };
    },
  };
}
