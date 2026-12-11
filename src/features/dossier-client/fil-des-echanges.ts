/**
 * Le fil unique des échanges d'une fiche client (lot 1 fiche client, PR-3, 25/10/2026).
 *
 * Avant : l'onglet « Échanges » ne montrait que les rendez-vous ; chaque e-mail parti, annulé ou
 * en attente, et les courriers du questionnaire avant audit, n'étaient lisibles qu'ailleurs
 * (verif/I-trace-fiche.md). Ici, UN fil chronologique (le plus récent d'abord) qui réunit :
 *   · les rendez-vous (rencontres) ;
 *   · les e-mails du journal rattachés à la fiche (objet, et pour un administrateur l'adresse du
 *     destinataire ; clic vers la copie) ;
 *   · les e-mails en attente de validation (clic vers « E-mails à valider ») ;
 *   · les courriers du questionnaire non partis (prévus, annulés, retenus, en échec) et les
 *     messages Telegram : les courriers PARTIS sont déjà dans le journal des e-mails.
 *
 * Limite dite : le fil porte les e-mails des RENDEZ-VOUS et du QUESTIONNAIRE de la fiche (rattachés par
 * l'entité visée), plus tout e-mail de la file « à valider » de la fiche. Les autres familles (devis,
 * factures, sessions) ne sont pas rattachées ici.
 *
 * ⛔ Objet seulement : jamais le corps ; l'adresse du destinataire seulement pour un
 * administrateur (`avecAdresse`, décision de Will du 30/11/2026). Lecture seule.
 * Une lecture en panne rend sa part vide : le fil s'affiche avec ce qui reste.
 */

import { cache } from "react";

import { prisma } from "@/lib/prisma";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import {
  fichesCouvertes,
  questionnairesDesFiches,
} from "@/features/questionnaire-preaudit/de-la-fiche";
import { idsLiesAuClient } from "@/features/admin-emails/rattachement-client";
import { GABARITS_INTERNES, estGabaritInterne } from "./gabarits-internes";
import { LIBELLES_STATUT_EMAIL } from "@/features/admin-emails/statut-libelles";
import {
  LIBELLE_NATURE,
  LIBELLE_STATUT,
} from "@/features/questionnaire-preaudit/libelles-courrier";
import type { EmailLogStatus } from "../../../prisma/generated/client";

export type GenreEchange =
  | "rendez_vous"
  | "email"
  | "email_en_attente"
  | "questionnaire"
  // Demandes écrites du formulaire de contact : jamais de corps ici (la carte « Demandes reçues »
  // les montre). Un accusé automatique (`accuse`) n'est PAS une réponse (`reponse`, équipe).
  | "demande"
  | "accuse"
  | "reponse";

export interface EchangeDuFil {
  readonly cle: string;
  readonly genre: GenreEchange;
  readonly date: Date;
  readonly titre: string;
  /** « Envoyé », « Annulé », « prévu »... */
  readonly etat: string;
  /** Statut d'envoi, pour les seules lignes `email` (journal) : « sent » = parti pour de bon. */
  readonly statutEmail?: EmailLogStatus;
  /** Gabarit de l'e-mail du journal (lignes `email`) : sert à écarter les alertes internes. */
  readonly gabarit?: string;
  /**
   * Adresse du destinataire — lignes `email` du journal, et SEULEMENT quand le lecteur est
   * administrateur (`avecAdresse`). Absente autrement : ni `undefined` posé, ni chiffré.
   */
  readonly destinataire?: string;
  /** Courriers du questionnaire seulement : canal (« email », « telegram »...) et statut brut. */
  readonly canal?: string;
  readonly statutCourrier?: string;
  /** Adresse interne de la copie ou de la page, ou `null`. */
  readonly lien: string | null;
}

const PAR_SOURCE = 100;

/**
 * Les champs du journal lus pour chaque ligne `email`. L'adresse du destinataire s'y ajoute
 * SEULEMENT quand l'appelant y a droit (`avecAdresse`) : hors de là, elle n'est même pas lue.
 */
const CHAMPS_JOURNAL = {
  id: true,
  template: true,
  status: true,
  createdAt: true,
  sentAt: true,
  contenu: { select: { subject: true } },
} as const;

