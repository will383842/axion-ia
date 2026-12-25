/**
 * Réseau d'apporteurs — une déclaration d'un AUTRE apporteur pendant la proposition ou l'option d'une demande
 * `appel_v4` (régime « appel réel »).
 *
 * Deux outils, appelés par `creerPresentation` DANS sa transaction Serializable, après le verrou SIREN (première
 * requête), toutes lectures par `tx` :
 *   1. `lireDemandesAppelOuvertes` : les demandes `appel_v4` du périmètre dont la proposition est ouverte (promesse
 *      client, heure limite à venir) ou dont l'option/l'essai tient la place (même échue, tant qu'elle n'est pas
 *      balayée), plus les propositions échues mais pas encore balayées par l'échéance (`echeance-appel.ts`).
 *      Le titulaire lui-même est refusé si l'une d'elles est « bloquante » et à lui ;
 *   2. `cloreDemandesPourAutreDeclaration` : si la déclaration RÉSERVE l'entreprise, chaque demande ouverte d'un
 *      autre titulaire est close : `appelEtat` terminal (libère l'index unique partiel), `repriseAt` = réception de la
 *      déclaration, `repriseMotif` = `autre_declaration`, `reprisePar` = `systeme`. Aucune prise en charge par
 *      Axion-IA.com : l'échéance ne lit plus une ligne reprise, et sa réparation ne lit que l'état `echue`.
 *
 * Jugement de périmètre : `memePerimetre` (une déclaration « toute l'entreprise » ferme les options de ses
 * établissements ; deux SIRET différents ne se gênent pas). On ne nomme jamais personne : les identifiants rendus
 * ne servent qu'à la trace et à l'espace du titulaire, après la transaction.
 *
 * Atteint côté serveur ; aucun `server-only` (aucune dépendance lourde), comme `option-appel.ts`.
 */
import type { Prisma } from "../../../prisma/generated/client";

import { memePerimetre, siretValide, type Etablissement } from "./etablissement-presentation";
import { APPEL_ETATS_OCCUPANT, REGIME_APPEL_V4 } from "./option-appel";

/** État terminal d'une demande close par la déclaration d'un autre (colonne `appel_etat`, 16 caractères au plus). */
export const ETAT_APPEL_CLOSE_AUTRE = "close_autre";
/** Motif de reprise (colonne `reprise_motif`, 20 caractères au plus). */
export const MOTIF_REPRISE_AUTRE_DECLARATION = "autre_declaration";
/** Trace écrite après la transaction, pour chaque demande close. */
export const ACTION_CLOSE_AUTRE_DECLARATION = "demande.appel_close_autre_declaration";

/** Une clôture n'a pas pris (une demande a changé pendant la déclaration) : rien n'est écrit, on peut réessayer. */
export const MESSAGE_CLOTURE_PERDUE =
  "La situation de cette entreprise vient de changer : réessayez dans un instant.";

/** Le refus du titulaire lui-même : il est renvoyé à sa demande. */
export const MESSAGE_DEMANDE_EN_COURS =
  "Cette entreprise vous a été proposée par une demande en cours : suivez-la depuis « Demandes » dans votre espace.";

export type DbClotureAppel = {
  teamMemberDemande: Pick<Prisma.TeamMemberDemandeDelegate, "findMany" | "updateMany">;
};

export interface DemandeAppelOuverte {
  id: string;
  memberId: string;
  apporteurId: string | null;
  siret: string | null;
  appelEtat: string | null;
  appelJusquAt: Date | null;
  gardeJusquAt: Date | null;
  /** Proposition à venir, ou option/essai (même échue) : refuse le titulaire. Faux : proposition échue non balayée. */
  bloquante: boolean;
}

/** Une écriture de clôture n'a pas pris (impossible sous le verrou SIREN) : toute la déclaration est annulée. */
export class ClotureAppelPerdue extends Error {
  constructor() {
    super("cloture-autre-declaration : écriture conditionnelle perdue");
    this.name = "ClotureAppelPerdue";
  }
}

const net = (v: string | null | undefined): string | null => {
  const t = typeof v === "string" ? v.trim() : "";
  return t === "" ? null : t;
};

const SELECTION = {
  id: true,
  memberId: true,
  apporteurId: true,
  siret: true,
  appelEtat: true,
  appelJusquAt: true,
  gardeJusquAt: true,
  promesseClientAt: true,
} as const;

/**
 * Les demandes `appel_v4` ouvertes sur le périmètre (`siret` vide = toute l'entreprise). Toutes lectures par `tx`.
 * Délégué absent : erreur (échec fermé chez l'appelant, comme `offreOuOptionOuverte`).
 */
