/**
 * Challenges d'apporteurs — ce que le PUBLIC peut lire : les challenges publiés en cours.
 *
 * Aucune donnée d'apporteur n'est lue : ni nom, ni compteur, ni prime. Jamais un brouillon ni un
 * archivé. La base n'a aucune marque « essai » : un challenge d'essai ne se publie donc jamais sur
 * le vrai site, seulement en bac à sable.
 *
 * JAMAIS un montant de prime : ni dans le type, ni dans une phrase (`citeUneSomme` écarte le
 * challenge). Un challenge sans règlement lisible n'est pas rendu du tout. Ne lève jamais : liste vide
 * à la place.
 */
import { prisma } from "@/lib/prisma";

import { reglementDitNonCumul } from "./challenge-encart";
import { chargerReferences } from "./challenge-periode-personne";
import { colonnesNiveaux, lireNiveauxMontres } from "./challenge-niveaux";
import {
  CRITERES_CHALLENGE,
  jourEnLettres,
  jourParisDe,
  LIBELLE_PRODUIT_PLURIEL,
  lireConditionDePrix,
  periodeEnLettres,
  PRODUITS_CHALLENGE,
  type ProduitChallenge,
} from "./challenge-regles";
import { formulesInterdites } from "./challenge-textes-interdits";
import { challengesPagePubliqueActifs } from "./interrupteur-challenges-page-publique";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";

/** Un titre public ne promet rien : « garanti » et « offert », accords compris. */
const TITRE_QUI_PROMET = /(?<!\p{L})(garanti|offert)e?s?(?!\p{L})/iu;

/** Un chiffre suivi d'une monnaie ou de « HT » (espaces insécables comprises, « k » et « M » aussi). */
const SOMME = /\d\s*(?:[kKM]\s*)?(?:€|(?:HT|EUR|euros?)(?!\p{L}))/u;

/** Garde de sortie de la page publique : une phrase qui cite une somme ne sort jamais. */
export const citeUneSomme = (phrase: string): boolean => SOMME.test(phrase);

export type ChallengePublic = {
  titre: string;
  /** « AAAA-MM-JJ », jour de Paris, inclus. */
  premierJour: string;
  /** « AAAA-MM-JJ », jour de Paris, inclus. */
  dernierJour: string;
  /** À montrer avec le challenge, toujours. Aucune ne cite une somme. */
  conditions: readonly string[];
  /** Réservé : « Après vos N premiers jours », N lu sur « Premiers pas ». Absent sinon. */
  etiquette?: string;
};

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

function conditionsDe(c: {
  produit: ProduitChallenge;
  premierJour: string;
  dernierJour: string;
  paiementJusquAu: string | null;
  reglement: string;
  prixMinimum: boolean;
}): string[] {
  const produits = LIBELLE_PRODUIT_PLURIEL[c.produit];
  return [
    `Seules comptent les ${produits} que vous apportez, à des entreprises qui vous sont attribuées selon votre contrat.`,
    `Elles doivent être facturées ${periodeEnLettres(c.premierJour, c.dernierJour)} et payées en entier.`,
    ...(c.paiementJusquAu
      ? [`Le paiement doit être reçu au plus tard le ${jourEnLettres(c.paiementJusquAu, true)}.`]
      : []),
    ...(c.prixMinimum ? ["Un prix minimum peut s’appliquer : il est dans le règlement."] : []),
    // Le visiteur n'a pas d'espace : la phrase de l'encart (`challenge-encart.ts`) est adaptée.
    "Montant hors taxes. La prime est versée si toutes les conditions du règlement sont remplies. Chaque apporteur peut lire le règlement dans son espace : lui seul fait foi.",
    ...(reglementDitNonCumul(c.reglement)
      ? ["Cette prime ne se cumule pas avec une autre prime de challenge sur la même période."]
      : []),
  ];
}

/** Écarte un challenge publié en le disant au journal, sans son titre. */
function ecarter(): [] {
  console.warn("[challenge] challenge publié non affiché au public : règle ou texte refusé");
  return [];
}

