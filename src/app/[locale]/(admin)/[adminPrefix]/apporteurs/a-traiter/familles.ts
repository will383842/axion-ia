/**
 * « À traiter » — ce que les sept familles ajoutent aux files d'IMP-04 : les gestes qui n'avaient pas
 * de ligne et l'ancienneté du plus vieux. Lecture seule, des nombres et des dates, aucun nom.
 * Une lecture en panne rend `nombre: null` (« indisponible »), jamais un faux zéro.
 *
 * La pastille du menu reste la somme des files de `compteursATraiter()` : les lignes ajoutées ici n'y
 * entrent pas.
 */
import type { AjoutATraiter } from "@/components/admin/apporteurs/v10/ListeATraiter";
import { lireAnnulationsConsole } from "@/features/apporteurs-reseau/annulations-console";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { listerDemandesConsole } from "@/features/apporteurs-reseau/requetes-changements-iban";
import { idsRetires } from "@/features/apporteurs-reseau/retrait";
import { prisma } from "@/lib/prisma";
import {
  WHERE_COMMISSIONS_A_QUALIFIER,
  WHERE_COMMISSIONS_A_VERSER,
  type CleFileATraiter,
} from "@/server/admin/apporteurs-compteurs-a-traiter";

interface Mesure {
  nombre: number;
  plusAncien: Date | null;
}

/** La plus vieille date d'une liste (les vides sont ignorés), `null` si aucune. */
function plusVieille(dates: ReadonlyArray<Date | null>): Date | null {
  return dates.reduce<Date | null>((min, d) => (d && (!min || d < min) ? d : min), null);
}

const mesurer = (dates: ReadonlyArray<Date | null>): Mesure => ({
  nombre: dates.length,
  plusAncien: plusVieille(dates),
});

async function commissionLaPlusAncienne(
  where: typeof WHERE_COMMISSIONS_A_QUALIFIER | typeof WHERE_COMMISSIONS_A_VERSER,
): Promise<Date | null> {
  const c = await prisma.commissionApporteur.findFirst({
    where,
    orderBy: { creeAt: "asc" },
    select: { creeAt: true },
  });
  return c?.creeAt ?? null;
}

export async function lireComplementATraiter(
  base: string,
  maintenant: Date = new Date(),
): Promise<{ ajouts: AjoutATraiter[]; ages: Partial<Record<CleFileATraiter, Date | null>> }> {
  const ou = async (lecture: () => Promise<Mesure>): Promise<Mesure | null> =>
    lecture().catch(() => null);
  const retires = await idsRetires().catch(() => new Set<string>());
  const horsRetires = retires.size > 0 ? { notIn: [...retires] } : undefined;

  const [aQualifier, aVerser, contresigner, pieces, presentations, annulations, comptes, primes] =
    await Promise.all([
      commissionLaPlusAncienne(WHERE_COMMISSIONS_A_QUALIFIER).catch(() => null),
      commissionLaPlusAncienne(WHERE_COMMISSIONS_A_VERSER).catch(() => null),
      ou(async () => {
        const l = await prisma.apporteurReseau.findMany({
          where: {
            statut: "a_verifier",
            effaceLe: null,
            ...(horsRetires ? { id: horsRetires } : {}),
          },
          select: { signeParApporteurAt: true },
        });
        return mesurer(l.map((x) => x.signeParApporteurAt));
      }),
      // Même sélection que la pastille du menu « pièces à juger ».
      ou(async () => {
        const l = await prisma.pieceApporteur.findMany({
          where: {
            type: { in: ["vigilance", "immatriculation"] },
            statut: "deposee",
            remplaceeAt: null,
            purgeeAt: null,
            apporteur: { effaceLe: null },
            ...(horsRetires ? { apporteurId: horsRetires } : {}),
          },
          select: { deposeeAt: true },
        });
        return mesurer(l.map((x) => x.deposeeAt));
      }),
      ou(async () => {
        const l = await prisma.presentationEntreprise.findMany({
          where: { statut: "reservee", contactEnvoyeAt: null },
          select: { recueAt: true },
        });
        return mesurer(l.map((x) => x.recueAt));
      }),
      ou(async () => {
        const { aQualifier: l } = await lireAnnulationsConsole(maintenant);
        return mesurer(l.map((x) => x.constateeAt));
      }),
      ou(async () => {
        const l = await listerDemandesConsole();
        return mesurer(l.filter((x) => x.decidable).map((x) => x.demandeeAt));
      }),
      challengesConsoleActifs()
        ? ou(async () => {
            const l = await prisma.challengePrime.findMany({
              where: { statut: "a_valider" },
              select: { creeAt: true },
            });
            return mesurer(l.map((x) => x.creeAt));
          })
        : Promise.resolve(undefined),
    ]);

  const ligne = (
    cle: string,
    famille: AjoutATraiter["famille"],
    libelle: string,
    aide: string,
    chemin: string,
    m: Mesure | null,
  ): AjoutATraiter => ({
    cle,
    famille,
    libelle,
    aide,
    href: `${base}${chemin}`,
    nombre: m?.nombre ?? null,
    plusAncien: m?.plusAncien ?? null,
  });

  const ajouts: AjoutATraiter[] = [
    ligne(
      "dossiers-a-contresigner",
      "Dossiers",
      "Dossiers à contresigner",
      "Signés par l'apporteur, en attente de votre vérification.",
      "/apporteurs?onglet=a_verifier",
      contresigner,
    ),
    ligne(
      "pieces-a-juger",
      "Dossiers",
      "Pièces à juger",
      "Tous dossiers confondus ; la liste ouvre les actifs, triés par pièces à juger.",
      "/apporteurs?onglet=actifs&tri=pieces&sens=desc",
      pieces,
    ),
    ligne(
      "presentations-a-repondre",
      "Entreprises",
      "Présentations à répondre",
      "Entreprises présentées sans réponse.",
      "/apporteurs/entreprises",
      presentations,
    ),
    ligne(
      "annulations-a-qualifier",
      "Entreprises",
      "Rendez-vous annulés à qualifier",
      "Dire qui a annulé : la réservation reste retenue en attendant.",
      "/apporteurs/entreprises/annulations",
      annulations,
    ),
    ligne(
      "changements-de-compte",
      "Argent",
      "Changements de compte bancaire à décider",
      "Demandes confirmées dont le délai d'opposition est passé.",
      "/apporteurs/changements-de-compte",
      comptes,
    ),
  ];
  if (primes !== undefined) {
    ajouts.push(
      ligne(
        "primes-a-valider",
        "Challenges",
        "Primes de challenge à valider",
        "Ouvrez le challenge concerné pour décider.",
        "/apporteurs/challenges",
        primes,
      ),
    );
  }
  return { ajouts, ages: { "a-qualifier": aQualifier, "a-verser": aVerser } };
}