export async function lireDemandesAppelOuvertes(
  tx: DbClotureAppel,
  e: { siren: string; siret: string | null; maintenant: Date },
): Promise<DemandeAppelOuverte[]> {
  const siren = net(e.siren);
  if (!siren || !/^\d{9}$/.test(siren)) return [];
  if (typeof tx.teamMemberDemande?.findMany !== "function")
    throw new Error("delegue teamMemberDemande absent");
  const moi: Etablissement = { siret: net(e.siret), entreprise: net(e.siret) === null, exclus: [] };
  const lignes = await tx.teamMemberDemande.findMany({
    where: {
      regime: REGIME_APPEL_V4,
      repriseAt: null,
      appelContactId: null,
      ...(moi.siret !== null ? { siret: moi.siret } : {}),
      AND: [
        {
          OR: [
            { siren },
            // Une demande posée sur un SIRET sans SIREN : son SIREN est les 9 premiers chiffres de son SIRET (jugé plus bas).
            { siren: null, siret: { startsWith: siren } },
          ],
        },
        {
          OR: [
            // Option ou essai : la place est tenue, même échue, tant que l'échéance ne l'a pas balayée.
            { appelEtat: { in: [...APPEL_ETATS_OCCUPANT] } },
            // Proposition (offre faite au client), ouverte ou échue mais pas encore balayée.
            { appelEtat: null, promesseClientAt: { not: null }, rappelPersonneAt: null },
          ],
        },
      ],
    },
    select: { ...SELECTION, siren: true },
    orderBy: { id: "asc" },
    take: 100,
  });
  const t = e.maintenant.getTime();
  return (
    lignes
      // Sans SIREN, seul un SIRET valide, du bon SIREN, place la demande dans le périmètre.
      .filter((l) => {
        if (net(l.siren) !== null) return true;
        const sr = net(l.siret);
        return sr !== null && siretValide(sr) && sr.slice(0, 9) === siren;
      })
      .filter((l) => memePerimetre(moi, { siret: net(l.siret), entreprise: false, exclus: [] }))
      .map((l) => ({
        id: l.id,
        memberId: l.memberId,
        apporteurId: l.apporteurId,
        siret: l.siret,
        appelEtat: l.appelEtat,
        appelJusquAt: l.appelJusquAt,
        gardeJusquAt: l.gardeJusquAt,
        bloquante:
          l.appelEtat !== null || (l.gardeJusquAt !== null && l.gardeJusquAt.getTime() > t),
      }))
  );
}

/** La demande appartient-elle à cet apporteur ? Deux valeurs vides ne sont jamais « le même ». */
export function estDuTitulaire(d: Pick<DemandeAppelOuverte, "apporteurId">, apporteurId: string) {
  const a = net(d.apporteurId);
  return a !== null && a === net(apporteurId);
}

/**
 * Clôt, dans la transaction de la déclaration et sous son verrou SIREN, chaque demande ouverte d'un AUTRE titulaire.
 * Écriture conditionnelle (même état, pas de reprise, pas de contact) : si elle ne prend pas, `ClotureAppelPerdue`
 * annule toute la transaction (la déclaration n'est jamais écrite à moitié). Rend les demandes closes.
 */
export async function cloreDemandesPourAutreDeclaration(
  tx: DbClotureAppel,
  e: { ouvertes: readonly DemandeAppelOuverte[]; apporteurId: string; recueAt: Date },
): Promise<{ id: string; memberId: string }[]> {
  const closes: { id: string; memberId: string }[] = [];
  for (const d of e.ouvertes) {
    if (estDuTitulaire(d, e.apporteurId)) continue;
    const r = await tx.teamMemberDemande.updateMany({
      where: {
        id: d.id,
        regime: REGIME_APPEL_V4,
        repriseAt: null,
        appelContactId: null,
        appelEtat: d.appelEtat,
      },
      data: {
        appelEtat: ETAT_APPEL_CLOSE_AUTRE,
        repriseAt: e.recueAt,
        repriseMotif: MOTIF_REPRISE_AUTRE_DECLARATION,
        reprisePar: "systeme",
      },
    });
    if (r.count !== 1) throw new ClotureAppelPerdue();
    closes.push({ id: d.id, memberId: d.memberId });
  }
  return closes;
}

/**
 * Après la transaction : une trace par demande close (code seul, aucune donnée de personne, aucun nom). Ne lève jamais :
 * la déclaration et la clôture sont déjà écrites. Le titulaire l'apprend dans son espace (« Cette demande n'est plus
 * disponible. ») ; aucun gabarit d'e-mail existant ne dit ce texte sans en donner la cause, donc aucun e-mail ne part.
 */
export async function apresClotureAutreDeclaration(
  closes: readonly { id: string; memberId: string }[],
  db: { teamMemberEvent: Pick<Prisma.TeamMemberEventDelegate, "create"> } | null = null,
): Promise<void> {
  for (const c of closes) {
    try {
      const client = db ?? (await import("@/lib/prisma")).prisma;
      await client.teamMemberEvent.create({
        data: {
          memberId: c.memberId,
          action: ACTION_CLOSE_AUTRE_DECLARATION,
          actor: "systeme",
          details: { demandeId: c.id },
        },
      });
    } catch {
      console.error("[demandes-appel] trace de clôture non écrite");
    }
  }
}
