// « Présenter un contact : ce que vous touchez » (lot 5-F4). SERVEUR, lecture seule, pour UN apporteur.
//
// Réglage éteint : `null` SANS AUCUNE LECTURE. Rien de la personne présentée ne sort d'ici : ni nom, ni
// commande, ni date, ni montant calculé sur ses ventes (contrat, articles 4.6 et 4.8.7). Seules les primes
// de la personne qui ouvre la page sont lues. Aucun calcul neuf : la commission et la part de 10 % sont
// celles de `regles.ts`.

import {
  CARENCE_JOURS_DEFAUT,
  departReel,
  FENETRE_MOIS_DEFAUT,
  PLAFOND_PRESENTES_DEFAUT,
} from "@/features/apporteurs-reseau/challenge-cooptation";
import { lireReglementChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";
import { challengesCooptationActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-cooptation";
import { apporteursCouvertsParLesPrimes } from "@/features/apporteurs-reseau/primes-contrat-en-vigueur";
import {
  ajouterMois,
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
  /** Premier et dernier jour de signature du contrat de la personne présentée (AAAA-MM-JJ). */
  readonly signatureDu: string;
  readonly signatureAu: string;
  /** Faux : plus de nouvelle personne, mais les Journées déjà commandées à temps comptent encore. */
  readonly ouverte: boolean;
}

export interface LigneExemple {
  readonly journees: number;
  /** La commission de la personne présentée, sur laquelle porte la part. */
  readonly commissionCents: number;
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
  /**
   * Côté présenté : la prime qui lui est encore ouverte. Nul : son contrat ou sa date de
   * signature ne l'ouvrent pas, ou sa prime existe déjà. Rien n'est alors promis.
   */
  readonly pourMoi:
    | (Pick<OffrePresentation, "seuil" | "primeHtCents"> & {
        /** Dernier jour de commande qui compte (AAAA-MM-JJ). */
        readonly commandesJusquAu: string;
      })
    | null;
  /** La personne qui ouvre la page a elle-même été présentée. Jamais par qui. */
  readonly estPresente: boolean;
  /** Faux seulement quand on SAIT que son contrat ne prévoit pas ces primes. */
  readonly contratCouvre: boolean;
  /** Prime reçue pour avoir été présenté. */
  readonly primePresente: MaPrimePresentation | null;
  /** Primes VALIDÉES pour avoir présenté, sans dire pour qui (article 4.8.7 : seul le versement informe). */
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
    return {
      journees,
      commissionCents: commission,
      partCents,
      primeCents,
      totalCents: partCents + primeCents,
    };
  });
}

/** Les offres publiées et visibles, celle encore ouverte d'abord. */
async function offresPubliees(aujourdhui: string): Promise<OffrePresentation[]> {
  const jour = new Date(`${aujourdhui}T00:00:00.000Z`);
  const lus = await prisma.challengeApporteur.findMany({
    where: {
      niveau: "cooptation",
      statut: "publie",
      publieAt: { not: null },
      suspenduLe: null,
      OR: [{ finLe: { gte: jour } }, { paiementJusquAu: { gte: jour } }],
    },
    orderBy: { debutLe: "asc" },
    select: {
      id: true,
      debutLe: true,
      finLe: true,
      publieAt: true,
      seuil: true,
      primeHtCents: true,
      fenetreMois: true,
      carenceJours: true,
      plafondBeneficiaires: true,
    },
  });
  const offres: OffrePresentation[] = [];
  for (const c of lus) {
    // Même visibilité que le règlement (l'affiche, elle, tait toujours ce genre de challenge).
    if (!(await lireReglementChallenge(c.id, aujourdhui))) continue;
    const signatureAu = c.finLe.toISOString().slice(0, 10);
    offres.push({
      reglementId: c.id,
      seuil: c.seuil,
      primeHtCents: c.primeHtCents,
      fenetreMois: c.fenetreMois ?? FENETRE_MOIS_DEFAUT,
      carenceJours: c.carenceJours ?? CARENCE_JOURS_DEFAUT,
      plafond: c.plafondBeneficiaires ?? PLAFOND_PRESENTES_DEFAUT,
      signatureDu: departReel(c),
      signatureAu,
      ouverte: signatureAu >= aujourdhui,
    });
  }
  return offres.sort((x, y) => Number(y.ouverte) - Number(x.ouverte));
}

/** `null` : réglage éteint. `"erreur"` : une lecture a échoué. */
export async function lireGainsPresentation(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<GainsPresentation | "erreur" | null> {
  if (!challengesCooptationActifs()) return null;
  try {
    const [offres, lien, primes, fiche] = await Promise.all([
      offresPubliees(jourParisDe(maintenant)),
      prisma.presentationContact.findUnique({
        where: { presenteId: apporteurId },
        select: { presentateurId: true, coupeLe: true },
      }),
      prisma.challengePrime.findMany({
        where: {
          apporteurId,
          presenteId: { not: null },
          // À valider ou refusée, la prime de qui présente dirait l'activité de l'autre avant tout versement.
          OR: [{ statut: "validee" }, { statut: "a_valider", presenteId: apporteurId }],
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
        select: { id: true, signatureApporteur: true, signeParSocieteAt: true },
      }),
    ]);
    const couverts = fiche ? await apporteursCouvertsParLesPrimes([fiche], maintenant) : null;
    const vue = (p: (typeof primes)[number]): MaPrimePresentation => ({
      montantHtCents: p.montantCorrigeHtCents ?? p.montantHtCents,
      etat: p.statut === "validee" ? "validee" : "enregistree",
    });
    const sienne = primes.find((p) => p.presenteId === apporteurId);
    const contratCouvre = couverts === null || couverts.has(apporteurId);
    const signeLe = fiche?.signeParSocieteAt ? jourParisDe(fiche.signeParSocieteAt) : null;
    const offre = offres[0] ?? null;
    const estPresente = Boolean(lien?.presentateurId && !lien.coupeLe);
    const pourLui =
      signeLe && offres.find((o) => signeLe >= o.signatureDu && signeLe <= o.signatureAu);
    return {
      offre,
      pourMoi:
        estPresente && pourLui && couverts?.has(apporteurId) && !sienne
          ? {
              seuil: pourLui.seuil,
              primeHtCents: pourLui.primeHtCents,
              commandesJusquAu: ajouterMois(new Date(`${signeLe}T00:00:00Z`), pourLui.fenetreMois)
                .toISOString()
                .slice(0, 10),
            }
          : null,
      exemples: exemplesDeGains(offre),
      estPresente,
      contratCouvre,
      primePresente: sienne ? vue(sienne) : null,
      primesParrain: primes.filter((p) => p.presenteId !== apporteurId).map(vue),
    };
  } catch (err) {
    capturerException(err, { tags: { action: "apporteurs", step: "presentation-gains" } });
    return "erreur";
  }
}
