// Réseau d'apporteurs — LA LISTE DU MOIS : un seul virement par personne (réglage
// `APPORTEUR_VERSEMENT_MENSUEL_ENABLED`, éteint : rien ici n'est appelé).
//
// La liste part des pièces « à virer » existantes (`lireVirementsAFaire`) et les range par mois de
// PAIEMENT du client : le mois précédent est à virer ; le mois en cours attend ; ce qui est plus
// ancien, ou dont la date limite précède le versement habituel, se règle à part. Rien ne disparaît.
// Aucune écriture, sauf par `marquerVerse` (`confirmerVersementDuMois`).

import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { aVirerPartielCents, etatEcheances, jourParis } from "./autofacture-donnees";
import { ACTIVITE_NEUTRALISATION } from "./commissions";
import { echeancesPrimes } from "./echeance-prime";
import { etatExamenPresentations, examenDisponible, filtreHorsExamen } from "./examen-commission";
import { piecesSousAccord } from "./accord-facture-prime";
import { PREFIXE_FACTURE_RECUE } from "./facture-recue-regles";
import {
  horsAvoirsDesLignesEnAttente,
  lireVirementsAFaire,
  marquerVerse,
  type VirementAFaire,
} from "./facturation";
import { horsLitige } from "./litige";
import { lirePaiementsIntegrauxParFacture } from "./paiement-integral";
import { estPrimeChallenge, facturesClientDesLignes } from "./prime-challenge";
import { regimesDesPieces } from "./tva-pieces";
import {
  classer,
  fenetreDeVersement,
  moisDuPaiement,
  moisSuivant,
  signalerEcheance,
  type JourCivil,
  type MoisCivil,
} from "./versement-mensuel-regles";
import { enrichirVirements, type SaisieCompte } from "./virement-compte";
import { lireComplementsAValider } from "./complements-a-valider";

export const MESSAGE_LISTE_CHANGEE = "Le montant a changé, rechargez la page.";

export interface PieceDuMois extends VirementAFaire {
  /** Mois du paiement complet du client (le plus ancien des lignes à virer). */
  mois: MoisCivil;
  echeance: Date;
  echeanceDepassee: boolean;
  /** La date limite précède le dernier jour de la période de versement : virer à part possible. */
  echeanceAvantFinDePeriode: boolean;
  /** Numéros d'avoir déduits de cette pièce. */
  avoirs: string[];
  /** Facture reçue de la personne : elle se marque toujours à part. */
  recue: boolean;
  /** Pièce établie sous l'accord d'une prime : à part elle aussi, aucune reprise n'y est déduite. */
  sousAccord?: true;
}

export interface CompteDuVirement {
  gelee: boolean;
  compteFin4: string | null;
  precedentFin4: string | null;
  /** Reprises de la personne pas encore déduites (HT) : aucun virement de nos factures d'ici là. */
  repriseEnAttenteCents: number;
}

export interface PersonneDuMois extends CompteDuVirement {
  apporteurId: string;
  apporteur: string;
  siren: string | null;
  /** Les pièces réunies dans le virement unique (aucune bloquée, aucune facture reçue). */
  groupees: PieceDuMois[];
  totalGroupeCents: number;
  /** Factures reçues de la personne et pièces à ne pas virer (encaissement non enregistré). */
  autres: PieceDuMois[];
}

export interface PieceAPart extends CompteDuVirement {
  piece: PieceDuMois;
}

export interface VersementDuMoisLu {
  /** Mois des paiements à virer maintenant (le mois précédent). */
  mois: MoisCivil;
  moisVersement: MoisCivil;
  fenetre: { premier: JourCivil; dernier: JourCivil };
  reference: string;
  personnes: PersonneDuMois[];
  totalCents: number;
  aPart: PieceAPart[];
  /** Paiements du mois en cours : montrés, jamais marqués « virés » ici. */
  arrive: { apporteurId: string; apporteur: string; totalCents: number }[];
  dejaVire: { apporteurId: string; apporteur: string; totalCents: number }[];
  primesAValider: number;
}

export function moisPrecedent(mois: MoisCivil): MoisCivil {
  const [a, m] = mois.split("-").map(Number);
  return new Date(Date.UTC(a!, m! - 2, 1)).toISOString().slice(0, 7);
}

