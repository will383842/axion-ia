// Challenges d'apporteurs — actions de la console sur l'origine des ventes (lot 5-C1).
//
// Super administrateur seul : l'origine décide si une Journée compte pour une prime. Éteint avec
// `APPORTEUR_CHALLENGES_PALIERS_ENABLED`. L'écran qui les appelle vient avec la console d'origine.

"use server";

import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { lireJournees } from "./challenge-constat";
import { PrixMinimumNonRegle, prixMinimumJourneeCents } from "./challenge-reglages-defaut";
import {
  finEffective,
  journeeCompte,
  journeesAuPrixMinimum,
  jourParisDe,
  lireConditionDePrix,
  reglementExclutLAutoAchat,
  reglementExclutVentesAxion,
} from "./challenge-regles";
import { challengesConsoleActifs } from "./interrupteur-challenges-console";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { erreurNeutre } from "./nom-erreur-neutre";
import {
  corrigerOrigineVente,
  facturesEcarteesParOrigine,
  poserOrigineVente,
  type CodeErreurOrigine,
} from "./origine-vente";
import { reprendreOrigines, type BilanReprise } from "./origine-vente-reprise";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type CodeAction = CodeErreurOrigine | "eteint" | "session" | "role" | "technique";

const MESSAGES: Record<CodeAction, string> = {
  eteint: "La gestion de l'origine des ventes est éteinte.",
  session: "Session expirée : reconnectez-vous.",
  role: "Seul un super administrateur peut poser ou corriger l'origine d'une vente.",
  technique: "Opération impossible. Réessayez.",
  origine_inconnue: "Origine inconnue.",
  facture_inconnue: "Facture introuvable.",
  sans_commission: "Cette facture ne porte aucune commission d'apporteur.",
  preuve: "Indiquez la preuve (3 à 500 caractères) : ce n'est pas une Journée IA.",
  motif: "Indiquez un motif de 3 à 300 caractères.",
  deja_posee: "L'origine est déjà posée : utilisez la correction.",
  non_posee: "Aucune origine posée sur cette vente : posez-la d'abord.",
  inchangee: "La vente a déjà cette origine.",
  modifiee: "Une autre personne vient de changer cette origine : relisez-la avant de décider.",
  periode_constatee:
    "Cette vente compte déjà pour une prime validée : elle ne peut plus être retirée.",
};

export type ResultatAction<T = object> =
  ({ ok: true } & T) | { ok: false; code: CodeAction; message: string };

const refus = (code: CodeAction) => ({ ok: false as const, code, message: MESSAGES[code] });

async function superAdmin(): Promise<{ adminId: string } | CodeAction> {
  if (!challengesConsoleActifs() || !challengesPaliersActifs()) return "eteint";
  const session = await auth();
  if (!session?.user?.id) return "session";
  const role = (session.user as { role?: string }).role;
  if (!peutEngager(role, "valider_prime")) return "role";
  return { adminId: session.user.id };
}

function panne(err: unknown, action: string) {
  Sentry.captureException(erreurNeutre(err, "apporteurs"), { tags: { action } });
  return refus("technique");
}

export async function poserOrigineVenteAction(e: {
  factureId: string;
  origine: string;
  preuve?: string;
}): Promise<ResultatAction> {
  const s = await superAdmin();
  if (typeof s === "string") return refus(s);
  if (!UUID.test(String(e?.factureId))) return refus("facture_inconnue");
  try {
    const r = await poserOrigineVente({
      factureId: e.factureId,
      origine: e.origine,
      preuve: e.preuve,
      adminId: s.adminId,
      maintenant: new Date(),
    });
    return r.ok ? { ok: true } : refus(r.code);
  } catch (err) {
    return panne(err, "apporteurs-origine-poser");
  }
}

export async function corrigerOrigineVenteAction(e: {
  factureId: string;
  origine: string;
  motif: string;
  preuve?: string;
  attendue?: string;
  ecrituresVues?: number;
}): Promise<ResultatAction> {
  const s = await superAdmin();
  if (typeof s === "string") return refus(s);
  if (!UUID.test(String(e?.factureId))) return refus("facture_inconnue");
  try {
    const r = await corrigerOrigineVente({
      factureId: e.factureId,
      origine: e.origine,
      motif: e.motif,
      preuve: e.preuve,
      attendue: e.attendue,
      ecrituresVues: e.ecrituresVues,
      adminId: s.adminId,
      maintenant: new Date(),
    });
    return r.ok ? { ok: true } : refus(r.code);
  } catch (err) {
    return panne(err, "apporteurs-origine-corriger");
  }
}

