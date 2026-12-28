/**
 * Valider plusieurs primes en un geste, contre un vrai Postgres : une prime fautive refusée et les autres
 * passées, double clic, deux personnes en même temps. Montants et personnes INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/primes-en-lot-postgres.spec.ts
 *
 * Mêmes simulations que `prime-complement-postgres.spec.ts`. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ alertes: [] as string[] }));
const ADMIN = vi.hoisted(() => "00000000-0000-4000-8000-00000000ad01");
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: ADMIN, role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/avoir-client", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/avoir-client")>()),
  prevenirAjustement: vi.fn(),
  prevenirRetenue: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async (a: { code: string }) => {
    h.alertes.push(a.code);
    return true;
  },
}));
vi.mock("@/features/apporteurs-reseau/annuaire", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/annuaire")>()),
  lireRegistre: async () => ({ ok: true, entreprise: { active: true } }),
  lireEntrepriseParSiren: async () => ({ ok: true, entreprise: { active: true } }),
}));
vi.mock("@/features/apporteurs-reseau/primes-contrat-en-vigueur", () => ({
  voiesDesPrimes: async (a: Array<{ id: string }>) => new Map(a.map((x) => [x.id, "autofacture"])),
  apporteursCouvertsParLesPrimes: async (l: Array<{ id: string }>) => new Set(l.map((a) => a.id)),
}));

// Le circuit de paiement des lots n'est pas prêt : l'interrupteur est simulé pour le parcours d'un lot.
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-nature", () => ({
  challengesNatureActifs: () => true,
}));

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

import { empreinteChallenge } from "@/features/apporteurs-reseau/challenge-regles";

const NIVEAUX = [
  [1, 2, 11_100],
  [2, 6, 33_300],
  [3, 10, 77_700],
] as const;
const APRES = new Date("2020-02-10T08:00:00Z");

describe.skipIf(!jetable)("primes validées en lot sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  let lot: typeof import("@/features/apporteurs-reseau/actions-primes-lot");
  let constat: typeof import("@/features/apporteurs-reseau/challenge-constat");
  const apporteurs: string[] = [];
  const clientId = randomUUID();
  const challenges: string[] = [];
  let challengeId = "";
  let a1 = "";

  const nouvelApporteur = async () => {
    const id = randomUUID();
    apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: "Alex",
        nom: "Essai",
        email: `${id}@exemple.invalid`,
        emailHash: id,
        statut: "signe",
        siren: "123456789",
        signeParSocieteAt: new Date("2019-01-02T10:00:00Z"),
      },
    });
    return id;
  };

  /** Une commande de Journées IA, facturée le 15 janvier et payée. Rend l'identifiant de sa commission. */
  const commande = async (apporteurId: string, journees: number) => {
    const lignes = [
      {
        offreCode: "journee-ia",
        designation: "Journée IA",
        quantite: journees,
        prixUnitaireHtCents: 100_000,
      },
    ];
    const suffixe = randomUUID().slice(0, 18);
    const devis = await prisma.devis.create({
      data: {
        numero: `ESSAI-D-${suffixe}`,
        clientId,
        lignes,
        montantTotalHtCents: 100_000 * journees,
        mentionTva: "TVA 20 %",
        dateValidite: new Date("2020-03-01"),
        journeeIa: true,
      },
    });
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-F-${suffixe}`,
        clientId,
        devisId: devis.id,
        lignes,
        montantHtCents: 100_000 * journees,
        statut: "payee",
        emiseAt: new Date("2020-01-15T10:00:00Z"),
        paidAt: new Date("2020-01-20T10:00:00Z"),
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: 20_000 * journees,
        montantTtcCents: 120_000 * journees,
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    const c = await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: facture.id,
        activite: "formation",
        factureHtCents: 100_000 * journees,
        montantCents: 1_000,
        statut: "due",
      },
    });
    return c.id;
  };

  const constater = () => constat.constaterChallengesAvecEtat(APRES, { challengeId });
  const primeDe = (apporteurId: string) =>
    prisma.challengePrime.findFirstOrThrow({ where: { challengeId, apporteurId } });
  beforeAll(async () => {
    for (const n of ["CONSOLE", "PRIMES", "PALIERS"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    ({ prisma } = await import("@/lib/prisma"));
    actions = await import("@/features/apporteurs-reseau/actions-primes-console");
    constat = await import("@/features/apporteurs-reseau/challenge-constat");
    lot = await import("@/features/apporteurs-reseau/actions-primes-lot");
    // La trace pointe un vrai compte de la console.
    await prisma.adminUser.upsert({
      where: { id: ADMIN },
      update: {},
      create: {
        id: ADMIN,
        email: "lot@exemple.invalid",
        name: "Essai",
        passwordHash: "x",
        role: "super_admin",
      },
    });
    await prisma.client.create({
      data: {
        id: clientId,
        numero: `ESSAI-C-${clientId.slice(0, 18)}`,
        raisonSociale: "Client d'essai",
      },
    });
  });

  beforeEach(async () => {
    h.alertes.length = 0;
    // Même période pour chaque essai : les Journées des essais d'avant ne comptent plus.
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: { in: apporteurs } },
      data: { statut: "annulee" },
    });
    challengeId = randomUUID();
    challenges.push(challengeId);
    // Empreinte de publication, niveaux compris : le second argument sert dès que la fonction le lit.
    const reglementSha256 = (empreinteChallenge as (regle: unknown, paliers: unknown) => string)(
      {
        titre: "Challenge d'essai",
        debutLe: "2020-01-01",
        finLe: "2020-01-31",
        paiementJusquAu: "2020-03-31",
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 2,
        primeHtCents: 11_100,
        reglement: "Règlement d'essai.",
      },
      NIVEAUX.map(([marche, seuil, montantHtCents]) => ({ marche, seuil, montantHtCents })),
    );
    await prisma.challengeApporteur.create({
      data: {
        reglementSha256,
        id: challengeId,
        titre: "Challenge d'essai",
        debutLe: new Date("2020-01-01"),
        finLe: new Date("2020-01-31"),
        paiementJusquAu: new Date("2020-03-31"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        niveau: "mensuel",
        version: 1,
        seuil: 2,
        primeHtCents: 11_100,
        reglement: "Règlement d'essai.",
        statut: "publie",
        publieAt: new Date("2020-01-01"),
      },
    });
    await prisma.challengePalier.createMany({
      data: NIVEAUX.map(([rang, seuilJournees, montantHtCents]) => ({
        challengeId,
        versionReglement: 1,
        rang,
        seuilJournees,
        montantHtCents,
        libelle: `Niveau ${rang}`,
      })),
    });
    a1 = await nouvelApporteur();
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!prisma) return;
    // Primes et versements ne se suppriment pas (déclencheurs de la base) : levés pour ce seul ménage d'essai.
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      const primes = await tx.challengePrime.findMany({
        where: { challengeId: { in: challenges } },
        select: { id: true },
      });
      await tx.challengeRemiseLot.deleteMany({
        where: { primeId: { in: primes.map((p) => p.id) } },
      });
      await tx.challengePrimeVersement.deleteMany({
        where: { primeId: { in: primes.map((p) => p.id) } },
      });
      await tx.challengePrime.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengePalier.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengeApporteur.deleteMany({ where: { id: { in: challenges } } });
      // Les numéros d'avoir pris par « ramener » sont réservés à leur apporteur : sans ce ménage, un second
      // passage sur la même base les reprendrait pour un autre et la base refuserait.
      await tx.$executeRaw`DELETE FROM apporteur_numeros_reserves WHERE apporteur_id = ANY(${apporteurs}::uuid[])`;
      await tx.$executeRaw`DELETE FROM pieces_autofacture_apporteur WHERE apporteur_id = ANY(${apporteurs}::uuid[])`;
    });
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.factureFormation.deleteMany({ where: { clientId } });
    await prisma.devis.deleteMany({ where: { clientId } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.activityLog.deleteMany({ where: { adminUserId: ADMIN } });
    await prisma.adminUser.deleteMany({ where: { id: ADMIN } });
    await prisma.$disconnect();
  });

  /** Trois apporteurs au premier niveau, constatés. Rend les identifiants de leurs primes. */
  const troisPrimes = async () => {
    const personnes = [a1, await nouvelApporteur(), await nouvelApporteur()];
    const commandes: string[] = [];
    for (const p of personnes) commandes.push(await commande(p, 2));
    expect(await constater()).toMatchObject({ creees: 3, interrompu: null });
    const primes: string[] = [];
    for (const p of personnes) primes.push((await primeDe(p)).id);
    return { personnes, commandes, primes: primes as [string, string, string] };
  };
  const commissionsDe = async (personnes: string[]) =>
    (
      await prisma.commissionApporteur.findMany({
        where: { apporteurId: { in: personnes }, activite: "prime_challenge" },
      })
    ).map((c) => c.montantCents);
  const statuts = async (ids: string[]) => {
    const lues = await prisma.challengePrime.findMany({ where: { id: { in: ids } } });
    return ids.map((id) => lues.find((p) => p.id === id)?.statut);
  };
  const traces = (ids: string[]) =>
    prisma.activityLog.findMany({
      where: { action: "challenge_prime.validation_en_lot", targetId: { in: ids } },
    });

  it("une prime fautive est refusée avec son motif, les autres passent, chacune a sa trace", async () => {
    const { personnes, commandes, primes } = await troisPrimes();
    // La vente de la deuxième personne est annulée après le constat.
    await prisma.commissionApporteur.update({
      where: { id: commandes[1]! },
      data: { statut: "annulee" },
    });
    expect(await lot.validerPrimesEnLot(challengeId, primes)).toEqual({
      ok: true,
      validees: [primes[0], primes[2]],
      refusees: [{ id: primes[1], code: "sous_seuil" }],
    });
    expect(await statuts(primes)).toEqual(["validee", "a_valider", "validee"]);
    expect(await commissionsDe(personnes)).toEqual([11_100, 11_100]);
    const lues = await traces(primes);
    expect(lues).toHaveLength(3);
    expect(lues.map((t) => (t.changes as { resultat: string }).resultat).sort()).toEqual([
      "sous_seuil",
      "validee",
      "validee",
    ]);
  });

  it("double clic : deux envois du même lot ne valident qu'une fois", async () => {
    const { personnes, primes } = await troisPrimes();
    const [a, b] = await Promise.all([
      lot.validerPrimesEnLot(challengeId, primes),
      lot.validerPrimesEnLot(challengeId, primes),
    ]);
    if (!a.ok || !b.ok) throw new Error("lot refusé");
    expect([...a.validees, ...b.validees].sort()).toEqual([...primes].sort());
    expect([...a.refusees, ...b.refusees].map((r) => r.code)).toEqual(
      Array(3).fill("deja_decidee"),
    );
    expect(await commissionsDe(personnes)).toEqual([11_100, 11_100, 11_100]);
    expect(await lot.validerPrimesEnLot(challengeId, primes)).toMatchObject({ validees: [] });
    expect(await commissionsDe(personnes)).toHaveLength(3);
  });

  it("deux personnes en même temps, lot et validation seule, en ordre inverse : une fois chacune", async () => {
    const { personnes, primes } = await troisPrimes();
    const [a, b, seule] = await Promise.all([
      lot.validerPrimesEnLot(challengeId, primes),
      lot.validerPrimesEnLot(challengeId, [...primes].reverse()),
      actions.validerPrime(primes[1], true),
    ]);
    if (!a.ok || !b.ok) throw new Error("lot refusé");
    expect(a.validees.length + b.validees.length + (seule.ok ? 1 : 0)).toBe(3);
    expect(await commissionsDe(personnes)).toEqual([11_100, 11_100, 11_100]);
    expect(await statuts(primes)).toEqual(["validee", "validee", "validee"]);
  });

  it("page restée ouverte : le constat a ajouté des Journées, la prime attend un nouveau contrôle", async () => {
    await commande(a1, 2);
    await constater();
    const vue = await primeDe(a1);
    await commande(a1, 4);
    await constater();
    expect(
      await lot.validerPrimesEnLot(challengeId, [vue.id], { [vue.id]: vue.nbJournees }),
    ).toMatchObject({ validees: [], refusees: [{ code: "compte_change" }] });
    expect(await commissionsDe([a1])).toEqual([]);
    expect(await lot.validerPrimesEnLot(challengeId, [vue.id], { [vue.id]: 6 })).toMatchObject({
      validees: [vue.id],
    });
    expect(await commissionsDe([a1])).toEqual([33_300]);
  });

  it("une prime d'un autre challenge n'est pas validée ; paliers éteints, rien ne s'écrit", async () => {
    const { personnes, primes } = await troisPrimes();
    expect(await lot.validerPrimesEnLot(randomUUID(), primes)).toMatchObject({ validees: [] });
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "false");
    expect(await lot.validerPrimesEnLot(challengeId, primes)).toEqual({
      ok: false,
      code: "eteint",
    });
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    expect(await commissionsDe(personnes)).toEqual([]);
  });
});