interface FaitsDePiece {
  paye: Date;
  primeDuReglement: boolean;
  /** Des primes 2027 seules : validées après leur mois, elles peuvent attendre le versement suivant. */
  primesSeules: boolean;
  dejaEnPartieVersee: boolean;
  avoirs: string[];
}

/** Par pièce : le mois de paiement, les avoirs, et si une partie a déjà été virée. */
async function lireFaits(pieces: readonly VirementAFaire[]): Promise<Map<string, FaitsDePiece>> {
  const out = new Map<string, FaitsDePiece>();
  if (pieces.length === 0) return out;
  const numeros = pieces.map((p) => p.numero);
  const hors = await horsLitige();
  const etat = (await examenDisponible()) ? await etatExamenPresentations(prisma) : null;
  const retenues = etat ? [...etat.nonRetenues, ...etat.enExamen] : [];
  // L'avoir d'une ligne en attente n'est pas déduit de ce virement : il n'est pas annoncé non plus.
  const sansAvoirsEnAttente = await horsAvoirsDesLignesEnAttente(prisma, undefined, retenues);
  const select = {
    autofactureNumero: true,
    avoirNumero: true,
    activite: true,
    factureId: true,
    statut: true,
    autofactureEmiseAt: true,
    majAt: true,
  } as const;
  const [aVirer, versees] = await Promise.all([
    prisma.commissionApporteur.findMany({
      where: {
        autofactureNumero: { in: numeros },
        montantCents: { not: null },
        OR: [
          { statut: "due", ...hors, ...filtreHorsExamen(retenues) },
          { statut: "reprise", verseeAt: null, ...sansAvoirsEnAttente },
        ],
      },
      select,
    }),
    prisma.commissionApporteur.findMany({
      where: { autofactureNumero: { in: numeros }, statut: "versee" },
      select: { autofactureNumero: true },
    }),
  ]);
  const dues = aVirer.filter((l) => l.statut === "due");
  // Lecture qui LÈVE : jamais un mois deviné en silence.
  const paiements = await lirePaiementsIntegrauxParFacture(facturesClientDesLignes(dues));
  const emissions = new Map(pieces.map((p) => [p.numero, p.emissionAt]));
  for (const p of pieces) {
    const lignes = dues.filter((l) => l.autofactureNumero === p.numero);
    const primes = new Map(
      (await echeancesPrimes(lignes.filter(estPrimeChallenge), p.emissionAt)).map((x) => [x.id, x]),
    );
    const dates = lignes.map((l) => {
      const paye = estPrimeChallenge(l)
        ? primes.get(l.factureId)?.conditionsLe
        : paiements.get(l.factureId);
      return (paye ?? emissions.get(p.numero)!).getTime();
    });
    out.set(p.numero, {
      paye: dates.length ? new Date(Math.min(...dates)) : p.emissionAt,
      primeDuReglement: [...primes.values()].some((x) => x.reglementSeul),
      primesSeules:
        lignes.length > 0 &&
        lignes.every(
          (l) => estPrimeChallenge(l) && primes.get(l.factureId)?.reglementSeul === false,
        ),
      dejaEnPartieVersee: versees.some((l) => l.autofactureNumero === p.numero),
      avoirs: [
        ...new Set(
          aVirer
            .filter((l) => l.autofactureNumero === p.numero && l.statut === "reprise")
            .map((l) => l.avoirNumero)
            .filter((n): n is string => !!n),
        ),
      ].sort(),
    });
  }
  return out;
}

