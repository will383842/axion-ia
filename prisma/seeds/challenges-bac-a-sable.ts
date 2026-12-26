#!/usr/bin/env tsx
/**
 * Challenges d'apporteurs — JEU D'ESSAI du bac à sable. Personnes, entreprises et montants INVENTÉS.
 *
 *   APPORTEUR_BAC_A_SABLE=1 DATABASE_URL=postgresql://…/axion_test \
 *     pnpm exec tsx prisma/seeds/challenges-bac-a-sable.ts
 *
 * Jamais lancé en production : trois refus avant d'écrire (cible, nom de base, contenu de la base).
 * Rejouable : identifiants fixes, une ligne déjà là n'est ni recréée ni modifiée.
 *
 * L'horloge d'essai est `HORLOGE_ESSAI` : les dates du jeu sont fixes, les règles reçoivent déjà
 * « maintenant » en paramètre (`constaterChallenges(maintenant)`).
 *
 * Ce que le jeu ne porte PAS, faute de tables : « Premiers pas », la Carte de l'année et « Présenter
 * un contact » comme challenges. Il sème les personnes et la présentation dont ils auront besoin.
 */
import { createHash } from "node:crypto";

import { encryptPii } from "../../src/lib/pii-crypto";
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
const empreinte = (s: string): string => createHash("sha256").update(s).digest("hex");

/** Les instants d'essai, à passer comme « maintenant » aux règles. */
export const HORLOGE_ESSAI = {
  pendantLeMois: a("2027-03-15"),
  lendemainDeLaFin: a("2027-04-01"),
  apresLaDateDePaiement: a("2027-05-01"),
  apresLeTempsFort: a("2027-06-02"),
} as const;

export const APPORTEURS = {
  a: id(1, 1),
  b: id(1, 2),
  entrantDeDecembre: id(1, 3),
  presente: id(1, 4),
  dossierEssai: id(1, 5),
} as const;

export const CHALLENGES = { mois: id(2, 1), tempsFort: id(2, 2) } as const;

/**
 * Les Journées du jeu. `apporteur` vide = trouvée par Axion-IA.com (aucune commission).
 * `remboursee` = un avoir total a suivi. Montants HT inventés, en centimes.
 */
export const JOURNEES = [
  { cle: "a-deux", apporteur: "a", n: 2, net: 700_000, le: "2027-03-02" },
  {
    cle: "a-remboursee-avant",
    apporteur: "a",
    n: 1,
    net: 350_000,
    le: "2027-03-03",
    remboursee: "2027-03-20",
  },
  { cle: "a-sous-le-minimum", apporteur: "a", n: 1, net: 10_000, le: "2027-03-04" },
  {
    cle: "a-sans-rapport",
    apporteur: "a",
    n: 1,
    net: 350_000,
    le: "2027-03-05",
    sansRapport: true,
  },
  { cle: "b-une", apporteur: "b", n: 1, net: 350_000, le: "2027-03-08" },
  { cle: "entrant", apporteur: "entrantDeDecembre", n: 2, net: 700_000, le: "2027-03-09" },
  { cle: "presente", apporteur: "presente", n: 1, net: 350_000, le: "2027-03-10" },
  { cle: "essai", apporteur: "dossierEssai", n: 2, net: 700_000, le: "2027-03-11" },
  { cle: "trouvee-par-axion", apporteur: null, n: 1, net: 350_000, le: "2027-03-12" },
  // Temps fort de mai : prime déjà VERSÉE à B, puis la Journée est remboursée.
  {
    cle: "b-remboursee-apres",
    apporteur: "b",
    n: 1,
    net: 350_000,
    le: "2027-05-04",
    remboursee: "2027-06-15",
  },
] as const satisfies ReadonlyArray<{
  cle: string;
  apporteur: keyof typeof APPORTEURS | null;
  n: number;
  net: number;
  le: string;
  remboursee?: string;
  sansRapport?: boolean;
}>;

export type CleJournee = (typeof JOURNEES)[number]["cle"];

/** Identifiant de la facture d'une Journée du jeu. */
export function factureDe(cle: CleJournee): string {
  return id(5, JOURNEES.findIndex((j) => j.cle === cle) + 1);
}

const PRIME_VERSEE = { prime: id(8, 1), commission: id(6, 99), montant: 22_200 } as const;

