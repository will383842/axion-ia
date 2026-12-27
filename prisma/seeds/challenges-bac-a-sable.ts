#!/usr/bin/env tsx
/**
 * Challenges d'apporteurs — JEU D'ESSAI du bac à sable. Personnes, entreprises et montants INVENTÉS.
 *
 *   APPORTEUR_BAC_A_SABLE=1 DATABASE_URL=postgresql://…/axion_bac_test \
 *     APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS=123400 \
 *     pnpm exec tsx prisma/seeds/challenges-bac-a-sable.ts [AAAA-MM-JJ]
 *
 * Jamais lancé en production : `semerBacASable` refuse avant d'écrire (cible, nom de base, contenu).
 * Rejouable : identifiants fixes, une ligne déjà là n'est ni recréée ni modifiée.
 *
 * Horloge d'essai : `semerBacASable(prisma, jusquAu)` ne crée que ce qui existe à cette date (facture
 * au jour de son paiement, avoir à son émission, prime à son virement ; devis, client, rapport et
 * commission suivent leur facture). On avance la date, puis on passe la même aux règles
 * (`constaterChallenges(maintenant)`). Les dossiers, les challenges et la présentation sont toujours là.
 *
 * Règle actuelle montrée par le jeu : une prime déjà versée reste acquise, même si la Journée est
 * remboursée ensuite.
 *
 * Ce que le jeu ne porte PAS, faute de tables : « Premiers pas », la Carte de l'année et « Présenter
 * un contact » comme challenges. Pour valider une prime, le registre public des entreprises devra
 * être simulé : les SIREN d'ici sont fictifs.
 */
import { empreinteChallenge } from "../../src/features/apporteurs-reseau/challenge-regles";
import { encryptPii } from "../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../src/lib/security/email-hash";
import type { Prisma, PrismaClient } from "../generated/client";
import { cibleAutorisee } from "./volumetrie/garde-cible";

// ── Garde ────────────────────────────────────────────────────────────────────

const NOM_DE_BASE_ESSAI = /(^|[_-])(test|bac|sandbox|recette|essai|dev)([_-]|$)/i;

export interface EnvironnementBac {
  DATABASE_URL?: string | undefined;
  NODE_ENV?: string | undefined;
  APPORTEUR_BAC_A_SABLE?: string | undefined;
}

/** Motif de refus lu dans l'environnement seul ; `null` = la cible est admise. Pur. */
export function refusEnvironnement(env: EnvironnementBac): string | null {
  if (env.APPORTEUR_BAC_A_SABLE !== "1")
    return "APPORTEUR_BAC_A_SABLE=1 absent : ce jeu ne sert qu'au bac à sable.";
  const cible = cibleAutorisee(env);
  if (!cible.ok) return cible.message;
  if (!NOM_DE_BASE_ESSAI.test(cible.base))
    return `La base « ${cible.base} » ne se déclare pas base d'essai (test, bac, sandbox, recette, essai, dev).`;
  return null;
}

/** Motif de refus lu dans la base : la moindre ligne qui n'est pas du jeu = données réelles possibles. */
export async function refusContenu(prisma: PrismaClient): Promise<string | null> {
  const jeu = construireBacASable();
  const hors = (lignes: ReadonlyArray<{ id?: string }>) => ({
    where: { id: { notIn: lignes.map((l) => l.id!) } },
  });
  const comptes = {
    apporteurs: await prisma.apporteurReseau.count(hors(jeu.apporteurs)),
    clients: await prisma.client.count(hors(jeu.clients)),
    factures: await prisma.factureFormation.count(hors([...jeu.factures, ...jeu.avoirs])),
    challenges: await prisma.challengeApporteur.count(hors(jeu.challenges)),
  };
  const etrangers = Object.entries(comptes).filter(([, n]) => n > 0);
  return etrangers.length === 0
    ? null
    : `La base porte des données hors du jeu d'essai (${etrangers.map(([k, n]) => `${k} : ${n}`).join(", ")}).`;
}

