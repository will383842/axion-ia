// « Présenter un contact : ce que vous touchez » (lot 5-F4). SERVEUR, lecture seule, pour UN apporteur.
//
// Réglage éteint : `null` SANS AUCUNE LECTURE. Rien de la personne présentée ne sort d'ici : ni nom, ni
// commande, ni date, ni montant calculé sur ses ventes (contrat, articles 4.6 et 4.8.7). Seules les primes
// de la personne qui ouvre la page sont lues. Aucun calcul neuf : la commission et la part de 10 % sont
// celles de `regles.ts`.

import {
  CARENCE_JOURS_DEFAUT,
  FENETRE_MOIS_DEFAUT,
  PLAFOND_PRESENTES_DEFAUT,
} from "@/features/apporteurs-reseau/challenge-cooptation";
import { lireAfficheChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";
import { challengesCooptationActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-cooptation";
import { apporteursCouvertsParLesPrimes } from "@/features/apporteurs-reseau/primes-contrat-en-vigueur";
import {
  commissionJourneeIaCents,
  partParrainage,
  PRIX_REFERENCE_JOURNEE_IA_CENTS,
} from "@/features/apporteurs-reseau/regles";
import { capturerException } from "@/lib/observability/sentry-capture";
import { prisma } from "@/lib/prisma";

export interface OffrePresentation {
  readonly reglementId: string;
  /** Nombre de Journées payées à partir duquel la prime naît. */
  readonly seuil: number;
  readonly primeHtCents: number;
  readonly fenetreMois: number;
  readonly carenceJours: number;
  readonly plafond: number;
}

export interface LigneExemple {
  readonly journees: number;
  readonly partCents: number;
  readonly primeCents: number;
  readonly totalCents: number;
}

export interface MaPrimePresentation {
  readonly montantHtCents: number | null;
  readonly etat: "enregistree" | "validee";
}

export interface GainsPresentation {
  /** Nul : aucune prime de présentation publiée. La part de 10 % reste décrite. */
  readonly offre: OffrePresentation | null;
  readonly exemples: readonly LigneExemple[];
  /** La personne qui ouvre la page a elle-même été présentée. Jamais par qui. */
  readonly estPresente: boolean;
  /** Faux seulement quand on SAIT que son contrat ne prévoit pas ces primes. */
  readonly contratCouvre: boolean;
  /** Prime reçue pour avoir été présenté. */
  readonly primePresente: MaPrimePresentation | null;
  /** Primes reçues pour avoir présenté, sans dire pour qui. */
  readonly primesParrain: readonly MaPrimePresentation[];
}

/**
 * Exemple : `n` Journées IA au prix de référence. La part de 10 % vient du calculateur du contrat ; la
 * prime, du challenge publié, une seule fois par personne présentée. Sans offre : part seule.
 */
export function exemplesDeGains(
  offre: Pick<OffrePresentation, "seuil" | "primeHtCents"> | null,
): LigneExemple[] {
  const jour = new Date(0);
  const dernier = Math.max(2, offre?.seuil ?? 0);
  return Array.from({ length: Math.min(dernier, 4) }, (_, i) => {
    const journees = i + 1;
    const commission = commissionJourneeIaCents(
      PRIX_REFERENCE_JOURNEE_IA_CENTS * journees,
      journees,
    );
    const partCents = partParrainage({
      commissionFilleulCents: commission,
      filleulSigneAt: jour,
      commandeSigneeAt: jour,
    });
    const primeCents = offre && journees >= offre.seuil ? offre.primeHtCents : 0;
    return { journees, partCents, primeCents, totalCents: partCents + primeCents };
  });
}

async function offrePubliee(aujourdhui: string): Promise<OffrePresentation | null> {
  const c = await prisma.challengeApporteur.findFirst({
    where: {
      niveau: "cooptation",
      statut: "publie",
      publieAt: { not: null },
      suspenduLe: null,
      finLe: { gte: new Date(`${aujourdhui}T00:00:00.000Z`) },
    },
    orderBy: { debutLe: "asc" },
    select: {
      id: true,
      seuil: true,
      primeHtCents: true,
      fenetreMois: true,
      carenceJours: true,
      plafondBeneficiaires: true,
    },
  });
  // Même règle de visibilité que le règlement : un challenge pas encore annoncé ne se montre pas.
  if (!c || !(await lireAfficheChallenge(c.id, aujourdhui))) return null;
  return {
    reglementId: c.id,
    seuil: c.seuil,
    primeHtCents: c.primeHtCents,
    fenetreMois: c.fenetreMois ?? FENETRE_MOIS_DEFAUT,
    carenceJours: c.carenceJours ?? CARENCE_JOURS_DEFAUT,
    plafond: c.plafondBeneficiaires ?? PLAFOND_PRESENTES_DEFAUT,
  };
}

/** `null` : réglage éteint. `"erreur"` : une lecture a échoué. */
export async function lireGainsPresentation(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<GainsPresentation | "erreur" | null> {
  if (!challengesCooptationActifs()) return null;
  try {
    const [offre, lien, primes, fiche] = await Promise.all([
      offrePubliee(jourParisDe(maintenant)),
      prisma.presentationContact.findUnique({
        where: { presenteId: apporteurId },
        select: { presentateurId: true, coupeLe: true },
      }),
      prisma.challengePrime.findMany({
        where: {
          apporteurId,
          presenteId: { not: null },
          statut: { in: ["a_valider", "validee"] },
        },
        orderBy: { creeAt: "asc" },
        select: {
          presenteId: true,
          statut: true,
          montantHtCents: true,
          montantCorrigeHtCents: true,
        },
      }),
      prisma.apporteurReseau.findUnique({
        where: { id: apporteurId },
        select: { id: true, signatureApporteur: true },
      }),
    ]);
    const couverts = fiche ? await apporteursCouvertsParLesPrimes([fiche], maintenant) : null;
    const vue = (p: (typeof primes)[number]): MaPrimePresentation => ({
      montantHtCents: p.montantCorrigeHtCents ?? p.montantHtCents,
      etat: p.statut === "validee" ? "validee" : "enregistree",
    });
    const sienne = primes.find((p) => p.presenteId === apporteurId);
    return {
      offre,
      exemples: exemplesDeGains(offre),
      estPresente: Boolean(lien?.presentateurId && !lien.coupeLe),
      contratCouvre: couverts === null || couverts.has(apporteurId),
      primePresente: sienne ? vue(sienne) : null,
      primesParrain: primes.filter((p) => p.presenteId !== apporteurId).map(vue),
    };
  } catch (err) {
    capturerException(err, { tags: { action: "apporteurs", step: "presentation-gains" } });
    return "erreur";
  }
}