export function construireBacASable() {
  const personnes = [
    { cle: "a", prenom: "Alix", nom: "Bac-A", signe: "2026-10-05" },
    { cle: "b", prenom: "Bao", nom: "Bac-B", signe: "2026-10-12" },
    { cle: "entrantDeDecembre", prenom: "Camille", nom: "Bac-Entrant", signe: "2026-12-05" },
    { cle: "presente", prenom: "Dominique", nom: "Bac-Presente", signe: "2027-02-01" },
    { cle: "dossierEssai", prenom: "Eden", nom: "Bac-Essai", signe: "2026-10-19" },
  ] as const;

  const apporteurs: Prisma.ApporteurReseauCreateManyInput[] = personnes.map((p) => {
    const email = `${p.nom.toLowerCase()}@bac-a-sable.invalid`;
    return {
      id: APPORTEURS[p.cle],
      prenom: p.prenom,
      nom: encryptPii(p.nom),
      email: encryptPii(email),
      emailHash: empreinte(email),
      statut: "signe",
      statutJuridique: "sas",
      signeParSocieteAt: a(p.signe),
      parrainId: p.cle === "presente" ? APPORTEURS.a : null,
      // Préfixe lu par `dossier-essai.ts` : ce dossier ne gagne aucune prime.
      noteInterne: p.cle === "dossierEssai" ? "ESSAI recette bac à sable" : null,
    };
  });

  const challenge = (
    ident: string,
    titre: string,
    debut: string,
    fin: string,
    paiement: string,
    seuil: number,
    primeHtCents: number,
  ): Prisma.ChallengeApporteurCreateManyInput => ({
    id: ident,
    titre,
    debutLe: jour(debut),
    finLe: jour(fin),
    paiementJusquAu: jour(paiement),
    produit: "journee-ia",
    critere: "facturees_dans_la_periode",
    seuil,
    primeHtCents,
    reglement: `Règlement fictif du bac à sable : ${titre}.`,
    reglementSha256: empreinte(titre),
    statut: "publie",
    publieAt: a("2027-02-18"),
  });
  const challenges = [
    challenge(
      CHALLENGES.mois,
      "Bac à sable — mois",
      "2027-03-01",
      "2027-03-31",
      "2027-04-30",
      2,
      11_100,
    ),
    challenge(
      CHALLENGES.tempsFort,
      "Bac à sable — temps fort",
      "2027-05-01",
      "2027-05-15",
      "2027-05-31",
      1,
      PRIME_VERSEE.montant,
    ),
  ];

  const clients: Prisma.ClientCreateManyInput[] = [];
  const devis: Prisma.DevisCreateManyInput[] = [];
  const factures: Prisma.FactureFormationCreateManyInput[] = [];
  const avoirs: Prisma.FactureFormationCreateManyInput[] = [];
  const commissions: Prisma.CommissionApporteurCreateManyInput[] = [];
  const rapports: Prisma.GarantieJourneeIaCreateManyInput[] = [];

  JOURNEES.forEach((j, i) => {
    const rang = i + 1;
    const rang2 = String(rang).padStart(2, "0");
    const nom = `Bac à sable — entreprise ${rang2}`;
    const clientId = id(3, rang);
    const devisId = id(4, rang);
    const factureId = id(5, rang);
    const remboursee = "remboursee" in j ? j.remboursee : null;
    clients.push({ id: clientId, numero: `BAS-CLI-${rang2}`, raisonSociale: nom });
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
      paidAt: a(j.le),
    });
    if (remboursee)
      avoirs.push({
        ...facture,
        devisId: null,
        id: id(7, rang),
        numero: `BAS-AVO-${rang2}`,
        montantHtCents: -j.net,
        statut: "emise",
        avoirDeId: factureId,
        emiseAt: a(remboursee),
      });
    if (!("sansRapport" in j))
      rapports.push({
        id: id(9, rang),
        clientId,
        devisId,
        factureId,
        prixHtCents: j.net,
        seuilHtCents: j.net,
        dateJournee: jour(j.le),
        rapportRemisLe: jour(j.le),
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
        // Remboursée après le virement de la prime : la commission reste en l'état.
        statut: j.cle === "a-remboursee-avant" ? "annulee" : "due",
      });
  });

  // La prime déjà versée : sa commission et sa ligne, comme après un virement.
  commissions.push({
    id: PRIME_VERSEE.commission,
    apporteurId: APPORTEURS.b,
    factureId: PRIME_VERSEE.prime,
    activite: "prime_challenge",
    palier: `challenge:${CHALLENGES.tempsFort}`,
    factureHtCents: 0,
    montantCents: PRIME_VERSEE.montant,
    statut: "versee",
    verseeAt: a("2027-06-10"),
  });
  const primes: Prisma.ChallengePrimeCreateManyInput[] = [
    {
      id: PRIME_VERSEE.prime,
      challengeId: CHALLENGES.tempsFort,
      apporteurId: APPORTEURS.b,
      statut: "validee",
      atteintLe: jour("2027-05-04"),
      nbJournees: 1,
      preuves: [],
      decideeAt: a("2027-06-05"),
      commissionId: PRIME_VERSEE.commission,
    },
  ];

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

/** Crée ce qui manque, ne touche à rien d'existant. Rend le nombre de lignes créées. */
export async function semerBacASable(prisma: PrismaClient): Promise<number> {
  const jeu = construireBacASable();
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

/** Recompte chaque couple challenge × apporteur avec la règle du constat. N'écrit rien. */
export async function essaiABlanc() {
  const { recompterPrime } = await import("../../src/features/apporteurs-reseau/challenge-constat");
  const lignes: {
    challenge: keyof typeof CHALLENGES;
    apporteur: keyof typeof APPORTEURS;
    journees: number;
    seuil: number;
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
          statut: "publie",
        },
        apporteurId,
      );
      lignes.push({
        challenge: challenge as keyof typeof CHALLENGES,
        apporteur: apporteur as keyof typeof APPORTEURS,
        journees: r.nbJournees,
        seuil: c.seuil,
        factures: r.preuves.map((p) => p.factureId),
      });
    }
  }
  return lignes;
}

async function main(): Promise<void> {
  const refus = refusEnvironnement(process.env);
  if (refus) throw new Error(refus);
  const { PrismaClient } = await import("../generated/client");
  const prisma = new PrismaClient();
  try {
    const contenu = await refusContenu(prisma);
    if (contenu) throw new Error(contenu);
    console.log(`Bac à sable : ${await semerBacASable(prisma)} ligne(s) créée(s).`);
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