// ── Données ──────────────────────────────────────────────────────────────────

/** Identifiant fixe : même famille et même rang = même ligne, à chaque passage. */
function id(famille: number, rang: number): string {
  return `bac5a4${String(famille).padStart(2, "0")}-0000-4000-8000-${String(rang).padStart(12, "0")}`;
}

const a = (iso: string): Date => new Date(`${iso}T10:00:00.000Z`);
const jour = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

/** Les instants d'essai, dans l'ordre : à passer à la semence puis aux règles. */
export const HORLOGE_ESSAI = {
  apresDecembre: a("2027-01-02"),
  pendantLeMois: a("2027-03-15"),
  lendemainDeLaFin: a("2027-04-01"),
  apresLeRemboursementAvant: a("2027-04-11"),
  apresLeVirement: a("2027-06-11"),
  apresLeRemboursementApres: a("2027-06-16"),
} as const;

export const APPORTEURS = {
  a: id(1, 1),
  b: id(1, 2),
  entrantDeDecembre: id(1, 3),
  presente: id(1, 4),
  dossierEssai: id(1, 5),
} as const;

/** `decembre` a la forme d'un challenge sans palier ni prix minimum ; seuil et prime inventés. */
export const CHALLENGES = { mois: id(2, 1), tempsFort: id(2, 2), decembre: id(2, 3) } as const;

/** Prix minimum INVENTÉ d'une Journée : en dessous, elle est « sous le minimum ». */
export const PRIX_MINIMUM_ESSAI = 123_400;

/** SIREN fictifs des dossiers : un client qui porte celui de son apporteur est un auto-achat. */
export const SIREN_APPORTEUR = {
  a: "000000011",
  b: "000000012",
  entrantDeDecembre: "000000013",
  presente: "000000014",
  dossierEssai: "000000015",
} as const;

const PRIX = 357_900;
const PETIT_PRIX = 12_300;

interface Journee {
  cle: string;
  /** `null` = trouvée par Axion-IA.com (aucune commission). */
  apporteur: keyof typeof APPORTEURS | null;
  n: number;
  /** Montant HT, en centimes. */
  net: number;
  /** Date de facture et de la Journée. */
  le: string;
  /** Paiement en entier ; absent = le jour de la facture. */
  payeeLe?: string;
  /** Date de l'avoir total. */
  remboursee?: string;
  sansRapport?: true;
  autoAchat?: true;
}

/**
 * Chaque cas limite est la Journée qui fait atteindre le seuil : une règle qui l'écarte (ou le
 * retient) à tort change une prime.
 */
const LIGNES = [
  // Challenge du mois (mars), seuil 2.
  { cle: "a-une", apporteur: "a", n: 1, net: PRIX, le: "2027-03-02" },
  {
    cle: "a-remboursee-avant",
    apporteur: "a",
    n: 1,
    net: PRIX,
    le: "2027-03-03",
    remboursee: "2027-04-10",
  },
  { cle: "b-une", apporteur: "b", n: 1, net: PRIX, le: "2027-03-08" },
  { cle: "b-sous-le-minimum", apporteur: "b", n: 1, net: PETIT_PRIX, le: "2027-03-04" },
  { cle: "entrant-une", apporteur: "entrantDeDecembre", n: 1, net: PRIX, le: "2027-03-09" },
  {
    cle: "entrant-auto-achat",
    apporteur: "entrantDeDecembre",
    n: 1,
    net: PRIX,
    le: "2027-03-09",
    autoAchat: true,
  },
  { cle: "presente-une", apporteur: "presente", n: 1, net: PRIX, le: "2027-03-10" },
  {
    cle: "presente-sans-rapport",
    apporteur: "presente",
    n: 1,
    net: PRIX,
    le: "2027-03-05",
    sansRapport: true,
  },
  { cle: "essai", apporteur: "dossierEssai", n: 2, net: 2 * PRIX, le: "2027-03-11" },
  { cle: "trouvee-par-axion", apporteur: null, n: 1, net: PRIX, le: "2027-03-12" },
  // Temps fort de mai, seuil 1 : prime VERSÉE à B, puis la Journée est remboursée.
  {
    cle: "b-remboursee-apres",
    apporteur: "b",
    n: 1,
    net: PRIX,
    le: "2027-05-04",
    remboursee: "2027-06-15",
  },
  // Forme de décembre, seuil 2 : l'entrant l'atteint, B reste à une Journée.
  {
    cle: "dec-petit-prix",
    apporteur: "entrantDeDecembre",
    n: 1,
    net: PETIT_PRIX,
    le: "2026-12-10",
  },
  {
    cle: "dec-payee-a-la-limite",
    apporteur: "entrantDeDecembre",
    n: 1,
    net: PRIX,
    le: "2026-12-31",
    payeeLe: "2027-03-31",
  },
  { cle: "dec-ordinaire", apporteur: "b", n: 1, net: PRIX, le: "2026-12-15" },
  {
    cle: "dec-payee-trop-tard",
    apporteur: "b",
    n: 1,
    net: PRIX,
    le: "2026-12-31",
    payeeLe: "2027-04-01",
  },
] as const satisfies ReadonlyArray<Journee>;