/** « Premiers pas » tel qu'on peut le dire à qui n'a pas signé : JAMAIS un montant. */
export type PremiersPasPublic = { titre: string; dureeJours: number };

/**
 * « Premiers pas » ouvert au jour `jour` (« AAAA-MM-JJ », Paris) : challenge de démarrage publié, non
 * suspendu, jour compris entre le départ au plus tôt et le dernier jour d'entrée, durée remplie, titre et
 * règlement admis. Ne lit pas le réglage de la page publique (l'e-mail du contrat s'en passe). Ne lève
 * jamais : `null` à la place.
 */
export async function lirePremiersPasOuverts(jour: string): Promise<PremiersPasPublic | null> {
  // Niveaux éteints : « Premiers pas » ne se constate pas, on n'en dit rien.
  if (!challengesPaliersActifs()) return null;
  try {
    const leJour = new Date(`${jour}T00:00:00.000Z`);
    const lignes = await prisma.challengeApporteur.findMany({
      where: {
        statut: "publie",
        niveau: "demarrage",
        suspenduLe: null,
        dureeIndividuelleJours: { not: null },
        departAuPlusTotLe: { lte: leJour },
        entrantsJusquAu: { gte: leJour },
        finLe: { gte: leJour },
      },
      orderBy: [{ debutLe: "asc" }, { id: "asc" }],
      select: {
        titre: true,
        reglement: true,
        statut: true,
        niveau: true,
        suspenduLe: true,
        dureeIndividuelleJours: true,
        departAuPlusTotLe: true,
        entrantsJusquAu: true,
        finLe: true,
      },
    });
    for (const c of lignes) {
      // Mêmes conditions que la requête, redites ici : rien ne se dit sur une ligne douteuse.
      if (c.statut !== "publie" || c.niveau !== "demarrage" || c.suspenduLe) continue;
      const dureeJours = c.dureeIndividuelleJours;
      if (!dureeJours || dureeJours < 1) continue;
      if (!c.departAuPlusTotLe || enJour(c.departAuPlusTotLe) > jour) continue;
      if (!c.entrantsJusquAu || enJour(c.entrantsJusquAu) < jour) continue;
      if (enJour(c.finLe) < jour) continue;
      if (
        !c.reglement.trim() ||
        formulesInterdites(c.titre).length ||
        formulesInterdites(c.reglement).length ||
        TITRE_QUI_PROMET.test(c.titre)
      ) {
        ecarter();
        continue;
      }
      return { titre: c.titre, dureeJours };
    }
    return null;
  } catch {
    console.warn("[challenge] « Premiers pas » illisible : rien n'en est dit");
    return null;
  }
}

/** « Premiers pas » pour la page publique : le réglage de cette page doit aussi être allumé. */
export async function lirePremiersPasPublic(
  maintenant: Date = new Date(),
): Promise<PremiersPasPublic | null> {
  if (!challengesPagePubliqueActifs()) return null;
  const pas = await lirePremiersPasOuverts(jourParisDe(maintenant));
  if (pas && citeUneSomme(pas.titre)) {
    ecarter();
    return null;
  }
  return pas;
}

