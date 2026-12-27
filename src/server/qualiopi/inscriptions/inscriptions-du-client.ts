/**
 * Qui nommer sur une pièce remise à UN client. Module PUR.
 *
 * En session inter-entreprises, une convention, un kit OPCO ou une facture ne nomme que les
 * salariés du client à qui la pièce est remise : les autres inscrits relèvent d'une autre
 * entreprise. L'employeur est résolu par `payeurDe`, la règle déjà suivie par la copie de
 * convocation ; elle n'est pas réécrite ici.
 *
 * ⚠️ `payeurDe` et non `resolveEnrollmentFinancement` : la seconde retombe sur le client de la
 * session, et attribuerait à ce client un inscrit dont l'employeur n'est pas renseigné.
 */

import type { FinancementType } from "../../../../prisma/generated/client";
import {
  financementTypeEffectif,
  prixDeSiegeCents,
} from "@/server/qualiopi/financements/inter-entreprises";
import { payeurDe } from "@/server/qualiopi/notifications/champs-convocation";
import { estInscriptionActive } from "./inscriptions-actives";

/** Clé de `DocumentGenere.metadata` : ce kit OPCO inter ne nomme que les salariés de son client. */
export const MARQUE_KIT_SALARIES_DU_CLIENT = "salariesDuClientSeulement";

export interface SessionEmployeurs {
  readonly interEntreprises: boolean;
  readonly clientId: string | null;
}

/** Intra : toutes les inscriptions, inchangées. Inter : celles dont l'employeur est ce client. */
export function inscriptionsDuClient<T extends { readonly clientId: string | null }>(
  session: SessionEmployeurs,
  inscriptions: readonly T[],
  clientId: string | null,
): readonly T[] {
  if (!session.interEntreprises) return inscriptions;
  if (clientId === null) return [];
  return inscriptions.filter((i) => payeurDe({ clientId: i.clientId, session }) === clientId);
}

/**
 * Le prix HT à annoncer au client de la session. Intra : le montant de la session, inchangé. Inter :
 * la somme des sièges de SES inscrits actifs, soit ce que totalisent leurs factures par inscription.
 */
export function prixDuClientCents(
  session: SessionEmployeurs & { readonly montantHtCents: number },
  inscriptions: ReadonlyArray<{
    readonly clientId: string | null;
    readonly statut: string;
    readonly montantHtCents: number | null;
  }>,
): number {
  if (!session.interEntreprises) return session.montantHtCents;
  return inscriptionsDuClient(session, inscriptions, session.clientId)
    .filter((i) => estInscriptionActive(i.statut))
    .reduce((total, i) => total + prixDeSiegeCents(session, i), 0);
}

/** Financements portés par la personne elle-même : l'absence d'employeur y est voulue. */
const FINANCE_PAR_LA_PERSONNE: ReadonlySet<FinancementType> = new Set(["cpf", "france_travail"]);

export interface RefusInscriptions {
  readonly ok: false;
  /** Pour l'écran : nomme les personnes et dit quoi saisir. */
  readonly motif: string;
  /** Pour les journaux techniques : le même refus, sans aucun nom de personne. */
  readonly motifJournal: string;
}

/**
 * Inter : les inscrits actifs dont on ne connaît pas l'employeur. Les taire remettrait au client
 * une pièce peut-être incomplète, les nommer divulguerait peut-être le salarié d'un autre : on
 * refuse tant que l'entreprise n'est pas saisie. `null` : rien à redire (toujours en intra).
 */
export function refusEntrepriseManquante(
  session: SessionEmployeurs & { readonly financementType: FinancementType | null },
  inscriptions: ReadonlyArray<{
    readonly clientId: string | null;
    readonly statut: string;
    readonly financementType: FinancementType | null;
    readonly trainee: { readonly nom: string; readonly prenom: string };
  }>,
  /** Facture : l'employeur est exigé même d'un inscrit sorti, qui peut encore être facturé. */
  options: { readonly memeSortis?: boolean } = {},
): RefusInscriptions | null {
  if (!session.interEntreprises) return null;
  const sansEntreprise = inscriptions.filter((i) => {
    if (options.memeSortis !== true && !estInscriptionActive(i.statut)) return false;
    if (payeurDe({ clientId: i.clientId, session }) !== null) return false;
    const financement = financementTypeEffectif(i.financementType, session.financementType);
    return financement === null || !FINANCE_PAR_LA_PERSONNE.has(financement);
  });
  if (sansEntreprise.length === 0) return null;
  const noms = sansEntreprise.map((i) => `${i.trainee.prenom} ${i.trainee.nom}`.trim()).join(", ");
  return {
    ok: false,
    motif:
      `Indiquez l'entreprise de : ${noms}. Cette session réunit plusieurs entreprises : le ` +
      "document ne peut nommer que les salariés de son client. À saisir sur la fiche de la " +
      "session, partie « Inter-entreprises », puis relancez.",
    motifJournal: `session inter-entreprises : ${sansEntreprise.length} inscription(s) sans entreprise`,
  };
}

/** Inter : aucun salarié de ce client n'est inscrit, donc ni nom ni effectif à annoncer. */
export function refusAucunSalarie(raisonSociale: string): RefusInscriptions {
  return {
    ok: false,
    motif:
      `Aucun salarié de ${raisonSociale} n'est inscrit à cette session inter-entreprises. ` +
      "Inscrivez ses salariés et indiquez leur entreprise sur la fiche de la session, partie " +
      "« Inter-entreprises », puis relancez.",
    motifJournal: "session inter-entreprises : aucun salarié du client inscrit",
  };
}

/**
 * Passage d'inter en intra : en intra, toutes les pièces nomment TOUS les inscrits. Refusé tant
 * qu'un inscrit actif relève d'une autre entreprise que celle de la session. Une inscription sans
 * entreprise reste acceptée : en intra, elle relève du client de la session.
 */
export function refusPassageIntra(
  clientIdSession: string | null,
  inscriptions: ReadonlyArray<{
    readonly clientId: string | null;
    readonly statut: string;
    readonly trainee: { readonly nom: string; readonly prenom: string };
  }>,
): RefusInscriptions | null {
  const autres = inscriptions.filter(
    (i) => estInscriptionActive(i.statut) && i.clientId !== null && i.clientId !== clientIdSession,
  );
  if (autres.length === 0) return null;
  const noms = autres.map((i) => `${i.trainee.prenom} ${i.trainee.nom}`.trim()).join(", ");
  return {
    ok: false,
    motif:
      `Cette session ne peut pas repasser en intra-entreprise : ${noms} relève(nt) d'une autre ` +
      "entreprise que le client de la session, et ses pièces les nommeraient. Corrigez leur " +
      "entreprise ou retirez leur inscription, puis recommencez.",
    motifJournal: `passage en intra : ${autres.length} inscription(s) d'une autre entreprise`,
  };
}