export type CleJournee = (typeof LIGNES)[number]["cle"];
export const JOURNEES: ReadonlyArray<Journee & { cle: CleJournee }> = LIGNES;

/** Identifiant de la facture d'une Journée du jeu. */
export function factureDe(cle: CleJournee): string {
  return id(5, JOURNEES.findIndex((j) => j.cle === cle) + 1);
}

const PRIME_VERSEE = {
  prime: id(8, 1),
  commission: id(6, 99),
  montant: 22_200,
  le: "2027-06-10",
} as const;

/** Le jeu tel qu'il existe à `jusquAu` ; sans date : le jeu entier. */
export function construireBacASable(jusquAu?: Date) {
  const existe = (iso: string): boolean => !jusquAu || a(iso) <= jusquAu;
  const personnes = [
    { cle: "a", prenom: "Alix", nom: "Bac-A", signe: "2026-10-05", contrat: "2.8" },
    { cle: "b", prenom: "Bao", nom: "Bac-B", signe: "2026-10-12", contrat: "2.13" },
    {
      cle: "entrantDeDecembre",
      prenom: "Camille",
      nom: "Bac-Entrant",
      signe: "2026-12-05",
      contrat: "2.13",
    },
    {
      cle: "presente",
      prenom: "Dominique",
      nom: "Bac-Presente",
      signe: "2027-02-01",
      contrat: "2.13",
    },
    { cle: "dossierEssai", prenom: "Eden", nom: "Bac-Essai", signe: "2026-10-19", contrat: "2.8" },
  ] as const;

  const apporteurs: Prisma.ApporteurReseauCreateManyInput[] = personnes.map((p) => {
    const email = `${p.nom.toLowerCase()}@bac-a-sable.invalid`;
    return {
      id: APPORTEURS[p.cle],
      prenom: p.prenom,
      nom: encryptPii(p.nom),
      email: encryptPii(email),
      emailHash: hashEmailForLookup(email)!,
      statut: "signe",
      statutJuridique: "sas",
      siren: SIREN_APPORTEUR[p.cle],
      regimeTva: p.cle === "b" ? "franchise_293b" : "assujetti",
      signatureApporteur: { version: p.contrat },
      signeParSocieteAt: a(p.signe),
      parrainId: p.cle === "presente" ? APPORTEURS.a : null,
      // Préfixe lu par `dossier-essai.ts` : ce dossier ne gagne aucune prime.
      noteInterne: p.cle === "dossierEssai" ? "ESSAI recette bac à sable" : null,
    };
  });

  const challenge = (
    ident: string,
    titre: string,
    debutLe: string,
    finLe: string,
    paiement: string,
    seuil: number,
    primeHtCents: number,
    publie: string,
    condition = "",
  ): Prisma.ChallengeApporteurCreateManyInput => {
    const regle = {
      titre,
      debutLe,
      finLe,
      paiementJusquAu: paiement,
      produit: "journee-ia",
      critere: "facturees_dans_la_periode",
      seuil,
      primeHtCents,
      reglement: `Règlement fictif du bac à sable : ${titre}.${condition}`,
    } as const;
    return {
      ...regle,
      id: ident,
      debutLe: jour(debutLe),
      finLe: jour(finLe),
      paiementJusquAu: jour(paiement),
      reglementSha256: empreinteChallenge(regle),
      statut: "publie",
      publieAt: a(publie),
    };
  };
  const challenges = [
    challenge(
      CHALLENGES.mois,
      "Bac à sable — mois",
      "2027-03-01",
      "2027-03-31",
      "2027-04-30",
      2,
      11_100,
      "2027-02-18",
      // Seul challenge du jeu avec une condition de prix : le montant est PRIX_MINIMUM_ESSAI.
      " Une Journée compte si son prix net hors taxes est d'au moins 1 234 €.",
    ),
    challenge(
      CHALLENGES.tempsFort,
      "Bac à sable — temps fort",
      "2027-05-01",
      "2027-05-15",
      "2027-05-31",
      1,
      PRIME_VERSEE.montant,
      "2027-02-18",
    ),
    challenge(
      CHALLENGES.decembre,
      "Bac à sable — décembre",
      "2026-12-01",
      "2026-12-31",
      "2027-03-31",
      2,
      33_300,
      "2026-11-20",
    ),
  ];

  const clients: Prisma.ClientCreateManyInput[] = [];
  const devis: Prisma.DevisCreateManyInput[] = [];
  const factures: Prisma.FactureFormationCreateManyInput[] = [];
  const avoirs: Prisma.FactureFormationCreateManyInput[] = [];
  const commissions: Prisma.CommissionApporteurCreateManyInput[] = [];
  const rapports: Prisma.GarantieJourneeIaCreateManyInput[] = [];

  JOURNEES.forEach((j, i) => {
    const payeeLe = j.payeeLe ?? j.le;
    if (!existe(payeeLe)) return;
    const rang = i + 1;
    const rang2 = String(rang).padStart(2, "0");
    const nom = `Bac à sable — entreprise ${rang2}`;
    const clientId = id(3, rang);
    const devisId = id(4, rang);
    const factureId = id(5, rang);
    clients.push({
      id: clientId,
      numero: `BAS-CLI-${rang2}`,
      raisonSociale: nom,
      siren: j.autoAchat && j.apporteur ? SIREN_APPORTEUR[j.apporteur] : `0000001${rang2}`,
    });
    devis.push({
      id: devisId,
      numero: `BAS-DEV-${rang2}`,
      clientId,
      lignes: [{ designation: "Journée IA (bac à sable)", quantite: j.n }],
      montantTotalHtCents: j.net,
      mentionTva: "TVA (bac à sable)",
      statut: "accepte",
      dateValidite: a("2027-12-31"),
      journeeIa: true,
    });
    const facture = {
      clientId,
      devisId,
      destinataire: "entreprise",
      destinataireNom: nom,
      lignes: [],
      statut: "payee",
    } as const;
    factures.push({
      ...facture,
      id: factureId,
      numero: `BAS-FAC-${rang2}`,
      montantHtCents: j.net,
      emiseAt: a(j.le),
      paidAt: a(payeeLe),
    });
    if (j.remboursee && existe(j.remboursee))
      avoirs.push({
        ...facture,
        devisId: null,
        id: id(7, rang),
        numero: `BAS-AVO-${rang2}`,
        montantHtCents: -j.net,
        statut: "emise",
        avoirDeId: factureId,
        emiseAt: a(j.remboursee),
      });
    rapports.push({
      id: id(9, rang),
      clientId,
      devisId,
      factureId,
      prixHtCents: j.net,
      seuilHtCents: j.net,
      dateJournee: jour(j.le),
      rapportRemisLe: j.sansRapport ? null : jour(j.le),
    });
    if (j.apporteur)
      commissions.push({
        id: id(6, rang),
        apporteurId: APPORTEURS[j.apporteur],
        factureId,
        activite: "journee-ia",
        palier: "journee-ia",
        factureHtCents: j.net,
        montantCents: 1_000 * j.n,
        // Remboursée ensuite ou non : l'avoir suffit à retirer la Journée du compte.
        statut: "due",
      });
  });

  // La prime déjà versée : sa commission et sa ligne, comme après un virement.
  const primes: Prisma.ChallengePrimeCreateManyInput[] = [];
  if (existe(PRIME_VERSEE.le)) {
    commissions.push({
      id: PRIME_VERSEE.commission,
      apporteurId: APPORTEURS.b,
      factureId: PRIME_VERSEE.prime,
      activite: "prime_challenge",
      palier: `challenge:${CHALLENGES.tempsFort}`,
      factureHtCents: 0,
      montantCents: PRIME_VERSEE.montant,
      statut: "versee",
      verseeAt: a(PRIME_VERSEE.le),
    });
    primes.push({
      id: PRIME_VERSEE.prime,
      challengeId: CHALLENGES.tempsFort,
      apporteurId: APPORTEURS.b,
      statut: "validee",
      atteintLe: jour("2027-05-04"),
      nbJournees: 1,
      preuves: [],
      decideeAt: a("2027-06-05"),
      commissionId: PRIME_VERSEE.commission,
    });
  }

  const presentations: Prisma.PresentationEntrepriseCreateManyInput[] = [
    {
      id: id(10, 1),
      apporteurId: APPORTEURS.a,
      siren: "000000001",
      denomination: "Bac à sable — entreprise présentée",
      personneNom: encryptPii("Contact Fictif"),
      personneEmail: encryptPii("contact@bac-a-sable.invalid"),
      recueAt: a("2027-02-20"),
    },
  ];

  return {
    apporteurs,
    challenges,
    clients,
    devis,
    factures,
    avoirs,
    commissions,
    rapports,
    primes,
    presentations,
  };
}