/** Ce qui a été viré depuis le 1er du mois en cours (heure de Paris), par personne. */
async function lireDejaVire(maintenant: Date): Promise<VersementDuMoisLu["dejaVire"]> {
  const courant = moisDuPaiement(maintenant);
  const lignes = (
    await prisma.commissionApporteur.findMany({
      where: {
        // Marge de deux jours, puis tri à l'heure de Paris.
        verseeAt: { gte: new Date(new Date(`${courant}-01T00:00:00Z`).getTime() - 2 * 86_400_000) },
        autofactureNumero: { not: null },
        montantCents: { not: null },
        statut: { in: ["versee", "reprise"] },
        // Une neutralisation (client remboursé avant le virement) est soldée sans argent viré.
        activite: { not: ACTIVITE_NEUTRALISATION },
      },
      select: {
        apporteurId: true,
        autofactureNumero: true,
        avoirNumero: true,
        montantCents: true,
        statut: true,
        verseeAt: true,
        apporteur: { select: { prenom: true, nom: true, regimeTva: true } },
      },
    })
  ).filter((l) => moisDuPaiement(l.verseeAt!) === courant);
  const regimes = await regimesDesPieces(
    lignes.flatMap((l) => [l.autofactureNumero, l.avoirNumero]).filter((n): n is string => !!n),
  );
  const parPiece = new Map<string, typeof lignes>();
  for (const l of lignes) {
    parPiece.set(l.autofactureNumero!, [...(parPiece.get(l.autofactureNumero!) ?? []), l]);
  }
  const out = new Map<string, VersementDuMoisLu["dejaVire"][number]>();
  for (const [numero, ls] of parPiece) {
    const l = ls[0]!;
    const regime = regimes.has(numero) ? regimes.get(numero)! : l.apporteur.regimeTva;
    const { totalCents } = aVirerPartielCents(
      { facture: regime, avoir: (n) => (regimes.has(n) ? regimes.get(n)! : regime) },
      ls,
      [],
    );
    const cur = out.get(l.apporteurId) ?? {
      apporteurId: l.apporteurId,
      apporteur: nomDe(l.apporteur),
      totalCents: 0,
    };
    cur.totalCents += totalCents;
    out.set(l.apporteurId, cur);
  }
  return [...out.values()].sort((a, b) => a.apporteur.localeCompare(b.apporteur, "fr"));
}

/** Par personne : les reprises en attente, rattachées à aucune pièce (valeur positive, HT). */
async function lireReprisesEnAttente(apporteurIds: string[]): Promise<Map<string, number>> {
  if (apporteurIds.length === 0) return new Map();
  const lignes = await prisma.commissionApporteur.findMany({
    where: {
      apporteurId: { in: apporteurIds },
      statut: "reprise",
      verseeAt: null,
      autofactureNumero: null,
      montantCents: { not: null },
    },
    select: { apporteurId: true, montantCents: true },
  });
  const out = new Map<string, number>();
  for (const l of lignes) {
    out.set(l.apporteurId, (out.get(l.apporteurId) ?? 0) + Math.abs(l.montantCents!));
  }
  return out;
}

const nomDe = (a: { prenom: string | null; nom: string | null }): string =>
  [decryptPii(a.prenom), decryptPii(a.nom)].filter(Boolean).join(" ");