/** Les challenges publiés dont la période couvre le jour de Paris de `maintenant`, ordre fixe. */
export async function lireChallengesPublics(
  maintenant: Date = new Date(),
): Promise<readonly ChallengePublic[]> {
  if (!challengesPagePubliqueActifs()) return [];
  try {
    const jour = new Date(`${jourParisDe(maintenant)}T00:00:00.000Z`);
    const lignes = await prisma.challengeApporteur.findMany({
      where: { statut: "publie", debutLe: { lte: jour }, finLe: { gte: jour } },
      orderBy: [{ debutLe: "asc" }, { finLe: "asc" }, { id: "asc" }],
      select: {
        id: true,
        reserveApresId: true,
        ...colonnesNiveaux(),
        titre: true,
        produit: true,
        critere: true,
        seuil: true,
        primeHtCents: true,
        reglement: true,
        debutLe: true,
        finLe: true,
        paiementJusquAu: true,
        suspenduLe: true,
      },
    });
    const niveauxDe = new Map(
      await Promise.all(lignes.map(async (c) => [c.id, await lireNiveauxMontres(c)] as const)),
    );
    // Réservés : la durée se lit sur leur référence. Illisible : le challenge n'est pas montré.
    const dureeDe = new Map(
      (
        await chargerReferences(
          lignes.map((c) => ({ id: c.id, reserveApresId: c.reserveApresId ?? null })),
        )
      ).map((c) => [c.id, c.reserveApres?.dureeIndividuelleJours ?? null] as const),
    );
    return lignes.flatMap((c) => {
      // Suspendu : rien n'est proposé au public.
      if (c.suspenduLe) return [];
      const niveaux = niveauxDe.get(c.id);
      if (niveaux === "a_taire") return ecarter();
      // Une règle que ce code ne sait pas dire en entier ne s'affiche pas.
      if (!(PRODUITS_CHALLENGE as readonly string[]).includes(c.produit)) return ecarter();
      if (!(CRITERES_CHALLENGE as readonly string[]).includes(c.critere)) return ecarter();
      if (!c.reglement.trim() || c.seuil < 1 || c.primeHtCents <= 0) return ecarter();
      if (formulesInterdites(c.titre).length || formulesInterdites(c.reglement).length)
        return ecarter();
      if (TITRE_QUI_PROMET.test(c.titre)) return ecarter();
      // Niveaux éteints : un règlement à prix minimum est déjà tu par `lireNiveauxMontres`.
      const prix = challengesPaliersActifs() ? lireConditionDePrix(c.reglement) : null;
      if (prix?.etat === "douteuse") return ecarter();
      const premierJour = enJour(c.debutLe);
      const dernierJour = enJour(c.finLe);
      const jours = c.reserveApresId ? dureeDe.get(c.id) : undefined;
      if (c.reserveApresId && !jours) return ecarter();
      const communes = conditionsDe({
        produit: c.produit as ProduitChallenge,
        premierJour,
        dernierJour,
        paiementJusquAu: c.paiementJusquAu ? enJour(c.paiementJusquAu) : null,
        reglement: c.reglement,
        prixMinimum: prix?.etat === "minimum",
      });
      const conditions = jours
        ? [
            `Réservé aux apporteurs dont les ${jours} jours de Premiers pas sont terminés.`,
            ...communes,
          ]
        : communes;
      if ([c.titre, ...conditions].some(citeUneSomme)) return ecarter();
      return [
        {
          titre: c.titre,
          premierJour,
          dernierJour,
          conditions,
          ...(jours ? { etiquette: `Après vos ${jours} premiers jours` } : {}),
        },
      ];
    });
  } catch {
    // Table absente, base en panne ou construction sans base : la page publique s'affiche sans bloc.
    console.warn("[challenge] challenges publics illisibles : aucun challenge affiché");
    return [];
  }
}

/**
 * Dernier jour du dernier challenge publié déjà fini (« AAAA-MM-JJ », Paris), pour la date de mise à jour
 * de la page publique. Réglage éteint, aucun ou base illisible : `null`. Ne lève jamais.
 */
export async function lireDernierJourFini(maintenant: Date = new Date()): Promise<string | null> {
  if (!challengesPagePubliqueActifs()) return null;
  try {
    const ligne = await prisma.challengeApporteur.findFirst({
      where: {
        finLe: { lt: new Date(`${jourParisDe(maintenant)}T00:00:00.000Z`) },
        suspenduLe: null,
        OR: [{ statut: "publie" }, { statut: "archive", publieAt: { not: null } }],
      },
      orderBy: { finLe: "desc" },
      select: { finLe: true },
    });
    return ligne ? enJour(ligne.finLe) : null;
  } catch {
    console.warn("[challenge] dernier challenge fini illisible");
    return null;
  }
}