export async function reprendreOriginesAction(): Promise<ResultatAction<{ bilan: BilanReprise }>> {
  const s = await superAdmin();
  if (typeof s === "string") return refus(s);
  try {
    return { ok: true, bilan: await reprendreOrigines(s.adminId, new Date()) };
  } catch (err) {
    return panne(err, "apporteurs-origine-reprise");
  }
}

export type MotifEcart =
  | "origine_axion"
  | "meme_siren"
  | "case_non_cochee"
  | "sans_devis"
  | "hors_delai_ou_impayee"
  | "prix_ou_remboursement";

export interface JourneeEcartee {
  motif: MotifEcart;
  /** Facture, ou devis quand la case « Journée IA » n'est pas cochée. */
  cibleId: string;
  apporteurId: string | null;
  jourFacture: string;
}

/** Les Journées de la période d'un challenge qui ne comptent pas, chacune avec sa raison. Lecture seule. */
export async function listerJourneesEcarteesAction(
  challengeId: string,
): Promise<ResultatAction<{ ecartees: JourneeEcartee[] }>> {
  const s = await superAdmin();
  if (typeof s === "string") return refus(s);
  if (!UUID.test(String(challengeId))) return refus("technique");
  try {
    const c = await prisma.challengeApporteur.findUnique({ where: { id: challengeId } });
    if (!c) return refus("technique");
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const debut = iso(c.debutLe);
    const fin = finEffective({
      debutLe: debut,
      finLe: iso(c.finLe),
      statut: c.statut,
      archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
    });
    const condition = lireConditionDePrix(c.reglement);
    let minimum: number | null = null;
    if (condition.etat !== "aucune") {
      // Le prix copié à la publication d'abord : changer le prix du serveur ne touche pas un challenge publié.
      const regle = c.prixNetMinimumCents ?? prixMinimumJourneeCents();
      if (condition.etat !== "minimum" || regle !== condition.cents)
        throw new PrixMinimumNonRegle();
      minimum = regle;
    }
    const excluAutoAchat = reglementExclutLAutoAchat(c.reglement);
    const { lues, nonReconnues } = await lireJournees(true);
    const dansLaPeriode = lues.filter((l) => l.jourFacture >= debut && l.jourFacture <= fin);
    const axion = reglementExclutVentesAxion(c.reglement)
      ? await facturesEcarteesParOrigine(dansLaPeriode.map((l) => l.factureCleId ?? l.factureId))
      : new Set<string>();
    const ecartees: JourneeEcartee[] = [];
    for (const l of dansLaPeriode) {
      const journees =
        minimum === null
          ? l.journees
          : journeesAuPrixMinimum(
              l.journeesDevis ?? l.journees,
              l.netJourneesCents === undefined ? l.netHtCents : (l.netJourneesCents ?? 0),
              minimum,
            );
      const motif: MotifEcart | null = axion.has(l.factureCleId ?? l.factureId)
        ? "origine_axion"
        : excluAutoAchat && l.autoAchat
          ? "meme_siren"
          : journees < 1
            ? "prix_ou_remboursement"
            : journeeCompte({
                  ...l,
                  debutLe: debut,
                  finLe: fin,
                  paiementJusquAu: c.paiementJusquAu ? iso(c.paiementJusquAu) : null,
                })
              ? null
              : "hors_delai_ou_impayee";
      if (motif)
        ecartees.push({
          motif,
          cibleId: l.factureId,
          apporteurId: l.apporteurId,
          jourFacture: l.jourFacture,
        });
    }
    for (const n of nonReconnues)
      if (n.jourFacture >= debut && n.jourFacture <= fin)
        ecartees.push({
          motif: n.motif,
          cibleId: n.cibleId,
          apporteurId: null,
          jourFacture: n.jourFacture,
        });
    return { ok: true, ecartees };
  } catch (err) {
    return panne(err, "apporteurs-origine-ecartees");
  }
}