// ── Semence ──────────────────────────────────────────────────────────────────

/**
 * Crée ce qui existe à `jusquAu` et manque encore, ne touche à rien d'existant. Rend le nombre de
 * lignes créées. Refuse d'écrire hors d'un bac à sable.
 */
export async function semerBacASable(prisma: PrismaClient, jusquAu: Date): Promise<number> {
  const refus = refusEnvironnement(process.env) ?? (await refusContenu(prisma));
  if (refus) throw new Error(refus);
  const jeu = construireBacASable(jusquAu);
  let creees = 0;
  // Lecture puis création, et non `skipDuplicates` : le déclencheur « une prime par période »
  // s'exécute avant le contrôle de doublon et refuserait la seconde passe.
  async function creer<T extends { id?: string }>(
    lignes: readonly T[],
    existe: (id: string) => Promise<unknown>,
    ecrire: (ligne: T) => Promise<unknown>,
  ): Promise<void> {
    for (const l of lignes) {
      if (await existe(l.id!)) continue;
      await ecrire(l);
      creees += 1;
    }
  }
  const ou = (ident: string) => ({ where: { id: ident }, select: { id: true } });
  await creer(
    jeu.apporteurs,
    (i) => prisma.apporteurReseau.findUnique(ou(i)),
    (data) => prisma.apporteurReseau.create({ data }),
  );
  await creer(
    jeu.challenges,
    (i) => prisma.challengeApporteur.findUnique(ou(i)),
    (data) => prisma.challengeApporteur.create({ data }),
  );
  await creer(
    jeu.clients,
    (i) => prisma.client.findUnique(ou(i)),
    (data) => prisma.client.create({ data }),
  );
  await creer(
    jeu.devis,
    (i) => prisma.devis.findUnique(ou(i)),
    (data) => prisma.devis.create({ data }),
  );
  await creer(
    [...jeu.factures, ...jeu.avoirs],
    (i) => prisma.factureFormation.findUnique(ou(i)),
    (data) => prisma.factureFormation.create({ data }),
  );
  await creer(
    jeu.rapports,
    (i) => prisma.garantieJourneeIa.findUnique(ou(i)),
    (data) => prisma.garantieJourneeIa.create({ data }),
  );
  await creer(
    jeu.commissions,
    (i) => prisma.commissionApporteur.findUnique(ou(i)),
    (data) => prisma.commissionApporteur.create({ data }),
  );
  await creer(
    jeu.primes,
    (i) => prisma.challengePrime.findUnique(ou(i)),
    (data) => prisma.challengePrime.create({ data }),
  );
  await creer(
    jeu.presentations,
    (i) => prisma.presentationEntreprise.findUnique(ou(i)),
    (data) => prisma.presentationEntreprise.create({ data }),
  );
  return creees;
}