/** La ligne du journal telle que lue ici — l'adresse n'est présente que si on l'a demandée. */
interface LigneJournal {
  readonly id: string;
  readonly template: string;
  readonly status: string;
  readonly createdAt: Date;
  readonly sentAt: Date | null;
  readonly contenu: { readonly subject: string } | null;
  readonly recipient?: string | null;
}

/**
 * L'adresse du destinataire, prête à afficher — ou `null`.
 *
 * Le journal peut porter un chiffré (`enc:v1:` / `enc:v2:`) : on déchiffre avec l'outil partagé
 * (`decryptPii`), jamais avec un décodage maison. Une adresse vide, illisible, chiffrée sans clé
 * ou refusée par l'étiquette GCM rend `null` : la ligne s'affiche alors SANS adresse — jamais une
 * erreur, jamais un chiffré à l'écran.
 */
function adresseAffichable(brute: string | null | undefined): string | null {
  if (brute == null || brute.trim() === "") return null;
  try {
    const clair = decryptPii(brute);
    return isDecryptedEmailUsable(clair) ? clair.trim() : null;
  } catch {
    return null;
  }
}

/** Fusionne et trie (le plus récent d'abord). PUR : testé sans base. */
export function assemblerFil(parts: ReadonlyArray<ReadonlyArray<EchangeDuFil>>): EchangeDuFil[] {
  return parts
    .flat()
    .slice()
    .sort((a, b) => b.date.getTime() - a.date.getTime() || a.cle.localeCompare(b.cle));
}

export interface FilLu {
  readonly fil: EchangeDuFil[];
  /** Nombre de sources qui n'ont pas pu être lues : le fil est alors incomplet, et on le dit. */
  readonly sourcesEnPanne: number;
}

export const LIBELLE_STATUT_RENDEZ_VOUS: Readonly<Record<string, string>> = {
  planifie: "à venir",
  tenu: "a eu lieu",
  annule: "annulé",
  absent: "client absent",
  reporte: "reporté",
};

/**
 * Une seule lecture par requête, même quand le bandeau et l'onglet la demandent tous deux.
 *
 * `avecAdresse` fait partie des arguments : deux appelants qui ne le passent pas pareil font deux
 * lectures. Un écran qui demande l'adresse la demande donc aux DEUX endroits (bandeau et onglet),
 * sinon la fiche lirait le journal deux fois.
 */
export const lireFilDesEchanges = cache(lireFilBrut);

