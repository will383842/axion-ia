/**
 * Contrôles d'un contact noté par l'apporteur, une fois le SIRET connu : une SEULE fonction, rejouée à l'identique par
 * le geste « contact » (`appel-gestes.ts`) et par l'ajout du SIRET par l'équipe (`gestes-equipe.ts`).
 *
 * Elle lit avec `tx` (la transaction Serializable de l'appelant, verrous déjà tenus) et n'écrit que la présentation :
 * la ligne de la demande reste écrite par l'appelant. Aucune trace, aucun message ici.
 * Sans `server-only` : la logique se teste sans Next.
 */
import {
  lireEtablissements,
  memePerimetre,
} from "@/features/apporteurs-reseau/etablissement-presentation";
import { perimetreOccupe } from "@/features/apporteurs-reseau/occupation";
import { finReservation } from "@/features/apporteurs-reseau/regle-attribution";
import type { prisma } from "@/lib/prisma";

import { reserverPresentation } from "./appel-reservation";
import { occupeeParUnAutre } from "./garde-occupation";

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

const SIREN = /^\d{9}$/;
const sirenNet = (v: string | null | undefined): string | null => {
  const t = typeof v === "string" ? v.trim() : "";
  return t !== "" && SIREN.test(t) ? t : null;
};

/**
 * Contrôle d'apporteur commun à la prise, à l'essai et au contact : signé, non refusé, non résilié, non effacé, sans retrait
 * ouvert, et SIREN différent de celui de la demande (deux SIREN vides ne sont JAMAIS « le même »).
 * `sirenExige` : la PRISE exige un SIREN exploitable (pas de contrat actif sans lui) ; l'essai et le contact d'un client
 * déjà pris, non : un SIREN seulement devenu inactif bloque les nouvelles prises, pas la suite d'une prise déjà faite.
 */
export async function apporteurAutorise(
  tx: Tx,
  apporteurId: string,
  sirenDemande: string | null,
  sirenExige: boolean,
): Promise<boolean> {
  const a = await tx.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { statut: true, siren: true, refuseAt: true, resilieAt: true, effaceLe: true },
  });
  if (!a || a.statut !== "signe" || a.refuseAt || a.resilieAt || a.effaceLe) return false;
  const retrait = await tx.apporteurReseauRetrait.findUnique({
    where: { apporteurId },
    select: { remisLe: true },
  });
  if (retrait && !retrait.remisLe) return false;
  const sirenApporteur = sirenNet(a.siren);
  if (!sirenApporteur) return !sirenExige;
  return !(sirenDemande !== null && sirenDemande === sirenApporteur);
}

/** Présentation de cet apporteur sur le même périmètre, déjà réservée ou suivie : on la lie, on n'en crée pas. */
export async function presentationExistante(
  tx: Tx,
  apporteurId: string,
  siren: string,
  siret: string,
): Promise<string | null> {
  const ps = await tx.presentationEntreprise.findMany({
    where: { apporteurId, siren, statut: { in: ["reservee", "confirmee"] } },
    select: { id: true },
    orderBy: { recueAt: "asc" },
  });
  if (ps.length === 0) return null;
  const etabs = await lireEtablissements(
    ps.map((p) => p.id),
    tx as never,
  );
  const moi = { siret, entreprise: false, exclus: [] as string[] };
  for (const p of ps) {
    const e = etabs.get(p.id);
    if (e && memePerimetre(moi, e)) return p.id;
  }
  return null;
}

/** Pourquoi aucune présentation n'est posée (codes fermés, sans donnée personnelle). */
export type MotifATrancher = "non_habilite" | "occupee" | "reservation_finie" | "appel_examine";

export interface IssueContact {
  /** Présentation liée ou créée ; `null` : aucune. */
  presentationId: string | null;
  affectation: "gardee" | "a_trancher";
  /** Renseigné seulement quand `affectation = a_trancher`. */
  motif: MotifATrancher | null;
  /** Vrai : la présentation vient d'être créée par cet appel (pas une présentation déjà là). */
  creee: boolean;
}

export interface EntreeControlesContact {
  apporteurId: string;
  demandeId: string;
  submissionId: string;
  siren: string;
  siret: string;
  /**
   * Date de déclaration du contact : la présentation la porte (`recueAt`) et ses délais en partent. Pour le geste
   * « contact » elle vaut `maintenant` ; pour un SIRET trouvé après, c'est la `declareAt` de la ligne du journal.
   */
  declareAt: Date;
  maintenant: Date;
  /** Contrôle posé sur la ligne du contact : `doute` ou `non_retenue` ne réserve rien. */
  controle?: string | null;
}

/**
 * Rejoue les contrôles du contact : habilitation, présentation existante, périmètre occupé, pris par un autre, puis
 * réserve. Rend l'issue ; n'écrit que la présentation (et sa réservation).
 */
export async function controlerEtReserverContact(
  tx: Tx,
  e: EntreeControlesContact,
): Promise<IssueContact> {
  const aTrancher = (motif: MotifATrancher): IssueContact => ({
    presentationId: null,
    affectation: "a_trancher",
    motif,
    creee: false,
  });
  if (e.controle === "doute" || e.controle === "non_retenue") return aTrancher("appel_examine");
  // L'apporteur peut avoir changé depuis la prise (résilié, retrait…) : journal gardé, aucune présentation, l'équipe tranche.
  const habilite = await apporteurAutorise(tx, e.apporteurId, e.siren, false);
  if (!habilite) return aTrancher("non_habilite");
  const existante = await presentationExistante(tx, e.apporteurId, e.siren, e.siret);
  if (existante) {
    // liée telle quelle : ses dates ne bougent pas
    return { presentationId: existante, affectation: "gardee", motif: null, creee: false };
  }
  if (
    (await perimetreOccupe(
      tx as never,
      { siren: e.siren, siret: e.siret, entreprise: false },
      e.maintenant,
      { saufApporteurId: e.apporteurId, saufDemandeId: e.demandeId },
    )) ||
    (await occupeeParUnAutre(tx as never, {
      siren: e.siren,
      siret: e.siret,
      apporteurId: e.apporteurId,
      maintenant: e.maintenant,
    }))
  )
    return aTrancher("occupee");
  // Réservation datée du contact et déjà finie : rien à poser (jamais pour un contact noté à l'instant).
  if (
    e.declareAt.getTime() < e.maintenant.getTime() &&
    finReservation(e.declareAt).getTime() <= e.maintenant.getTime()
  )
    return aTrancher("reservation_finie");
  const presentationId = await reserverPresentation(
    tx,
    { submissionId: e.submissionId, siret: e.siret },
    e.siren,
    e.apporteurId,
    e.declareAt,
  );
  return { presentationId, affectation: "gardee", motif: null, creee: true };
}