// ── Essai à blanc ────────────────────────────────────────────────────────────

/**
 * Recompte chaque couple challenge × apporteur avec la règle du constat. N'écrit rien. `ecarte` :
 * dossier d'essai, à qui le constat ne crée aucune prime quel que soit le compte.
 */
export async function essaiABlanc() {
  const { recompterPrime } = await import("../../src/features/apporteurs-reseau/challenge-constat");
  const { idsDossiersEssai } =
    await import("../../src/features/apporteurs-reseau/dossiers-essai-lecture");
  const essais = await idsDossiersEssai(Object.values(APPORTEURS));
  const lignes: {
    challenge: keyof typeof CHALLENGES;
    apporteur: keyof typeof APPORTEURS;
    journees: number;
    seuil: number;
    ecarte: boolean;
    factures: string[];
  }[] = [];
  const regles = construireBacASable().challenges;
  for (const [challenge, challengeId] of Object.entries(CHALLENGES)) {
    const c = regles.find((r) => r.id === challengeId)!;
    for (const [apporteur, apporteurId] of Object.entries(APPORTEURS)) {
      const r = await recompterPrime(
        {
          debutLe: c.debutLe as Date,
          finLe: c.finLe as Date,
          paiementJusquAu: c.paiementJusquAu as Date,
          seuil: c.seuil,
          reglement: c.reglement,
          statut: "publie",
          suspenduLe: null,
          produit: c.produit ?? "journee-ia",
          produitsEligibles: c.produitsEligibles,
        },
        apporteurId,
      );
      lignes.push({
        challenge: challenge as keyof typeof CHALLENGES,
        apporteur: apporteur as keyof typeof APPORTEURS,
        journees: r.nbJournees,
        seuil: c.seuil,
        ecarte: essais.has(apporteurId),
        factures: r.preuves.map((p) => p.factureId),
      });
    }
  }
  return lignes;
}

async function main(): Promise<void> {
  const refus = refusEnvironnement(process.env);
  if (refus) throw new Error(refus);
  const jusquAu = process.argv[2] ? a(process.argv[2]) : HORLOGE_ESSAI.apresLeRemboursementApres;
  if (Number.isNaN(jusquAu.getTime())) throw new Error("Date attendue : AAAA-MM-JJ.");
  const { PrismaClient } = await import("../generated/client");
  const prisma = new PrismaClient();
  try {
    console.log(`Bac à sable : ${await semerBacASable(prisma, jusquAu)} ligne(s) créée(s).`);
    console.table((await essaiABlanc()).map(({ factures: _factures, ...ligne }) => ligne));
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.endsWith("challenges-bac-a-sable.ts")) {
  // Sortie explicite : le module du constat ouvre la file d'attente, qui retiendrait le processus.
  main().then(
    () => process.exit(0),
    (err: unknown) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    },
  );
}