async function lireFilBrut(
  clientId: string,
  adminPrefix: string,
  /**
   * `true` seulement pour un administrateur (décision de Will, 30/11/2026) : l'adresse du
   * destinataire est alors lue et rendue dans le fil. Faux par défaut — un appelant qui l'oublie
   * ne fait pas fuiter d'adresse.
   */
  avecAdresse = false,
): Promise<FilLu> {
  const base = `/fr/${adminPrefix}`;
  let sourcesEnPanne = 0;
  const sans = async <T>(p: Promise<T[]>): Promise<T[]> =>
    p.catch((e: unknown) => {
      sourcesEnPanne += 1;
      console.warn("[fil-des-echanges] source illisible", e instanceof Error ? e.message : e);
      return [] as T[];
    });

  const rendezVous = sans(
    prisma.rencontre
      .findMany({
        where: { clientId },
        orderBy: { createdAt: "desc" },
        take: PAR_SOURCE,
        select: { id: true, titre: true, debutPrevu: true, createdAt: true, statut: true },
      })
      .then((rs) =>
        rs.map((r): EchangeDuFil => ({
          cle: `rdv:${r.id}`,
          genre: "rendez_vous",
          date: r.debutPrevu ?? r.createdAt,
          titre: r.titre,
          etat:
            r.statut === null
              ? "rendez-vous"
              : `rendez-vous ${LIBELLE_STATUT_RENDEZ_VOUS[r.statut] ?? r.statut}`,
          lien: `${base}/rendez-vous/rencontres/${r.id}`,
        })),
      ),
  );

  const emails = sans(
    idsLiesAuClient(clientId).then(async (ids) => {
      if (ids.length === 0) return [];
      // Les alertes internes (adressées au fondateur) ne sont pas des échanges avec le client.
      const where = { entityId: { in: ids }, template: { notIn: [...GABARITS_INTERNES] } };
      // 🔑 Deux lectures selon le droit : sans le drapeau, l'adresse n'est pas demandée du tout
      // (elle ne traverse donc ni la mémoire ni les props du composant). Deux branches plutôt
      // qu'un `select` conditionnel : un select composé rendrait `recipient` optionnel pour le
      // type aussi, et la ligne ne dirait plus si l'adresse a été lue ou non.
      const logs: ReadonlyArray<LigneJournal> = avecAdresse
        ? await prisma.emailLog.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: PAR_SOURCE,
            select: { ...CHAMPS_JOURNAL, recipient: true },
          })
        : await prisma.emailLog.findMany({
            where,
            orderBy: { createdAt: "desc" },
            take: PAR_SOURCE,
            select: CHAMPS_JOURNAL,
          });
      return logs
        .filter((l) => !estGabaritInterne(l.template))
        .map((l): EchangeDuFil => {
          const destinataire = avecAdresse ? adresseAffichable(l.recipient) : null;
          return {
            cle: `mail:${l.id}`,
            genre: "email",
            date: l.sentAt ?? l.createdAt,
            titre: l.contenu?.subject ?? l.template,
            etat: LIBELLES_STATUT_EMAIL[l.status as EmailLogStatus] ?? l.status,
            statutEmail: l.status as EmailLogStatus,
            gabarit: l.template,
            lien: `${base}/emails-envoyes/${l.id}`,
            // Champ ABSENT (et non `undefined` posé) quand il n'y a rien à montrer.
            ...(destinataire !== null ? { destinataire } : {}),
          };
        });
    }),
  );

  const enAttente = sans(
    prisma.emailOutbox
      .findMany({
        where: { clientId, statut: { in: ["a_valider", "refuse"] } },
        orderBy: { createdAt: "desc" },
        take: PAR_SOURCE,
        select: { id: true, sujet: true, statut: true, createdAt: true },
      })
      .then((os) =>
        os.map((o): EchangeDuFil => ({
          cle: `outbox:${o.id}`,
          genre: "email_en_attente",
          date: o.createdAt,
          titre: o.sujet,
          etat: o.statut === "a_valider" ? "En attente de votre validation" : "Écarté",
          lien: `${base}/qualiopi/emails`,
        })),
      ),
  );

  const courriers = sans(
    fichesCouvertes(clientId).then((couvertes) =>
      prisma.questionnaireAvantAuditCourrier
        .findMany({
          where: {
            questionnaire: questionnairesDesFiches(couvertes),
            // « retenu » est exclu : l'e-mail retenu est déjà dans la file « à valider » (ligne
            // « E-mail à valider »), puis dans le journal une fois validé. Les tests (nature « essai »)
            // n'ont rien à faire dans le fil d'un client.
            OR: [
              { canal: "telegram" },
              { statut: { in: ["prevu", "en_cours", "annule", "echec"] } },
            ],
            NOT: [{ canal: "journal" }, { nature: "essai" }],
          },
          orderBy: [{ faitLe: { sort: "desc", nulls: "last" } }, { prevuLe: "desc" }],
          take: PAR_SOURCE,
          select: {
            id: true,
            nature: true,
            canal: true,
            statut: true,
            prevuLe: true,
            faitLe: true,
            questionnaire: { select: { rencontreId: true, clientId: true } },
          },
        })
        .then((cs) =>
          cs.map((c): EchangeDuFil => ({
            cle: `courrier:${c.id}`,
            genre: "questionnaire",
            date: c.faitLe ?? c.prevuLe,
            titre: `Questionnaire avant audit : ${LIBELLE_NATURE[c.nature] ?? c.nature}`,
            etat: LIBELLE_STATUT[c.statut] ?? c.statut,
            canal: c.canal,
            statutCourrier: c.statut,
            lien:
              c.questionnaire?.rencontreId != null
                ? `${base}/rendez-vous/rencontres/${c.questionnaire.rencontreId}`
                : c.questionnaire?.clientId != null
                  ? `${base}/qualiopi/clients/${c.questionnaire.clientId}/questionnaire`
                  : null,
          })),
        ),
    ),
  );

  const fil = assemblerFil(await Promise.all([rendezVous, emails, enAttente, courriers]));
  return { fil, sourcesEnPanne };
}
