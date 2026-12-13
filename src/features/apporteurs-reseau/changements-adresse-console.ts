/**
 * Changements d'adresse e-mail d'un apporteur, LUS pour la console (lot 4 du plan 2026-12-12).
 *
 * Lecture seule. Les adresses sont affichées MASQUÉES (`n***@domaine`, colonnes `ancien_masque` /
 * `nouveau_masque`) comme le reste de la console : aucune adresse en clair n'est lue ni rendue ici. Une table
 * absente (P2021, fenêtre entre le worker et l'application) donne un historique vide, jamais une erreur ; une
 * autre panne est signalée par `panne` sans casser la fiche.
 *
 * ⚠️ Ce module importe `server-only` : jamais atteint par le worker.
 */

import "server-only";

import { prisma } from "@/lib/prisma";

import { dernierChangementAdresse } from "./changement-email-blocages";
import {
  FENETRE_ALERTE_IBAN_MS,
  MOTIF_OPPOSITION_SANS_RETOUR,
  confirmationExpiree,
  echeanceConfirmation,
} from "./changement-email-regles";

const LIGNES_MAX = 20;

export interface LigneChangementAdresse {
  readonly id: string;
  /** Date de la demande. */
  readonly demandeeAt: Date;
  readonly confirmeeAt: Date | null;
  /** Date de l'opposition (« Ce n'est pas moi ») si elle a eu lieu. */
  readonly opposeeAt: Date | null;
  /** Opposition « sans retour » : accès coupé, adresse de la fiche douteuse, à vérifier puis corriger. */
  readonly aVerifier: boolean;
  readonly origine: string;
  /** Nom de l'administrateur (origine console), sinon `null`. */
  readonly nomAdmin: string | null;
  readonly ancienMasque: string;
  readonly nouveauMasque: string;
  readonly statut: string;
}

export interface ChangementsAdresseConsole {
  readonly lignes: readonly LigneChangementAdresse[];
  /** La demande en attente de confirmation (la seule ouverte), si elle n'a pas expiré. */
  readonly enAttente: { nouveauMasque: string; demandeeAt: Date; echeance: Date } | null;
  readonly panne: boolean;
}

const VIDE: ChangementsAdresseConsole = { lignes: [], enAttente: null, panne: false };

function tableAbsente(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2021";
}

export async function lireChangementsAdresse(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<ChangementsAdresseConsole> {
  try {
    const rows = await prisma.apporteurChangementEmail.findMany({
      where: { apporteurId },
      orderBy: { demandeeAt: "desc" },
      take: LIGNES_MAX,
      select: {
        id: true,
        statut: true,
        origine: true,
        acteurId: true,
        ancienMasque: true,
        nouveauMasque: true,
        demandeeAt: true,
        confirmeeAt: true,
        opposeeAt: true,
        motifAbandon: true,
      },
    });
    if (rows.length === 0) return VIDE;
    const ids = [...new Set(rows.map((r) => r.acteurId).filter((x): x is string => !!x))];
    const admins = ids.length
      ? await prisma.adminUser.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        })
      : [];
    const noms = new Map(admins.map((a) => [a.id, a.name]));
    // La marque « à vérifier » ne vaut que tant qu'aucune correction console postérieure ne l'a levée.
    const derniereConsole = rows
      .filter((r) => r.origine === "console" && r.statut === "confirmee" && r.confirmeeAt)
      .reduce((max, r) => Math.max(max, r.confirmeeAt!.getTime()), Number.NEGATIVE_INFINITY);
    const lignes = rows.map((r) => ({
      id: r.id,
      demandeeAt: r.demandeeAt,
      confirmeeAt: r.confirmeeAt,
      opposeeAt: r.opposeeAt,
      aVerifier:
        r.motifAbandon === MOTIF_OPPOSITION_SANS_RETOUR &&
        (r.opposeeAt?.getTime() ?? Number.NEGATIVE_INFINITY) > derniereConsole,
      origine: r.origine,
      nomAdmin: r.acteurId ? (noms.get(r.acteurId) ?? null) : null,
      ancienMasque: r.ancienMasque,
      nouveauMasque: r.nouveauMasque,
      statut: r.statut,
    }));
    const ouverte = lignes.find(
      (l) =>
        l.statut === "a_confirmer" &&
        !confirmationExpiree({ statut: "a_confirmer", demandeeAt: l.demandeeAt }, maintenant),
    );
    return {
      lignes,
      enAttente: ouverte
        ? {
            nouveauMasque: ouverte.nouveauMasque,
            demandeeAt: ouverte.demandeeAt,
            echeance: echeanceConfirmation(ouverte.demandeeAt),
          }
        : null,
      panne: false,
    };
  } catch (err) {
    if (tableAbsente(err)) return VIDE;
    return { lignes: [], enAttente: null, panne: true };
  }
}

/**
 * La date du dernier changement d'adresse EFFECTIF (confirmé, ou remis en arrière : daté par l'opposition) de moins
 * de 30 jours, pour l'alerte de l'écran de validation d'IBAN ; `null` sinon, ou si la table n'existe pas encore.
 * Ne rend que la date.
 */
export async function adresseChangeeDepuisMoinsDe30Jours(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<Date | null> {
  return dernierChangementAdresse(
    apporteurId,
    new Date(maintenant.getTime() - FENETRE_ALERTE_IBAN_MS),
  );
}
