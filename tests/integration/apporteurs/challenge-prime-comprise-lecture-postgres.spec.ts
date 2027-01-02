/**
 * La prime du mois comprise, à la LECTURE : la même somme et la même explication au constat, à la
 * simulation, dans l'espace, dans « Pourquoi ce montant ? », sur la facture, au relevé, au budget, dans
 * l'e-mail et sur la page des primes. Contre un vrai Postgres. Montants, dates et personnes INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/challenge-prime-comprise-lecture-postgres.spec.ts
 */
import { randomInt, randomUUID } from "node:crypto";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  admin: "7a1c2e90-4a4a-4b7e-9c31-0f6a1b2c3d4e",
  envois: [] as Array<{ jobId: string; payload: Record<string, unknown> }>,
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: h.admin, role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({ alerteInterne: async () => true }));
vi.mock("@/features/apporteurs-reseau/envois", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/envois")>()),
  envoyer: async (e: (typeof h.envois)[number]) => {
    h.envois.push(e);
    return "envoye";
  },
}));
vi.mock("@/features/apporteurs-reseau/commissions", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/commissions")>()),
  demanderVigilance: vi.fn(),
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
vi.mock("@/features/dossier-client/acces", async (original) => ({
  ...(await original<typeof import("@/features/dossier-client/acces")>()),
  gardeLectureEchanges: async () => ({ autorise: true, role: "super_admin" }),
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

const AN = 3000 + randomInt(5000);
const J = (mois: string, jour: string, an = AN) => `${an}-${mois}-${jour}`;
const D = (j: string, heure = "10:00") => new Date(`${j}T${heure}:00.000Z`);

const DEMARRAGE = [
  [1, 110],
  [2, 220],
  [3, 330],
  [4, 440],
  [8, 900],
  [12, 1_700],
] as const;
const MARS = [
  [3, 130],
  [5, 470],
  [12, 1_700],
] as const;
type Niveaux = ReadonlyArray<readonly [number, number]>;
const paliersDe = (l: Niveaux) =>
  l.map(([seuil, euros], i) => ({ marche: i + 1, seuil, montantHtCents: euros * 100 }));

const PAIEMENT =
  "La prime est versée au plus tard le 10 du mois qui suit le paiement en entier de la dernière Journée.";
const phrases = (mois: string, an = AN) =>
  `Les montants des niveaux à 8 et à 12 journées comprennent la prime du challenge de ${mois} ${an}. Tant qu'une de vos journées facturées en ${mois} ${an} attend son paiement, et jusqu'au 15 mai ${an} au plus tard, ces niveaux ne sont pas versés.`;
const REGLEMENT = `Règlement inventé. ${phrases("mars")} ${PAIEMENT}`;

/** Le texte lisible d'un rendu : sans balises, espaces ordinaires. */
const texte = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const plat = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");

describe.skipIf(!jetable)("prime comprise : la même somme partout où elle se lit", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let constat: typeof import("@/features/apporteurs-reseau/challenge-constat");
  let etapes: typeof import("@/features/apporteurs-reseau/challenge-premiers-pas");
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  let avancement: typeof import("@/features/apporteurs-reseau/challenge-avancement");
  let simulation: typeof import("@/features/apporteurs-reseau/challenge-simulation");
  let pourquoi: typeof import("@/features/apporteurs-reseau/challenge-pourquoi");
  let primes: typeof import("@/features/apporteurs-reseau/prime-challenge");
  let budget: typeof import("@/features/apporteurs-reseau/challenge-budget");
  const challenges: string[] = [];
  let mensuel = "";
  let demarrage = "";

  async function creerChallenge(o: {
    niveau: "mensuel" | "demarrage";
    debut: string;
    fin: string;
    paiement: string;
    niveaux: Niveaux;
    reglement?: string;
  }): Promise<string> {
    const id = randomUUID();
    challenges.push(id);
    const regle = {
      titre: "Challenge d'essai",
      debutLe: o.debut,
      finLe: o.fin,
      paiementJusquAu: o.paiement,
      produit: "journee-ia" as const,
      critere: "facturees_dans_la_periode" as const,
      seuil: o.niveaux[0]![0],
      primeHtCents: o.niveaux[0]![1] * 100,
      reglement: o.reglement ?? "Règlement d'essai.",
    };
    await prisma.challengeApporteur.create({
      data: {
        ...regle,
        id,
        debutLe: D(o.debut, "00:00"),
        finLe: D(o.fin, "00:00"),
        paiementJusquAu: D(o.paiement, "00:00"),
        reglementSha256: empreinteChallenge(regle, paliersDe(o.niveaux)),
        niveau: o.niveau,
        version: 1,
        ...(o.niveau === "demarrage"
          ? { dureeIndividuelleJours: 122, departAuPlusTotLe: D(o.debut, "00:00") }
          : {}),
        statut: "publie",
        publieAt: D(o.debut, "08:00"),
      },
    });
    await ecrirePaliers(id, 1, o.niveaux);
    return id;
  }
  const ecrirePaliers = (challengeId: string, version: number, niveaux: Niveaux) =>
    prisma.challengePalier.createMany({
      data: paliersDe(niveaux).map((p) => ({
        challengeId,
        versionReglement: version,
        rang: p.marche,
        seuilJournees: p.seuil,
        montantHtCents: p.montantHtCents,
        libelle: `Palier ${p.marche}`,
      })),
    });
  const demarrageDe = (an: number, reglement: string, niveaux: Niveaux = DEMARRAGE) =>
    creerChallenge({
      niveau: "demarrage",
      debut: J("03", "01", an),
      fin: J("06", "30", an),
      paiement: J("07", "31", an),
      niveaux,
      reglement,
    });

  async function personne() {
    const id = randomUUID();
    const clientId = randomUUID();
    const siren = String(randomInt(100_000_000, 999_999_999));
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
    await prisma.client.create({
      data: {
        id: clientId,
        numero: `ESSAI-C-${clientId.slice(0, 18)}`,
        raisonSociale: "Client d'essai",
        siren,
      },
    });
    await prisma.presentationEntreprise.create({
      data: {
        apporteurId: id,
        siren,
        denomination: "Client d'essai",
        personneNom: "x",
        personneEmail: "x",
        recueAt: new Date("2019-02-01T10:00:00Z"),
        statut: "confirmee",
        confirmeeAt: new Date("2019-02-02T10:00:00Z"),
        protegeeJusquAt: D(J("12", "31", AN + 6)),
      },
    });
    return { id, clientId };
  }
  type Personne = Awaited<ReturnType<typeof personne>>;

  const commissionner = (p: Personne, factureId: string, ht: number) =>
    prisma.commissionApporteur.create({
      data: {
        apporteurId: p.id,
        factureId,
        activite: "formation",
        factureHtCents: ht,
        montantCents: 1_000,
        statut: "due",
      },
    });

  async function commande(
    p: Personne,
    journees: number,
    factureeLe: string,
    payeeLe: string | null,
  ) {
    const lignes = [
      {
        offreCode: "journee-ia",
        designation: "Journée IA",
        quantite: journees,
        prixUnitaireHtCents: 100_000,
      },
    ];
    const ht = 100_000 * journees;
    const suffixe = randomUUID().slice(0, 18);
    const devis = await prisma.devis.create({
      data: {
        numero: `ESSAI-D-${suffixe}`,
        clientId: p.clientId,
        lignes,
        montantTotalHtCents: ht,
        mentionTva: "TVA 20 %",
        dateValidite: D(J("12", "31", AN + 6)),
        journeeIa: true,
      },
    });
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-F-${suffixe}`,
        clientId: p.clientId,
        devisId: devis.id,
        lignes,
        montantHtCents: ht,
        statut: payeeLe ? "payee" : "emise",
        emiseAt: D(factureeLe),
        paidAt: payeeLe ? D(payeeLe) : null,
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: ht / 5,
        montantTtcCents: ht + ht / 5,
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    if (payeeLe) await commissionner(p, facture.id, ht);
    return { facture, ht };
  }

  /** `mars` ventes payées en mars, `apres` en avril. */
  async function ventes(mars: number, apres: number, an = AN) {
    const p = await personne();
    if (mars) await commande(p, mars, J("03", "10", an), J("03", "20", an));
    if (apres) await commande(p, apres, J("04", "10", an), J("04", "18", an));
    return p;
  }

  const ilEst = (jour: string) => vi.setSystemTime(D(jour, "09:00"));
  async function passage(jour: string, challengeId = demarrage) {
    ilEst(jour);
    await constat.constaterChallenges(D(jour, "09:00"), { challengeId });
    await etapes.etapeConstatFranchissement(D(jour, "09:00"));
  }
  const laPrime = async (p: Personne, challengeId = demarrage) => {
    const x = await prisma.challengePrime.findFirst({
      where: { challengeId, apporteurId: p.id },
    });
    if (!x) throw new Error("prime absente");
    return x;
  };
  const ligneDe = async (p: Personne, challengeId = demarrage) => {
    const r = await avancement.avancementChallenge(p.id, challengeId, new Date());
    if (r.etat !== "ok") throw new Error(`avancement ${r.etat}`);
    return r.ligne;
  };
  const marchesDe = async (p: Personne, challengeId = demarrage) =>
    (await ligneDe(p, challengeId)).marches;

  /** Les trois écrans de l'espace, en texte. */
  async function ecrans(p: Personne) {
    const { lireVosChallenges } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/_v10/challenge/lecture");
    const { CarteChallengeV10 } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/_v10/challenge/CarteChallengeV10");
    const { ChallengeCourt } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/_v10/accueil/ChallengeCourt");
    const { VueChallengeV10 } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/_v10/VueChallengeV10");
    const contexte = { mode: "apporteur" as const, id: "x", jeton: "y", base: "/e" };
    const vus = await lireVosChallenges(p.id, new Date());
    const c = vus?.find((x) => x.vue.id === demarrage);
    if (!c) throw new Error("challenge non montré");
    return {
      carte: texte(renderToStaticMarkup(createElement(CarteChallengeV10, { c, contexte }))),
      accueil: texte(
        renderToStaticMarkup(createElement(ChallengeCourt, { vue: c.vue, contexte, c })),
      ),
      page: texte(
        renderToStaticMarkup(
          createElement(VueChallengeV10, {
            contexte,
            base: "/e",
            affiche: null,
            challenges: [c],
            aAccepter: [],
          }),
        ),
      ),
    };
  }

  async function pageDesPrimes() {
    const { default: Page } =
      await import("@/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/[id]/primes/page");
    return renderToStaticMarkup(
      await Page({
        params: Promise.resolve({ adminPrefix: "a", id: demarrage }),
        searchParams: Promise.resolve({}),
      }),
    );
  }
  /** La ligne d'UNE prime sur la page des primes (une prime ne se supprime pas : on isole la sienne). */
  const ligneDePage = async (primeId: string) =>
    (await pageDesPrimes())
      .split(/<tr\b/)
      .filter((r) => r.includes(`value="${primeId}"`))
      .join(" ");

  /** Facture (titre), relevé et explication d'une commission de prime. */
  async function pieces(p: Personne, commissionId: string) {
    const c = await prisma.commissionApporteur.findUniqueOrThrow({ where: { id: commissionId } });
    const ligne = { id: c.id, activite: c.activite, palier: c.palier };
    const facture = plat((await primes.titresDesPrimes([ligne])).get(c.id) ?? "");
    const explication = (await primes.explicationsDesPrimes([ligne])).get(c.id)!;
    await prisma.commissionApporteur.update({
      where: { id: c.id },
      data: {
        autofactureNumero: `ESSAI-AF-${c.id.slice(0, 8)}`,
        autofactureEmiseAt: D(J("04", "21")),
      },
    });
    const { lireEntreeReleve } =
      await import("@/features/apporteurs-reseau/releve-mensuel/lecture");
    const { calculerReleve } = await import("@/features/apporteurs-reseau/releve-mensuel/calcul");
    const releve = plat(
      JSON.stringify(
        calculerReleve(await lireEntreeReleve(p.id, `${AN}-04`, D(J("05", "02")))).contenu,
      ),
    );
    return { facture, releve, explication };
  }

  beforeAll(async () => {
    for (const n of ["CONSOLE", "PRIMES", "PALIERS", "ESPACE"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    vi.stubEnv("APPORTEURS_EMAIL_PRIME_VALIDEE_ENABLED", "true");
    vi.useFakeTimers({ toFake: ["Date"] });
    ({ prisma } = await import("@/lib/prisma"));
    constat = await import("@/features/apporteurs-reseau/challenge-constat");
    etapes = await import("@/features/apporteurs-reseau/challenge-premiers-pas");
    actions = await import("@/features/apporteurs-reseau/actions-primes-console");
    avancement = await import("@/features/apporteurs-reseau/challenge-avancement");
    simulation = await import("@/features/apporteurs-reseau/challenge-simulation");
    pourquoi = await import("@/features/apporteurs-reseau/challenge-pourquoi");
    primes = await import("@/features/apporteurs-reseau/prime-challenge");
    budget = await import("@/features/apporteurs-reseau/challenge-budget");
    await prisma.adminUser.upsert({
      where: { id: h.admin },
      create: {
        id: h.admin,
        email: "essai-lecture@exemple.invalid",
        passwordHash: "x",
        name: "Essai",
        role: "super_admin",
      },
      update: {},
    });
    mensuel = await creerChallenge({
      niveau: "mensuel",
      debut: J("03", "01"),
      fin: J("03", "31"),
      paiement: J("05", "15"),
      niveaux: MARS,
      reglement: `Règlement inventé. ${PAIEMENT}`,
    });
    demarrage = await demarrageDe(AN, REGLEMENT);
  });
  beforeEach(() => {
    h.envois.length = 0;
    ilEst(J("04", "20"));
  });
  afterAll(async () => {
    await prisma.challengeApporteur.updateMany({
      where: { id: { in: challenges } },
      data: { statut: "brouillon" },
    });
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await prisma.$disconnect();
  });

  it("aucune vente en mars, 4 faites : 8e + 460, 12e + 800, aucune mention", async () => {
    const p = await ventes(0, 4);
    await passage(J("04", "20"));
    const ligne = await ligneDe(p);
    expect(ligne.primeComprise).toBeUndefined();
    const e = await ecrans(p);
    for (const t of [e.carte, e.accueil, e.page]) {
      expect(t).toContain("8e Journée IA : + 460 €");
      expect(t).toContain("12e Journée IA : + 800 €");
      expect(t).not.toMatch(/comprise|rien ne s'ajoute|Nous vérifions/);
    }
  });

  it.each([
    {
      mars: 3,
      apres: 1,
      j: 13_000,
      huit: "8ᵉ Journée IA : 900 € de primes en tout, prime de mars comprise. Pour vous : + 330 €.",
      douze:
        "12ᵉ Journée IA : 1 700 € de primes en tout, prime de mars comprise. Pour vous : + 800 €.",
      ajouts: [33_000, 80_000],
    },
    {
      mars: 5,
      apres: 0,
      j: 47_000,
      huit: "8ᵉ Journée IA : 900 € de primes en tout, prime de mars comprise. Vous avez déjà 910 € : rien ne s'ajoute.",
      douze:
        "12ᵉ Journée IA : 1 700 € de primes en tout, prime de mars comprise. Pour vous : + 790 €.",
      ajouts: [0, 79_000],
    },
    {
      mars: 12,
      apres: 0,
      j: 170_000,
      huit: "8ᵉ Journée IA : 900 € de primes en tout, prime de mars comprise. Vous avez déjà 2 140 € : rien ne s'ajoute.",
      douze:
        "12ᵉ Journée IA : 1 700 € de primes en tout, prime de mars comprise. Vous avez déjà 2 140 € : rien ne s'ajoute.",
      ajouts: [0, 0],
    },
  ])("$mars ventes en mars : les niveaux de l'espace", async (cas) => {
    const p = await ventes(cas.mars, cas.apres);
    await passage(J("04", "20"));
    const ligne = await ligneDe(p);
    expect(ligne.primeComprise).toMatchObject({
      mois: `mars ${AN}`,
      primeHtCents: cas.j,
      rangsVises: [5, 6],
      attente: false,
    });
    expect(ligne.marches.map((m) => m.seuil)).toEqual([1, 2, 3, 4, 8, 12]);
    expect([ligne.marches[4]!.ajouteHtCents, ligne.marches[5]!.ajouteHtCents]).toEqual(cas.ajouts);
    const e = await ecrans(p);
    for (const t of [e.carte, e.accueil, e.page]) {
      expect(t).toContain(cas.huit);
      expect(t).toContain(cas.douze);
      expect(t).not.toContain("Nous vérifions");
    }
  });

  it.each([
    { mars: 5, apres: 7, j: 47_000, du: 123_000, ajoute: 79_000, jt: "470,00" },
    { mars: 3, apres: 9, j: 13_000, du: 157_000, ajoute: 80_000, jt: "130,00" },
  ])(
    "$mars en mars, $apres après : constat, simulation, espace, pourquoi, facture, relevé, budget, e-mail",
    async ({ mars, apres, j, du, ajoute, jt }) => {
      const p = await ventes(mars, apres);
      const avant = await simulation.simulerChallenge(demarrage, new Date());
      if (!avant.ok) throw new Error(avant.code);
      // Avant toute écriture : la simulation annonce ce que le constat écrira.
      expect(avant.lignes.find((l) => l.apporteurId === p.id)).toMatchObject({
        montantHtCents: du,
        aValiderHtCents: du,
        palierRang: 6,
      });
      await passage(J("04", "20"));
      const prime = await laPrime(p);
      expect(prime).toMatchObject({ montantHtCents: du, palierRang: 6 });
      const apresConstat = await simulation.simulerChallenge(demarrage, new Date());
      if (!apresConstat.ok) throw new Error(apresConstat.code);
      expect(apresConstat.lignes.find((l) => l.apporteurId === p.id)?.aValiderHtCents).toBe(du);

      const ligne = await ligneDe(p);
      expect(ligne.totalEnregistreHtCents).toBe(du);
      expect(ligne.marches[5]).toMatchObject({ etat: "en_cours", ajouteHtCents: ajoute });
      expect(ligne.marches[4]!.etat).toBe(mars === 5 ? "neutre" : "en_cours");
      // Page des primes : à valider, la prime du mois est dite.
      expect(texte(await ligneDePage(prime.id))).toContain(`Prime de mars comprise : ${j / 100} €`);

      expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
      const { commissionId } = await laPrime(p);
      expect(h.envois.at(-1)?.payload["primeComprise"]).toEqual({
        mois: `mars ${AN}`,
        total: "1 700 €",
      });

      const x = await pourquoi.expliquerPrime(prime.id);
      if (!x.ok) throw new Error(x.code);
      expect(x.explication.primeComprise).toEqual({ mois: `mars ${AN}`, primeHtCents: j });
      const espace = await pourquoi.expliquerPrimePourApporteur(prime.id, p.id);
      if (!espace.ok) throw new Error(espace.code);
      expect(espace.explication.primeComprise).toEqual({ mois: `mars ${AN}`, primeHtCents: j });
      expect(espace.explication.montantHtCents).toBe(du);

      const { facture, releve, explication } = await pieces(p, commissionId!);
      const phrase = `niveau de 12 Journées : 1 700,00 € HT en tout, prime de mars ${AN} comprise (${jt} €)`;
      expect(facture).toContain(phrase);
      expect(releve).toContain(phrase);
      expect(explication).toMatchObject({ compriseCents: j, compriseMois: `mars ${AN}` });

      const engagees = await budget.lirePrimesEngagees({ id: prime.id });
      expect(engagees[0]?.montantCents).toBe(du);
    },
  );

  it("complément (5 en mars, 7 après) : 1 700 − 470 − 440 = 790, partout", async () => {
    const p = await ventes(5, 0);
    await passage(J("04", "20"));
    const prime = await laPrime(p);
    expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
    await commande(p, 7, J("04", "10"), J("04", "18"));
    const sim = await simulation.simulerChallenge(demarrage, new Date());
    if (!sim.ok) throw new Error(sim.code);
    expect(sim.lignes.find((l) => l.apporteurId === p.id)?.aValiderHtCents).toBe(79_000);
    await passage(J("04", "20"));
    const v = await prisma.challengePrimeVersement.findFirstOrThrow({
      where: { primeId: prime.id, statut: "a_valider" },
    });
    expect(v.montantHtCents).toBe(79_000);
    expect((await budget.lirePrimesEngagees({ id: prime.id }))[0]?.montantCents).toBe(123_000);
    h.envois.length = 0;
    expect(await actions.validerPrime(prime.id, true, "", v.id)).toEqual({ ok: true });
    expect(h.envois.at(-1)?.payload["primeComprise"]).toEqual({
      mois: `mars ${AN}`,
      total: "1 700 €",
    });
    const fait = await prisma.challengePrimeVersement.findUniqueOrThrow({ where: { id: v.id } });
    const { facture, releve } = await pieces(p, fait.commissionId!);
    const phrase = `niveau de 12 Journées : 1 700,00 € HT en tout, prime de mars ${AN} comprise (470,00 €), moins 440,00 € HT déjà comptés`;
    expect(facture).toContain(phrase);
    expect(releve).toContain(phrase);

    // J qui ne correspond à rien (somme changée à la main) : la période seule.
    await prisma.commissionApporteur.update({
      where: { id: fait.commissionId! },
      data: { montantCents: 78_900 },
    });
    const c = await prisma.commissionApporteur.findUniqueOrThrow({
      where: { id: fait.commissionId! },
    });
    const apres = (
      await primes.titresDesPrimes([{ id: c.id, activite: c.activite, palier: c.palier }])
    ).get(c.id)!;
    expect(apres).toMatch(/du \d{2}\/\d{2}\/\d{4} au \d{2}\/\d{2}\/\d{4}$/);
  });

  it("budget, complément éteint : l'engagé plus le complément en attente, pas le niveau publié", async () => {
    const p = await ventes(5, 0);
    // Démarrage : 1 Journée d'abord, puis 2, puis 12 (la vente de mars compte déjà : tout part d'elle).
    await passage(J("04", "20"));
    const prime = await laPrime(p);
    expect(prime.palierRang).toBe(4);
    expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
    await commande(p, 7, J("04", "10"), J("04", "18"));
    await passage(J("04", "20"));
    // Un complément engagé puis annulé à la main, celui en attente reste.
    const eteinte = await prisma.commissionApporteur.create({
      data: {
        apporteurId: p.id,
        factureId: randomUUID(),
        activite: "prime_challenge",
        palier: `challenge:${demarrage}`,
        factureHtCents: 0,
        montantCents: 5_000,
        statut: "annulee",
      },
    });
    await prisma.challengePrimeVersement.create({
      data: {
        primeId: prime.id,
        palierRang: 3,
        montantHtCents: 5_000,
        statut: "reprise",
        commissionId: eteinte.id,
      },
    });
    // 440 engagés + 790 en attente, jamais les 1 700 publiés.
    expect((await budget.lirePrimesEngagees({ id: prime.id }))[0]?.montantCents).toBe(123_000);
  });

  it.each([4, 5, 8])("niveau retiré jamais allumé (%i ventes)", async (n) => {
    // La prime de mars vaut 1 700 pour cette personne (corrigée à la main) : 8 et 12 n'ajoutent rien.
    const p = await ventes(0, n);
    await prisma.challengePrime.create({
      data: {
        challengeId: mensuel,
        apporteurId: p.id,
        statut: "a_valider",
        atteintLe: D(J("03", "10"), "00:00"),
        nbJournees: 12,
        preuves: [],
        palierRang: 3,
        montantHtCents: 170_000,
        montantCorrigeHtCents: 170_000,
        correctionCode: "autre",
        correctionMotif: "essai",
        corrigeePar: h.admin,
        corrigeeAt: D(J("04", "01")),
      },
    });
    await passage(J("04", "20"));
    const marches = await marchesDe(p);
    expect(marches[4]).toMatchObject({ etat: "neutre", ajouteHtCents: 0 });
    expect(marches[5]).toMatchObject({ etat: "neutre", ajouteHtCents: 0 });
    expect((await laPrime(p)).palierRang).toBe(4);
    expect(marches[3]!.etat).toBe("en_cours");
  });

  it("attente, puis fin d'attente", async () => {
    const p = await personne();
    await commande(p, 4, J("03", "10"), J("03", "20"));
    await commande(p, 1, J("03", "25"), null);
    await commande(p, 8, J("04", "05"), J("04", "12"));
    await passage(J("04", "20"));
    const ligne = await ligneDe(p);
    expect(ligne.primeComprise).toMatchObject({ attente: true, primeHtCents: 13_000 });
    expect(ligne.marches[4]!.etat).toBe("neutre");
    expect(ligne.marches[5]!.etat).toBe("neutre");
    const attente =
      "Nous vérifions ces niveaux quand vos ventes de mars sont toutes payées, au plus tard après le 15 mai.";
    const e = await ecrans(p);
    for (const t of [e.carte, e.accueil, e.page]) expect(t).toContain(attente);
    const sim = await simulation.simulerChallenge(demarrage, new Date());
    if (!sim.ok) throw new Error(sim.code);
    expect(sim.lignes.find((l) => l.apporteurId === p.id)?.montantHtCents).toBe(
      (await laPrime(p)).montantHtCents,
    );

    // Une prime restée au niveau visé pendant l'attente : dit, et aucun bouton pour ce niveau.
    const prime = await laPrime(p);
    await prisma.challengePrime.update({
      where: { id: prime.id },
      data: { palierRang: 6, montantHtCents: 157_000 },
    });
    const page = await ligneDePage(prime.id);
    expect(texte(page)).toContain("une vente de mars attend son paiement");
    expect(page).not.toMatch(/>Valider</);
    expect(page).toContain("Refuser");

    ilEst(J("05", "16"));
    expect(texte(await ligneDePage(prime.id))).toContain(
      "1 facture(s) de mars sans paiement enregistré : vérifiez la banque avant de valider.",
    );
    const fin = await ligneDe(p);
    expect(fin.primeComprise).toMatchObject({ attente: false });
    for (const t of Object.values(await ecrans(p))) expect(t).not.toContain("Nous vérifions");
  });

  it("état illisible : niveaux visés neutres, aucun montant pour eux, aucune explication", async () => {
    const an = AN + 2;
    const id = await demarrageDe(an, `Règlement inventé. ${phrases("février", an)} ${PAIEMENT}`, [
      ...DEMARRAGE,
    ]);
    // La première version ne portait que les quatre premiers niveaux.
    await prisma.challengePalier.updateMany({
      where: { challengeId: id },
      data: { versionReglement: 2 },
    });
    await ecrirePaliers(id, 1, DEMARRAGE.slice(0, 4));
    const regle = await prisma.challengeApporteur.findUniqueOrThrow({ where: { id } });
    await prisma.challengeApporteur.update({
      where: { id },
      data: {
        version: 2,
        reglementSha256: empreinteChallenge(
          {
            titre: regle.titre,
            debutLe: J("03", "01", an),
            finLe: J("06", "30", an),
            paiementJusquAu: J("07", "31", an),
            produit: "journee-ia",
            critere: "facturees_dans_la_periode",
            seuil: 1,
            primeHtCents: 11_000,
            reglement: regle.reglement,
          },
          paliersDe(DEMARRAGE),
        ),
      },
    });
    const p = await ventes(0, 12, an);
    ilEst(J("04", "20", an));
    const ligne = await ligneDe(p, id);
    expect(ligne.primeComprise).toBeUndefined();
    for (const m of ligne.marches.slice(4))
      expect(m).toMatchObject({ etat: "neutre", sansMontant: true, ajouteHtCents: 0 });
    const { CarteChallengeV10 } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/_v10/challenge/CarteChallengeV10");
    const { lireVosChallenges } =
      await import("@/app/apporteur/dossier/[id]/[jeton]/_v10/challenge/lecture");
    const c = (await lireVosChallenges(p.id, new Date()))!.find((x) => x.vue.id === id)!;
    const carte = texte(
      renderToStaticMarkup(
        createElement(CarteChallengeV10, {
          c,
          contexte: { mode: "apporteur", id: "x", jeton: "y", base: "/e" },
        }),
      ),
    );
    expect(carte).toContain("12e Journée IA");
    expect(carte).not.toMatch(/800 €|460 €|1 700 €/);
  });

  it("illisible, niveaux visés dès la première version : jamais de montant, comme le constat", async () => {
    const an = AN + 5;
    const id = await demarrageDe(an, `Règlement inventé. ${phrases("février", an)} ${PAIEMENT}`);
    const p = await ventes(0, 12, an);
    ilEst(J("04", "20", an));
    const sim = await simulation.simulerChallenge(id, new Date());
    if (!sim.ok) throw new Error(sim.code);
    const simulee = sim.lignes.find((l) => l.apporteurId === p.id);
    await passage(J("04", "20", an), id);
    const prime = await laPrime(p, id);
    expect(prime).toMatchObject({ palierRang: 4, montantHtCents: 44_000 });
    expect(simulee).toMatchObject({ palierRang: 4, aValiderHtCents: 44_000 });
    const ligne = await ligneDe(p, id);
    for (const m of ligne.marches.slice(4))
      expect(m).toMatchObject({ etat: "neutre", sansMontant: true, ajouteHtCents: 0 });
    expect(ligne.totalEnregistreHtCents).toBe(44_000);
  });

  it("ajout de deux niveaux : une prime déjà validée garde son détail", async () => {
    const an = AN + 3;
    const quatre = DEMARRAGE.slice(0, 4);
    const id = await demarrageDe(an, `Règlement inventé. ${PAIEMENT}`, quatre);
    const p = await ventes(0, 4, an);
    await passage(J("04", "20", an), id);
    const prime = await laPrime(p, id);
    expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
    await ecrirePaliers(id, 2, DEMARRAGE);
    await prisma.challengeApporteur.update({ where: { id }, data: { version: 2 } });
    const apres = await pourquoi.expliquerPrime(prime.id);
    if (!apres.ok) throw new Error(apres.code);
    expect(apres.explication.decompteInterdit).toBe(false);
    expect(apres.explication.comparaison).not.toBeNull();
    // Jamais l'empreinte d'une autre version que celle qui fonde la prime.
    expect(apres.explication.regle.publieLe).toBeNull();
    const espace = await pourquoi.expliquerPrimePourApporteur(prime.id, p.id);
    if (!espace.ok) throw new Error(espace.code);
    expect(espace.explication.comptees?.length).toBeGreaterThan(0);

    // Un niveau CHANGÉ : le détail disparaît, comme avant.
    await prisma.challengePalier.updateMany({
      where: { challengeId: id, versionReglement: 2, rang: 4 },
      data: { montantHtCents: 45_000 },
    });
    const change = await pourquoi.expliquerPrime(prime.id);
    if (!change.ok) throw new Error(change.code);
    expect(change.explication.decompteInterdit).toBe(true);
    expect(change.explication.comparaison).toBeNull();
  });

  it("challenge sans la phrase : rendus et pièces identiques, mot pour mot", async () => {
    const an = AN + 4;
    const id = await demarrageDe(an, `Règlement inventé. ${PAIEMENT}`);
    const ancien = demarrage;
    demarrage = id;
    try {
      const p = await ventes(5, 7, an);
      await passage(J("04", "20", an), id);
      const prime = await laPrime(p, id);
      h.envois.length = 0;
      expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
      expect(h.envois.at(-1)?.payload).not.toHaveProperty("primeComprise");
      const ligne = await ligneDe(p, id);
      expect(ligne).not.toHaveProperty("primeComprise");
      const { commissionId } = await laPrime(p, id);
      const c = await prisma.commissionApporteur.findUniqueOrThrow({
        where: { id: commissionId! },
      });
      const facture = (
        await primes.titresDesPrimes([{ id: c.id, activite: c.activite, palier: c.palier }])
      ).get(c.id)!;
      const page = texte(await pageDesPrimes());
      expect(page).not.toMatch(/comprise/);
      const x = await pourquoi.expliquerPrime(prime.id);
      if (!x.ok) throw new Error(x.code);
      expect(x.explication).not.toHaveProperty("primeComprise");
      const rendu = JSON.stringify(
        { ecrans: await ecrans(p), facture: plat(facture), marches: ligne.marches },
        null,
        1,
      )
        .replaceAll(String(an), "AN")
        .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "ID")
        .replace(/ESSAI-F-[0-9a-f-]+/g, "FACTURE");
      expect(rendu).toMatchSnapshot();
    } finally {
      demarrage = ancien;
    }
  });
});
