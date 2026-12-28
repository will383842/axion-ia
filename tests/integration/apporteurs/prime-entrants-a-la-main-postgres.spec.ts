/**
 * Entrants, une vente pour un seul challenge et prime créée à la main, contre un vrai Postgres :
 * remboursements, constat relancé, réglage éteint, gestes ensemble. Montants et personnes INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/prime-entrants-a-la-main-postgres.spec.ts
 *
 * Challenges, niveaux, primes, versements, factures, avoirs, devis et commissions sont réels ; seuls le
 * registre public, le contrat qui prévoit les primes, la session et les e-mails sont simulés. Sème ses
 * propres lignes et les supprime. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/avoir-client", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/avoir-client")>()),
  prevenirAjustement: vi.fn(),
  prevenirRetenue: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/annuaire", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/annuaire")>()),
  lireRegistre: async () => ({ ok: true, entreprise: { active: true } }),
  lireEntrepriseParSiren: async () => ({ ok: true, entreprise: { active: true } }),
}));
vi.mock("@/features/apporteurs-reseau/primes-contrat-en-vigueur", () => ({
  voiesDesPrimes: async (l: Array<{ id: string }>) => new Map(l.map((x) => [x.id, "autofacture"])),
  apporteursCouvertsParLesPrimes: async (l: Array<{ id: string }>) => new Set(l.map((a) => a.id)),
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

type Niveaux = ReadonlyArray<readonly [number, number]>;
const DECEMBRE: Niveaux = [
  [2, 11_100],
  [6, 33_300],
  [10, 77_700],
];
const JANVIER: Niveaux = [
  [2, 22_200],
  [6, 44_400],
  [10, 88_800],
];
const FEVRIER = new Date("2027-02-05T08:00:00Z");
const d = (j: string) => new Date(`${j}T00:00:00Z`);

describe.skipIf(!jetable)("entrants et prime à la main sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  let constat: typeof import("@/features/apporteurs-reseau/challenge-constat");
  const apporteurs: string[] = [];
  const clientId = randomUUID();
  const challenges: string[] = [];
  let dec = "";
  let jan = "";
  let a1 = "";

  const nouvelApporteur = async (signeLe: string) => {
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
        signeParSocieteAt: new Date(`${signeLe}T10:00:00Z`),
      },
    });
    return id;
  };

  const lignes = (journees: number) => [
    {
      offreCode: "journee-ia",
      designation: "Journée IA",
      quantite: journees,
      prixUnitaireHtCents: 100_000,
    },
  ];
  const facturer = async (journees: number, jour: string, plus: Record<string, unknown>) => {
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-F-${randomUUID().slice(0, 18)}`,
        clientId,
        lignes: lignes(Math.abs(journees)),
        montantHtCents: 100_000 * journees,
        statut: "payee",
        emiseAt: new Date(`${jour}T10:00:00Z`),
        paidAt: new Date(`${jour}T12:00:00Z`),
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: 20_000 * journees,
        montantTtcCents: 120_000 * journees,
        tvaExoneree: false,
        regimeTva: "assujetti",
        ...plus,
      },
    });
    // Une facture « payée » a son encaissement : sans lui, la prime attend comme la commission.
    if (journees > 0)
      await prisma.payment.create({
        data: {
          factureFormationId: facture.id,
          provider: "manual_check",
          type: "balance",
          status: "succeeded",
          amountCents: 120_000 * journees,
          paidAt: new Date(`${jour}T12:00:00Z`),
        },
      });
    return facture;
  };
  /** Une commande de Journées IA, facturée et payée le même jour. */
  /** `rang` fixe la tête de l'identifiant de facture, donc sa place au tri à date égale. */
  const vente = async (jour: string, journees = 1, apporteurId = a1, rang?: string) => {
    const devis = await prisma.devis.create({
      data: {
        numero: `ESSAI-D-${randomUUID().slice(0, 18)}`,
        clientId,
        lignes: lignes(journees),
        montantTotalHtCents: 100_000 * journees,
        mentionTva: "TVA 20 %",
        dateValidite: d("2027-12-31"),
        journeeIa: true,
      },
    });
    const facture = await facturer(journees, jour, {
      devisId: devis.id,
      ...(rang && { id: `${rang}${randomUUID().slice(1)}` }),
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
    return { commissionId: c.id, factureId: facture.id, numero: facture.numero };
  };
  const ventes = async (jour: string, n: number, apporteurId = a1) => {
    const l = [];
    for (let i = 0; i < n; i += 1) l.push(await vente(jour, 1, apporteurId));
    return l;
  };
  const rembourser = (commissionId: string) =>
    prisma.commissionApporteur.update({
      where: { id: commissionId },
      data: { statut: "annulee" },
    });

  /** L'empreinte posée à la publication, niveaux compris. À rappeler si un essai change la règle. */
  const figer = async (id: string) => {
    const c = await prisma.challengeApporteur.findUniqueOrThrow({ where: { id } });
    const niveaux = await prisma.challengePalier.findMany({
      where: { challengeId: id, versionReglement: c.version ?? 1 },
      orderBy: { rang: "asc" },
    });
    const jour = (v: Date | null) => (v ? v.toISOString().slice(0, 10) : null);
    const { empreinteChallenge } = await import("@/features/apporteurs-reseau/challenge-regles");
    await prisma.challengeApporteur.update({
      where: { id },
      data: {
        reglementSha256: empreinteChallenge(
          {
            ...c,
            debutLe: jour(c.debutLe),
            finLe: jour(c.finLe),
            paiementJusquAu: jour(c.paiementJusquAu),
            affiche: undefined,
          } as never,
          niveaux.map((p) => ({
            marche: p.rang,
            seuil: p.seuilJournees,
            montantHtCents: p.montantHtCents,
          })),
        ),
      },
    });
  };

  const nouveauChallenge = async (
    niveaux: Niveaux,
    plus: Record<string, unknown> & { debutLe: Date; finLe: Date },
  ) => {
    const id = randomUUID();
    challenges.push(id);
    await prisma.challengeApporteur.create({
      data: {
        id,
        titre: "Challenge d'essai",
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        niveau: "mensuel",
        version: 1,
        seuil: niveaux[0]![0],
        primeHtCents: niveaux[0]![1],
        reglement: "Règlement d'essai.",
        statut: "publie",
        publieAt: d("2026-11-01"),
        ...plus,
      },
    });
    await prisma.challengePalier.createMany({
      data: niveaux.map(([seuilJournees, montantHtCents], i) => ({
        challengeId: id,
        versionReglement: 1,
        rang: i + 1,
        seuilJournees,
        montantHtCents,
        libelle: `Niveau ${i + 1}`,
      })),
    });
    await figer(id);
    return id;
  };
  const decembreEtJanvier = async (
    niveauxJanvier: Niveaux = JANVIER,
    niveauxDecembre: Niveaux = DECEMBRE,
  ) => {
    dec = await nouveauChallenge(niveauxDecembre, {
      debutLe: d("2026-12-01"),
      finLe: d("2026-12-31"),
      paiementJusquAu: d("2027-02-14"),
      entrantsDepuis: d("2026-12-01"),
      entrantsJusquAu: d("2027-01-31"),
    });
    jan = await nouveauChallenge(niveauxJanvier, {
      debutLe: d("2027-01-01"),
      finLe: d("2027-01-31"),
      paiementJusquAu: d("2027-03-17"),
    });
  };

  const constater = (maintenant = FEVRIER, challengeId?: string) =>
    constat.constaterChallengesAvecEtat(maintenant, challengeId ? { challengeId } : {});
  const prime = (challengeId: string, apporteurId = a1) =>
    prisma.challengePrime.findFirst({ where: { challengeId, apporteurId } });
  const valider = async (challengeId: string) =>
    actions.validerPrime((await prime(challengeId))!.id, true);
  const aLaMain = (challengeId: string, numeros: string[]) =>
    actions.creerPrimeManuelle(challengeId, a1, numeros, "sur pièces");
  /** Ce que la personne doit encore toucher au titre des primes. */
  const du = async (apporteurId = a1) =>
    (
      await prisma.commissionApporteur.findMany({
        where: {
          apporteurId,
          activite: "prime_challenge",
          statut: { notIn: ["annulee", "reprise", "retenue"] },
          litigeDepuis: null,
        },
      })
    ).reduce((n, c) => n + (c.montantCents ?? 0), 0);
  /** Aucune facture n'est tenue par deux primes vivantes au-delà de ce qu'elle porte. */
  const jamaisDeuxFois = async (portees: number) => {
    const primes = await prisma.challengePrime.findMany({
      where: { apporteurId: a1, statut: { in: ["a_valider", "validee"] } },
    });
    const total = new Map<string, number>();
    for (const p of primes)
      for (const x of p.preuves as Array<{ factureId: string; journees: number }>)
        total.set(x.factureId, (total.get(x.factureId) ?? 0) + x.journees);
    for (const n of total.values()) expect(n).toBeLessThanOrEqual(portees);
  };

  const menage = async () => {
    // Primes et versements ne se suppriment pas (déclencheurs de la base) : levés pour ce seul ménage d'essai.
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      const primes = await tx.challengePrime.findMany({
        where: { challengeId: { in: challenges } },
        select: { id: true },
      });
      await tx.challengePrimeVersement.deleteMany({
        where: { primeId: { in: primes.map((p) => p.id) } },
      });
      await tx.challengePrime.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengePalier.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengeApporteur.deleteMany({ where: { id: { in: challenges } } });
      await tx.$executeRaw`DELETE FROM apporteur_numeros_reserves WHERE apporteur_id = ANY(${apporteurs}::uuid[])`;
      await tx.$executeRaw`DELETE FROM pieces_autofacture_apporteur WHERE apporteur_id = ANY(${apporteurs}::uuid[])`;
    });
  };

  beforeAll(async () => {
    for (const n of ["CONSOLE", "PRIMES"]) vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    ({ prisma } = await import("@/lib/prisma"));
    actions = await import("@/features/apporteurs-reseau/actions-primes-console");
    constat = await import("@/features/apporteurs-reseau/challenge-constat");
    await prisma.client.create({
      data: {
        id: clientId,
        numero: `ESSAI-C-${clientId.slice(0, 18)}`,
        raisonSociale: "Client d'essai",
      },
    });
  });

  beforeEach(async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    // Les challenges et les ventes des essais d'avant ne comptent plus.
    await menage();
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: { in: apporteurs } },
      data: { statut: "annulee" },
    });
    a1 = await nouvelApporteur("2026-12-01");
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!prisma) return;
    await menage();
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.factureFormation.deleteMany({
      where: { clientId, NOT: { avoirDeId: null } },
    });
    await prisma.payment.deleteMany({ where: { factureFormation: { clientId } } });
    await prisma.factureFormation.deleteMany({ where: { clientId } });
    await prisma.devis.deleteMany({ where: { clientId } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.$disconnect();
  });

  const arreter = (id: string, le: string) =>
    prisma.challengeApporteur.update({ where: { id }, data: { suspenduLe: new Date(le) } });
  it("témoin sans arrêt : les ventes de janvier vont au challenge qui paie le plus", async () => {
    await decembreEtJanvier([[2, 22_200]], [[2, 88_800]]);
    await ventes("2027-01-12", 2);
    await constater();
    expect([(await prime(dec))?.montantHtCents, (await prime(jan))?.montantHtCents]).toEqual([
      88_800,
      undefined,
    ]);
  });
  it("arrêté le 05/01, vendu le 12/01 : l'arrêté ne retient pas la vente, janvier paie", async () => {
    await decembreEtJanvier([[2, 22_200]], [[2, 88_800]]);
    await arreter(dec, "2027-01-05T10:00:00Z");
    await ventes("2027-01-12", 2);
    await constater();
    expect([(await prime(dec))?.montantHtCents, (await prime(jan))?.montantHtCents]).toEqual([
      undefined,
      22_200,
    ]);
  });
  it("arrêté le 15/01, vendu le 12/01 : ce qui est payé avant reste dû au niveau de l'arrêté", async () => {
    await decembreEtJanvier([[2, 22_200]], [[2, 88_800]]);
    await arreter(dec, "2027-01-15T10:00:00Z");
    await ventes("2027-01-12", 2);
    await constater();
    expect((await prime(dec))?.montantHtCents).toBe(88_800);
    expect(await valider(dec)).toMatchObject({ ok: true });
    await constater();
    expect(await du()).toBe(88_800);
  });
  const decider = (challengeId: string, numeroFacture: string, geste: string, journees?: number) =>
    actions.deciderJournee({
      challengeId,
      apporteurId: a1,
      numeroFacture,
      geste,
      motif: "essai",
      ...(journees ? { journees } : {}),
    });
  it("écartées de décembre à la main : janvier les compte et les paie", async () => {
    await decembreEtJanvier([[2, 22_200]], [[2, 88_800]]);
    const v = await ventes("2027-01-12", 2);
    await constater();
    for (const x of v) expect(await decider(dec, x.numero, "ecarter")).toEqual({ ok: true });
    await constater();
    expect((await prime(dec))?.statut).toBe("refusee");
    expect((await prime(jan))?.montantHtCents).toBe(22_200);
    expect(await valider(jan)).toEqual({ ok: true });
    expect(await du()).toBe(22_200);
  });
  it("comptées à la main pour décembre, payées trop tard : une seule prime les tient, et se valide", async () => {
    await decembreEtJanvier([[2, 22_200]], [[2, 88_800]]);
    const mars = new Date("2027-03-10T08:00:00Z");
    const v = await ventes("2027-01-12", 2);
    await prisma.factureFormation.updateMany({
      where: { id: { in: v.map((x) => x.factureId) } },
      data: { paidAt: new Date("2027-03-05T12:00:00Z") },
    });
    await constater(mars);
    for (const x of v) expect((await decider(dec, x.numero, "compter")).ok).toBe(true);
    await constater(mars);
    await jamaisDeuxFois(1);
    expect((await prime(jan))?.statut).toBe("refusee");
    expect(await valider(dec)).toEqual({ ok: true });
    expect(await du()).toBe(88_800);
  });
  it("trois Journées, une écartée de décembre : deux pour décembre, une pour janvier, toutes deux payées", async () => {
    await decembreEtJanvier([[1, 11_100]], [[2, 88_800]]);
    const v = await vente("2027-01-12", 3);
    expect((await decider(dec, v.numero, "ecarter", 1)).ok).toBe(true);
    await constater();
    expect([(await prime(dec))?.nbJournees, (await prime(jan))?.nbJournees]).toEqual([2, 1]);
    expect(await valider(dec)).toEqual({ ok: true });
    expect(await valider(jan)).toEqual({ ok: true });
    expect(await du()).toBe(99_900);
  });
  /**
   * Lot 5-C5 : la SIMULATION passe AVANT le constat, sur la même base ; le constat doit ensuite écrire
   * exactement ce qu'elle annonçait, challenge par challenge.
   */
  const memeQueLeConstat = async (maintenant = FEVRIER) => {
    const { simulerChallenge } = await import("@/features/apporteurs-reseau/challenge-simulation");
    const annonce: Array<[number, number] | null> = [];
    for (const id of [dec, jan]) {
      const r = await simulerChallenge(id, maintenant);
      if (!r.ok) throw new Error(r.code);
      const l = r.lignes.find((x) => x.apporteurId === a1);
      annonce.push(l && l.aValiderHtCents ? [l.nbJournees, l.aValiderHtCents] : null);
    }
    await constater(maintenant);
    const ecrit: Array<[number, number] | null> = [];
    for (const id of [dec, jan]) {
      const p = await prime(id);
      ecrit.push(p?.statut === "a_valider" ? [p.nbJournees, p.montantHtCents!] : null);
    }
    expect(annonce).toEqual(ecrit);
    return ecrit;
  };
  const poser = (
    challengeId: string,
    factureId: string,
    decision: "compter" | "ecarter",
    journees?: number,
  ) =>
    prisma.challengeDecisionJournee.create({
      data: {
        challengeId,
        apporteurId: a1,
        factureId,
        decision,
        journees: journees ?? null,
        motif: "motif libre d'essai",
        decideePar: "adm-1",
      },
    });

  it("simulation = constat : partage entre les deux challenges", async () => {
    await decembreEtJanvier();
    await ventes("2027-01-12", 8);
    expect(await memeQueLeConstat()).toEqual([
      [6, 33_300],
      [2, 22_200],
    ]);
  });
  it("simulation = constat : entrant de décembre, une Journée en décembre et une en janvier", async () => {
    await decembreEtJanvier([[20, 22_200]]);
    await ventes("2026-12-12", 1);
    await ventes("2027-01-12", 1);
    expect(await memeQueLeConstat()).toEqual([[2, 11_100], null]);
  });
  it("simulation = constat : challenge arrêté", async () => {
    await decembreEtJanvier([[2, 22_200]], [[2, 88_800]]);
    await arreter(dec, "2027-01-05T10:00:00Z");
    await ventes("2027-01-12", 2);
    expect(await memeQueLeConstat()).toEqual([null, [2, 22_200]]);
  });
  it("simulation = constat : Journées écartées à la main, en entier puis en partie", async () => {
    await decembreEtJanvier([[2, 22_200]], [[2, 88_800]]);
    const v = await ventes("2027-01-12", 2);
    for (const x of v) await poser(dec, x.factureId, "ecarter");
    expect(await memeQueLeConstat()).toEqual([null, [2, 22_200]]);
  });
  it("simulation = constat : une Journée d'une commande de trois écartée", async () => {
    await decembreEtJanvier([[1, 11_100]], [[2, 88_800]]);
    const v = await vente("2027-01-12", 3);
    await poser(dec, v.factureId, "ecarter", 1);
    expect(await memeQueLeConstat()).toEqual([
      [2, 88_800],
      [1, 11_100],
    ]);
  });
  it("simulation = constat : comptées à la main, payées trop tard", async () => {
    await decembreEtJanvier([[2, 22_200]], [[2, 88_800]]);
    const v = await ventes("2027-01-12", 2);
    await prisma.factureFormation.updateMany({
      where: { id: { in: v.map((x) => x.factureId) } },
      data: { paidAt: new Date("2027-03-05T12:00:00Z") },
    });
    for (const x of v) await poser(dec, x.factureId, "compter");
    expect(await memeQueLeConstat(new Date("2027-03-10T08:00:00Z"))).toEqual([[2, 88_800], null]);
  });
  it("simulation : montant corrigé à la main, ni réécrit ni complété", async () => {
    await decembreEtJanvier([[20, 22_200]]);
    await ventes("2027-01-12", 2);
    await constater();
    const p = (await prime(dec))!;
    await prisma.challengePrime.update({
      where: { id: p.id },
      data: {
        montantHtCents: 5_000,
        montantCorrigeHtCents: 5_000,
        correctionCode: "autre",
        correctionMotif: "essai",
        corrigeePar: "adm-1",
        corrigeeAt: FEVRIER,
      },
    });
    expect((await memeQueLeConstat())[0]).toEqual([2, 5_000]);
  });

  it("« Pourquoi ce montant ? » : écartées à la main, motif en console, mention seule dans l'espace", async () => {
    const { expliquerPrime, expliquerPrimePourApporteur } =
      await import("@/features/apporteurs-reseau/challenge-pourquoi");
    await decembreEtJanvier([[20, 22_200]]);
    const v = await ventes("2027-01-12", 3);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    const id = (await prime(dec))!.id;
    await poser(dec, v[0]!.factureId, "ecarter");
    const r = await expliquerPrime(id);
    if (!r.ok) throw new Error(r.code);
    expect(r.explication.comparaison).toMatchObject({
      nbJourneesAujourdhui: 2,
      ecart: true,
      ecartees: [{ numero: v[0]!.numero, motif: "ecartee_a_la_main", etaitComptee: true }],
    });
    expect(r.explication.decisionsJournees).toMatchObject([
      { numero: v[0]!.numero, decision: "ecarter", motif: "motif libre d'essai" },
    ]);
    const e = await expliquerPrimePourApporteur(id, a1);
    if (!e.ok) throw new Error(e.code);
    expect(e.explication.journeesALaMain).toEqual([
      { factureId: v[0]!.factureId, numero: v[0]!.numero, geste: "ecarter", journees: null },
    ]);
    expect(JSON.stringify(e)).not.toMatch(/motif libre|adm-1|100000|120000/);
  });

  it("simulation = constat : corrigée, refusée par le constat, puis rouverte", async () => {
    await decembreEtJanvier([[20, 22_200]]);
    const v = await ventes("2027-01-12", 2);
    await constater();
    await prisma.challengePrime.update({
      where: { id: (await prime(dec))!.id },
      data: {
        montantHtCents: 5_000,
        montantCorrigeHtCents: 5_000,
        correctionCode: "autre",
        correctionMotif: "essai",
        corrigeePar: "adm-1",
        corrigeeAt: FEVRIER,
      },
    });
    await rembourser(v[0]!.commissionId);
    await constater();
    expect((await prime(dec))!.statut).toBe("refusee");
    await ventes("2027-01-13", 1);
    expect((await memeQueLeConstat())[0]).toEqual([2, 5_000]);
  });
  it("simulation = constat : prime à la main hors période, puis des ventes de plus", async () => {
    await decembreEtJanvier([[20, 22_200]]);
    const v = await vente("2027-02-03", 2);
    expect(await aLaMain(dec, [v.numero])).toEqual({ ok: true });
    expect((await memeQueLeConstat())[0]).toEqual([2, 11_100]);
    await ventes("2027-01-14", 6);
    expect((await memeQueLeConstat())[0]).toEqual([2, 11_100]);
  });
  it("« Pourquoi ce montant ? » : remboursée en partie, puis le reste écarté à la main", async () => {
    const { expliquerPrime } = await import("@/features/apporteurs-reseau/challenge-pourquoi");
    await decembreEtJanvier([[20, 22_200]]);
    const x = await vente("2027-01-12", 3);
    await ventes("2027-01-13", 3);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    await facturer(-2, "2027-01-20", { avoirDeId: x.factureId });
    await poser(dec, x.factureId, "ecarter", 1);
    const r = await expliquerPrime((await prime(dec))!.id);
    if (!r.ok) throw new Error(r.code);
    expect(r.explication.comparaison).toMatchObject({
      nbJourneesAujourdhui: 3,
      ecartees: [{ numero: x.numero, motif: "ecartee_a_la_main" }],
    });
  });
  it("« Pourquoi ce montant ? » : une Journée sur trois écartée, puis tout remboursé : « remboursée »", async () => {
    const { expliquerPrime } = await import("@/features/apporteurs-reseau/challenge-pourquoi");
    await decembreEtJanvier([[20, 22_200]]);
    const x = await vente("2027-01-12", 3);
    await ventes("2027-01-13", 3);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    await poser(dec, x.factureId, "ecarter", 1);
    await facturer(-3, "2027-01-20", { avoirDeId: x.factureId });
    const r = await expliquerPrime((await prime(dec))!.id);
    if (!r.ok) throw new Error(r.code);
    expect(r.explication.comparaison).toMatchObject({
      ecartees: [{ numero: x.numero, motif: "remboursee" }],
    });
  });
  it("« Pourquoi ce montant ? » : commandée après la fin du contrat, jamais dite « payée trop tard »", async () => {
    const { expliquerPrimePourApporteur } =
      await import("@/features/apporteurs-reseau/challenge-pourquoi");
    await decembreEtJanvier([[20, 22_200]]);
    await prisma.challengeApporteur.update({
      where: { id: dec },
      data: { reglement: "Le contrat doit être en cours le jour où le client signe la commande." },
    });
    await figer(dec);
    await ventes("2027-01-12", 2);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    await prisma.apporteurReseau.update({
      where: { id: a1 },
      data: { resilieAt: new Date("2027-01-15T10:00:00Z") },
    });
    const tard = await vente("2027-01-20", 1);
    const r = await expliquerPrimePourApporteur((await prime(dec))!.id, a1);
    if (!r.ok) throw new Error(r.code);
    expect(r.explication.comparaison).toMatchObject({
      nbJourneesAujourdhui: 2,
      nouvelles: [],
      ecartees: [{ numero: tard.numero, motif: "hors_contrat" }],
    });
  });

  it("niveaux de décembre changés hors publication : janvier garde ses ventes", async () => {
    await decembreEtJanvier(
      [[2, 22_200]],
      [
        [2, 11_100],
        [6, 12_000],
      ],
    );
    await ventes("2027-01-12", 6);
    await constater();
    expect((await prime(jan))?.montantHtCents).toBe(22_200);
    await prisma.challengePalier.updateMany({
      where: { challengeId: dec, rang: 2 },
      data: { montantHtCents: 99_900 },
    });
    await constater();
    expect((await prime(jan))?.statut).toBe("a_valider");
    expect((await prime(jan))?.montantHtCents).toBe(22_200);
  });

  it("contrat fini : une vente commandée après ne prend pas la place d'une vente due", async () => {
    await decembreEtJanvier([[2, 22_200]], [[2, 11_100]]);
    for (const id of [dec, jan]) {
      await prisma.challengeApporteur.update({
        where: { id },
        data: {
          reglement: "Le contrat doit être en cours le jour où le client signe la commande.",
        },
      });
      await figer(id);
    }
    // Rangs : sans la règle, décembre prendrait la vente « 1 » et rien ne serait payable.
    for (const [jour, rang, commandee] of [
      ["2026-12-10", "5", "2026-12-09"],
      ["2027-01-12", "f", "2027-01-10"],
      ["2027-01-20", "1", "2027-01-18"],
      ["2027-01-20", "2", "2027-01-18"],
    ] as const) {
      const { factureId } = await vente(jour, 1, a1, rang);
      const { devisId } = await prisma.factureFormation.findUniqueOrThrow({
        where: { id: factureId },
      });
      await prisma.devis.update({
        where: { id: devisId! },
        data: { acceptedAt: new Date(`${commandee}T10:00:00Z`) },
      });
    }
    await prisma.apporteurReseau.update({
      where: { id: a1 },
      data: { resilieAt: new Date("2027-01-15T10:00:00Z") },
    });
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    expect(await prime(jan)).toBeNull();
    expect(await du()).toBe(11_100);
  });

  it("prime à la main contestée puis libérée : ses pièces font foi", async () => {
    vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "true");
    await decembreEtJanvier();
    const v = await vente("2027-02-10", 2);
    expect(await aLaMain(dec, [v.numero])).toEqual({ ok: true });
    expect(await valider(dec)).toEqual({ ok: true });
    const id = (await prime(dec))!.commissionId!;
    await prisma.commissionApporteur.update({
      where: { id },
      data: { litigeDepuis: new Date(), litigeMotif: "Le client conteste" },
    });
    const { leverSuspension } = await import("@/features/apporteurs-reseau/litige");
    const r = await leverSuspension(id, null, FEVRIER);
    vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "false");
    expect(r).toMatchObject({ ok: true });
    expect(await du()).toBe(11_100);
  });

  it("la carte de l'apporteur compte comme le constat : entrant, puis prime à la main", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    const { avancementChallenge } =
      await import("@/features/apporteurs-reseau/challenge-avancement");
    const carte = async () => {
      const r = await avancementChallenge(a1, dec, new Date(FEVRIER));
      return r.etat === "ok" ? { nombre: r.ligne.releve.nombre, prime: r.ligne.prime } : r.etat;
    };
    const juste = { nombre: 2, prime: { etat: "enregistree", montantHtCents: 11_100 } };
    await decembreEtJanvier([[20, 22_200]]);
    await ventes("2027-01-12", 2);
    await constater();
    expect(await carte()).toEqual(juste);
    a1 = await nouvelApporteur("2026-12-01");
    const v = await vente("2027-02-10", 2);
    expect(await aLaMain(dec, [v.numero])).toEqual({ ok: true });
    expect(await carte()).toEqual(juste);
  });

  const expliquer = async (challengeId: string) => {
    vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    const { lireChallengesDesCommissions } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/_v10/commissions/lecture-challenges");
    const ligne = { etat: "due" } as never;
    const id = (await prime(challengeId))!.commissionId!;
    const r = await lireChallengesDesCommissions(a1, new Map([[ligne, id]]));
    const p = r?.primes.get(ligne);
    return p && { montant: p.montantHtCents, ...p.journees };
  };

  it("« Pourquoi ce montant ? » d'un entrant : une Journée de sa fenêtre n'est jamais dite « hors période »", async () => {
    await decembreEtJanvier([[20, 22_200]]);
    await ventes("2026-12-12", 1);
    await ventes("2027-01-12", 1);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    const e = await expliquer(dec);
    expect(e).toMatchObject({
      montant: 11_100,
      total: 2,
      retirees: [],
      ajoutees: [],
      ecartees: [],
    });
  });

  it("« Pourquoi ce montant ? » : une vente comptée pour décembre n'est pas annoncée sur janvier", async () => {
    await decembreEtJanvier();
    await ventes("2027-01-12", 8);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    expect(await valider(jan)).toEqual({ ok: true });
    expect(await du()).toBe(55_500);
    const a = await expliquer(dec);
    const b = await expliquer(jan);
    expect(a).toMatchObject({
      montant: 33_300,
      total: 6,
      retirees: [],
      ajoutees: [],
      ecartees: [],
    });
    expect(b).toMatchObject({
      montant: 22_200,
      total: 2,
      retirees: [],
      ajoutees: [],
      ecartees: [],
    });
  });

  it("« Pourquoi ce montant ? » d'un entrant : la vente remboursée depuis est la seule retirée", async () => {
    await decembreEtJanvier([[20, 22_200]]);
    const v = await ventes("2027-01-12", 3);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    await rembourser(v[0]!.commissionId);
    const e = await expliquer(dec);
    expect(e).toMatchObject({
      montant: 11_100,
      total: 3,
      retirees: [{ motif: "commission_annulee" }],
      ecartees: [],
    });
  });

  it("prime à la main, client remboursé avant le virement : à reprendre, somme gelée", async () => {
    await decembreEtJanvier();
    const v = await vente("2027-02-10", 2);
    expect(await aLaMain(dec, [v.numero])).toEqual({ ok: true });
    expect(await valider(dec)).toEqual({ ok: true });
    await rembourser(v.commissionId);
    await constater();
    expect((await prime(dec))!.statut).toBe("a_reprendre");
    expect(await du()).toBe(0);
  });

  it("remboursement puis clic : jamais une vente payée deux fois", async () => {
    await decembreEtJanvier();
    const l = await ventes("2026-12-10", 7);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    for (const v of l.slice(0, 4)) await rembourser(v.commissionId);
    await ventes("2027-01-12", 6);
    await constater();
    expect(await valider(jan)).toEqual({ ok: true });
    await jamaisDeuxFois(1);
    // 9 Journées restent : 6 en décembre et 3 en janvier.
    expect(await du()).toBe(55_500);
  });

  it("les ventes promises à un complément ne partent pas dans une prime à la main", async () => {
    await decembreEtJanvier();
    await ventes("2026-12-10", 4);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    const l = await ventes("2027-01-12", 2);
    await constater();
    expect(
      (
        await aLaMain(
          jan,
          l.map((v) => v.numero),
        )
      ).ok,
    ).toBe(false);
    expect(await valider(dec)).toEqual({ ok: true });
    expect(await du()).toBe(33_300);
  });

  it("commande partagée puis remboursée en partie : on ne doit plus que ce qui reste vendu", async () => {
    await decembreEtJanvier();
    await ventes("2026-12-10", 5);
    const commande = await vente("2027-01-12", 3);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    expect(await valider(jan)).toEqual({ ok: true });
    expect(await du()).toBe(55_500);
    await facturer(-1, "2027-01-20", { avoirDeId: commande.factureId });
    await constater();
    await constater();
    expect(await du()).toBe(33_300);
    expect((await prime(jan))!.statut).toBe("a_reprendre");
  });

  it("une Journée remboursée n'est plus acquise : la vente suivante la remplace", async () => {
    await decembreEtJanvier([[2, 11_100]]);
    const l = await ventes("2026-12-10", 6);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    await rembourser(l[0]!.commissionId);
    await ventes("2027-01-10", 2);
    await constater();
    await constater();
    expect((await prime(dec))!.montantHtCents).toBe(33_300);
    expect(await du()).toBe(33_300);
    await jamaisDeuxFois(1);
  });

  it("une prime validée rend le surplus : janvier est créé", async () => {
    await decembreEtJanvier();
    await ventes("2026-12-10", 5);
    await ventes("2027-01-10", 1);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    await ventes("2026-12-12", 1);
    await ventes("2027-01-11", 1);
    await constater();
    expect((await prime(dec))!.montantHtCents).toBe(33_300);
    expect((await prime(jan))?.montantHtCents).toBe(22_200);
    await jamaisDeuxFois(1);
  });

  it("constat relancé sur un seul challenge : jamais deux primes sur les mêmes ventes", async () => {
    await decembreEtJanvier();
    await ventes("2027-01-12", 2);
    await constater();
    await constater(FEVRIER, dec);
    await constater(FEVRIER, jan);
    expect(await prime(dec)).toBeNull();
    expect(await valider(jan)).toEqual({ ok: true });
    await constater(FEVRIER, dec);
    await constater(FEVRIER, jan);
    expect(await prisma.challengePrime.count({ where: { apporteurId: a1 } })).toBe(1);
    expect(await du()).toBe(22_200);
  });

  it("constat relancé sur janvier, décembre validé : aucune fausse prime", async () => {
    await decembreEtJanvier();
    await ventes("2026-12-10", 4);
    await ventes("2027-01-12", 2);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    await constater(FEVRIER, jan);
    expect(await prime(jan)).toBeNull();
    expect(await du()).toBe(33_300);
  });

  it("à la main pour moins que le dû : refusée, le constat crée la prime entière", async () => {
    await decembreEtJanvier();
    const deux = await vente("2026-12-10", 2);
    await ventes("2026-12-11", 8);
    expect(await aLaMain(dec, [deux.numero])).toMatchObject({ code: "pieces_manquantes" });
    await constater();
    expect((await prime(dec))!.montantHtCents).toBe(77_700);
  });

  it("réglage éteint après coup : la prime d'un entrant reste validée", async () => {
    await decembreEtJanvier();
    await prisma.challengeApporteur.update({ where: { id: jan }, data: { statut: "brouillon" } });
    await ventes("2027-01-12", 2);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "false");
    await constater();
    expect((await prime(dec))!.statut).toBe("validee");
    expect(await du()).toBe(11_100);
  });

  it("clic sur janvier d'abord : le complément de décembre reste payable", async () => {
    await decembreEtJanvier();
    await ventes("2026-12-10", 5);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    await ventes("2027-01-12", 3);
    await constater();
    expect(await valider(jan)).toEqual({ ok: true });
    expect(await valider(dec)).toEqual({ ok: true });
    expect(await du()).toBe(55_500);
  });

  it("un entrant qui a gagné en décembre a sa prime dès la fin publiée", async () => {
    await decembreEtJanvier();
    await ventes("2026-12-05", 10);
    await constater(new Date("2027-01-02T08:00:00Z"));
    expect((await prime(dec))?.montantHtCents).toBe(77_700);
  });

  it("présentation : aucune prime à la main sur des Journées", async () => {
    await decembreEtJanvier();
    await prisma.challengeApporteur.update({ where: { id: dec }, data: { niveau: "cooptation" } });
    await figer(dec);
    const v = await vente("2027-02-10", 2);
    expect((await aLaMain(dec, [v.numero])).ok).toBe(false);
    expect(await prime(dec)).toBeNull();
  });

  it("constats, clics et création à la main ensemble : jamais deux fois", async () => {
    await decembreEtJanvier();
    for (let tour = 0; tour < 5; tour += 1) {
      await prisma.commissionApporteur.updateMany({
        where: { apporteurId: a1 },
        data: { statut: "annulee" },
      });
      a1 = await nouvelApporteur("2026-12-01");
      await ventes("2026-12-10", 5);
      await constater();
      await valider(dec);
      const l = await ventes("2027-01-12", 3);
      await constater();
      const clic = async (c: string) => ((await prime(c)) ? valider(c) : null);
      await Promise.all([
        constater(),
        clic(jan),
        clic(dec),
        aLaMain(
          jan,
          l.map((v) => v.numero),
        ),
        constater(),
        clic(jan),
      ]);
      await constater();
      await clic(jan);
      await clic(dec);
      await jamaisDeuxFois(1);
      expect(await du()).toBe(55_500);
    }
  });

  it("décembre seul : mêmes primes, réglage éteint ou allumé", async () => {
    await nouveauChallenge(DECEMBRE.slice(0, 1), {
      debutLe: d("2026-12-01"),
      finLe: d("2026-12-31"),
      paiementJusquAu: d("2027-02-14"),
      niveau: null,
      version: null,
    });
    const cas: Array<readonly [string, number, number]> = [];
    for (const [n, rendues] of [
      [1, 0],
      [2, 0],
      [7, 0],
      [3, 2],
      [12, 1],
    ] as const) {
      const id = await nouvelApporteur("2026-10-01");
      const l = await ventes("2026-12-10", n, id);
      for (const v of l.slice(0, rendues)) await rembourser(v.commissionId);
      cas.push([id, n, rendues]);
    }
    const lire = async () => {
      const lues = [];
      for (const [id] of cas) {
        const p = await prisma.challengePrime.findFirst({ where: { apporteurId: id } });
        lues.push(p && [p.statut, p.nbJournees, p.atteintLe.toISOString()]);
      }
      return lues;
    };
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "false");
    await constater();
    const eteint = await lire();
    expect(eteint.map((p) => p?.[1] ?? null)).toEqual([null, 2, 7, null, 11]);
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    await constater();
    expect(await lire()).toEqual(eteint);
  });

  it("deux primes validées qui échangent une vente : le complément se paie", async () => {
    await decembreEtJanvier(
      [
        [2, 2_222],
        [6, 6_000],
      ],
      [
        [2, 1_111],
        [6, 5_200],
      ],
    );
    const rangee = (jour: string, rang: string, journees = 1) => vente(jour, journees, a1, rang);
    await rangee("2026-12-10", "5", 4);
    await rangee("2027-01-12", "5");
    await rangee("2027-01-12", "6");
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    await rangee("2027-01-12", "7");
    await rangee("2027-01-12", "8");
    await constater();
    // Payée entre le passage et le clic : janvier la prend, décembre la voudra au passage suivant.
    await rangee("2027-01-12", "1");
    expect(await valider(jan)).toEqual({ ok: true });
    expect(await du()).toBe(7_422);
    await vente("2026-12-11");
    await rangee("2027-01-12", "9");
    await rangee("2027-01-12", "a");
    // Décembre relancé seul : il ne prend pas la vente que janvier tient encore.
    await constater(FEVRIER, dec);
    await jamaisDeuxFois(4);
    const tenues = async () =>
      (await prisma.challengePrime.findMany({ where: { apporteurId: a1 } })).flatMap((p) =>
        (p.preuves as Array<{ factureId: string }>).map((x) => x.factureId),
      );
    expect(new Set(await tenues()).size).toBe((await tenues()).length);
    await constater();
    expect(await valider(jan)).toEqual({ ok: true });
    expect(await du()).toBe(11_200);
    await constater();
    expect(await du()).toBe(11_200);
    expect(new Set(await tenues()).size).toBe((await tenues()).length);
  });

  it("une prime déjà virée ne prend pas de vente de plus : janvier est créé", async () => {
    await decembreEtJanvier();
    const l = await ventes("2026-12-10", 6);
    await constater();
    expect(await valider(dec)).toEqual({ ok: true });
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: a1, activite: "prime_challenge" },
      data: { statut: "versee" },
    });
    await rembourser(l[0]!.commissionId);
    await ventes("2027-01-10", 2);
    await constater();
    expect((await prime(dec))!.montantHtCents).toBe(33_300);
    expect((await prime(jan))?.montantHtCents).toBe(22_200);
  });

  it("à la main et rétablie : l'avoir lu par une personne ne la remet pas à reprendre", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "70000");
    await decembreEtJanvier();
    await prisma.challengeApporteur.update({
      where: { id: dec },
      data: {
        reglement:
          "Prix : une Journée compte seulement si son prix net facturé, remises déduites, est d’au moins 700 € HT.",
      },
    });
    await figer(dec);
    await prisma.challengeApporteur.update({ where: { id: jan }, data: { statut: "brouillon" } });
    const v = await vente("2027-02-10", 2);
    const { devisId } = await prisma.factureFormation.findUniqueOrThrow({
      where: { id: v.factureId },
    });
    const commande = [
      { ...lignes(2)[0]!, prixUnitaireHtCents: 70_000 },
      { offreCode: "formation", designation: "F", quantite: 1, prixUnitaireHtCents: 265_000 },
    ];
    await prisma.devis.update({ where: { id: devisId! }, data: { lignes: commande } });
    await prisma.factureFormation.update({
      where: { id: v.factureId },
      data: { lignes: commande, montantHtCents: 405_000 },
    });
    expect(await aLaMain(dec, [v.numero])).toEqual({ ok: true });
    await facturer(-1, "2027-02-11", {
      devisId: null,
      avoirDeId: v.factureId,
      montantHtCents: -265_000,
      montantTvaCents: -53_000,
      montantTtcCents: -318_000,
    });
    const id = (await prime(dec))!.id;
    expect((await actions.refuserPrime(id, "avoir à lire")).ok).toBe(true);
    expect(await actions.retablirPrime(id, "avoir de la formation lu", null, true)).toEqual({
      ok: true,
    });
    expect(await valider(dec)).toEqual({ ok: true });
    await constater();
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "");
    expect((await prime(dec))!.statut).toBe("validee");
  });
});