export async function lireVersementDuMois(
  maintenant: Date = new Date(),
): Promise<VersementDuMoisLu> {
  const virements = await lireVirementsAFaire();
  const sousAccord = await piecesSousAccord(virements.map((v) => v.numero));
  const [faits, comptes, reprises, dejaVire, primesAValider] = await Promise.all([
    lireFaits(virements),
    enrichirVirements(virements, maintenant),
    lireReprisesEnAttente([...new Set(virements.map((v) => v.apporteurId))]),
    lireDejaVire(maintenant),
    Promise.all([
      prisma.challengePrime.count({ where: { statut: "a_valider" } }),
      lireComplementsAValider(),
    ]).then(([primes, complements]) => primes + complements.length),
  ]);
  const mois = moisPrecedent(moisDuPaiement(maintenant));
  const personnes = new Map<string, PersonneDuMois>();
  const aPart: PieceAPart[] = [];
  const arrive = new Map<string, VersementDuMoisLu["arrive"][number]>();
  for (const v of virements) {
    const f = faits.get(v.numero)!;
    const e = etatEcheances(v.emissionAt, maintenant, v.paiementIntegralAt, v.echeanceFigee);
    const somme = { paiementIntegral: f.paye };
    const signal = signalerEcheance(somme, e.echeance);
    const piece: PieceDuMois = {
      ...v,
      mois: moisDuPaiement(f.paye),
      echeance: e.echeance,
      echeanceDepassee: e.echeanceDepassee,
      echeanceAvantFinDePeriode: signal !== "aucun",
      avoirs: f.avoirs,
      recue: v.numero.startsWith(PREFIXE_FACTURE_RECUE),
      ...(sousAccord.has(v.numero) ? { sousAccord: true as const } : {}),
    };
    const c = comptes.get(v.numero);
    const compte: CompteDuVirement = {
      gelee: !!c?.gel,
      compteFin4: c?.compteFin4 ?? null,
      precedentFin4: c?.precedentFin4 ?? null,
      repriseEnAttenteCents: reprises.get(v.apporteurId) ?? 0,
    };
    const lue = classer(somme, maintenant);
    // Validée après le versement de son mois : elle suit la liste si sa date limite le permet.
    const classe =
      lue === "a_regler_a_part" &&
      f.primesSeules &&
      jourParis(e.echeance) >= fenetreDeVersement(mois).dernier
        ? "a_virer"
        : lue;
    // La date limite est lue AVANT le classement « mois en cours » : la prime de décembre payée le
    // 01/01 est due le 31/01, avant le versement de février.
    const pressee = signal === "toujours" && (classe === "mois_en_cours" || f.primeDuReglement);
    if (f.dejaEnPartieVersee || classe === "a_regler_a_part" || pressee) {
      aPart.push({ ...compte, piece });
    } else if (classe === "mois_en_cours") {
      const cur = arrive.get(v.apporteurId) ?? {
        apporteurId: v.apporteurId,
        apporteur: v.apporteur,
        totalCents: 0,
      };
      cur.totalCents += v.totalCents;
      arrive.set(v.apporteurId, cur);
    } else {
      const p = personnes.get(v.apporteurId) ?? {
        ...compte,
        apporteurId: v.apporteurId,
        apporteur: v.apporteur,
        siren: v.siren,
        groupees: [],
        totalGroupeCents: 0,
        autres: [],
      };
      if (piece.recue || piece.sousAccord || v.facturesNonCouvertes) p.autres.push(piece);
      else {
        p.groupees.push(piece);
        p.totalGroupeCents += v.totalCents;
      }
      personnes.set(v.apporteurId, p);
    }
  }
  const parNom = <T extends { apporteur: string }>(a: T, b: T) =>
    a.apporteur.localeCompare(b.apporteur, "fr");
  const liste = [...personnes.values()].sort(parNom);
  return {
    mois,
    moisVersement: moisSuivant(mois),
    fenetre: fenetreDeVersement(mois),
    reference: `Axion-IA.com ${mois.slice(5)}/${mois.slice(0, 4)}`,
    personnes: liste,
    totalCents: liste.reduce(
      (t, p) =>
        t +
        p.totalGroupeCents +
        p.autres.reduce((s, a) => s + (a.facturesNonCouvertes ? 0 : a.totalCents), 0),
      0,
    ),
    aPart: aPart.sort((a, b) => a.piece.echeance.getTime() - b.piece.echeance.getTime()),
    arrive: [...arrive.values()].sort(parNom),
    dejaVire,
    primesAValider,
  };
}

const memes = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();

/**
 * « Virement fait » pour une personne : la liste affichée (factures, avoirs, total) doit être encore
 * exactement celle du mois ; sinon rien n'est écrit. Tout est enregistré ensemble, ou rien.
 */
export async function confirmerVersementDuMois(
  e: {
    apporteurId: string;
    numeros: readonly string[];
    avoirs: readonly string[];
    attenduCents: number;
    saisie: SaisieCompte & { acteurId?: string | undefined };
  },
  maintenant: Date = new Date(),
): ReturnType<typeof marquerVerse> {
  const lu = await lireVersementDuMois(maintenant);
  const p = lu.personnes.find((x) => x.apporteurId === e.apporteurId);
  if (
    !p ||
    p.groupees.length === 0 ||
    p.totalGroupeCents !== e.attenduCents ||
    !memes(
      p.groupees.map((x) => x.numero),
      e.numeros,
    ) ||
    !memes(
      p.groupees.flatMap((x) => x.avoirs),
      e.avoirs,
    )
  ) {
    return { ok: false, message: MESSAGE_LISTE_CHANGEE };
  }
  return marquerVerse(e.apporteurId, maintenant, e.numeros, {
    ...e.saisie,
    montantAttenduCents: e.attenduCents,
  });
}
