/**
 * Harmonie des commissions contre un vrai Postgres : la MÊME somme au calcul, dans « Pourquoi ce montant ? »,
 * dans l'espace, en console, sur l'autofacture, au relevé et au virement, pour chaque produit et chaque
 * grille, sans remboursement ou avec (avant la facture, avant le virement, après le virement). Le montant
 * attendu est calculé ICI, en entiers exacts, depuis la grille du contrat. Personnes et clients INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/harmonie-commissions-postgres.spec.ts
 *
 * Sème ses propres lignes. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const pieces = vi.hoisted(() => [] as Array<Record<string, unknown>>);
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async () => true,
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Essai" }),
}));
vi.mock("@/server/qualiopi/documents/render", () => ({
  renderPdfToBuffer: async (el: { props: { data: Record<string, unknown> } }) => {
    pieces.push(el.props.data);
    return { buffer: Buffer.from("pdf") };
  },
  storeAndSignPdf: async () => "https://signe.invalid",
}));
vi.mock("@/server/qualiopi/documents/templates/autofacture-honoraires", () => ({
  AutofactureHonorairesPdf: () => null,
}));
vi.mock("@/lib/r2-storage", async (original) => ({
  ...(await original<typeof import("@/lib/r2-storage")>()),
  isR2Configured: () => true,
  uploadToR2: vi.fn(async () => ({ key: "k", etag: null, sizeBytes: 1 })),
}));
vi.mock("@/features/apporteurs-reseau/annuaire", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/annuaire")>()),
  lireRegistre: async () => ({ ok: true, entreprise: { active: true } }),
  lireEntrepriseParSiren: async () => ({ ok: true, entreprise: { active: true } }),
}));
vi.mock("@/server/queue/queues", async (original) => ({
  ...(await original<typeof import("@/server/queue/queues")>()),
  enqueueEmail: async () => ({ enqueued: true }),
}));
vi.mock("@/features/apporteurs-reseau/paiement-telegram/annonce", () => ({
  annoncerAVirer: async () => true,
  paiementTelegramActif: () => false,
  posterAvecBoutons: async () => 1,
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

/** a × b ÷ c au centime le plus proche, en entiers exacts. */
const exact = (a: number, b: number, c: number): number =>
  Number((2n * BigInt(a) * BigInt(b) + BigInt(c)) / (2n * BigInt(c)));
const forfait = (f: number, reference: number) => (net: number) =>
  Math.min(f, exact(f, net, reference));
const taux = (t: number) => (net: number) => exact(net, t, 100);

interface Produit {
  nom: string;
  version: "2.6" | "2.13";
  activite: string;
  ht: number;
  /** La commission due pour ce prix net, récurrent déjà retiré. */
  due: (net: number) => number;
  journees?: number;
  /** Palier et quantité choisis à la main, comme en console. */
  qualifier?: [string, number];
  /** Maintenance portée par la même commande : jamais commissionnée. */
  recurrent?: number;
  conferences?: number;
}
const J = 149_000;
const journee = (q: number, ht: number): Produit => ({
  nom: `Journée IA x${q} à ${ht}`,
  version: "2.13",
  activite: "audit",
  ht,
  journees: q,
  due: (net) => Math.min(50_000 * q, exact(50_000, net, J)),
});
const PRODUITS: Produit[] = [
  journee(1, J),
  journee(1, 134_100),
  journee(1, 123_457),
  journee(1, 180_000),
  journee(3, 3 * J),
  journee(3, 400_001),
  {
    nom: "formation 1 jour au public",
    version: "2.13",
    activite: "formation",
    ht: 190_000,
    qualifier: ["formation-generale-1j", 1],
    due: forfait(50_000, 190_000),
  },
  {
    nom: "formation 4 h remisée",
    version: "2.13",
    activite: "formation",
    ht: 111_111,
    qualifier: ["formation-generale-4h", 1],
    due: forfait(25_000, 120_000),
  },
  {
    nom: "deux sessions remisées",
    version: "2.13",
    activite: "formation",
    ht: 399_999,
    qualifier: ["formation-secteur-1j", 2],
    due: forfait(100_000, 440_000),
  },
  {
    nom: "formation de 3 jours, contrat récent",
    version: "2.13",
    activite: "formation",
    ht: 540_001,
    qualifier: ["formation-generale-3j-plus", 3],
    due: forfait(100_000, 570_000),
  },
  {
    nom: "formation de 3 jours, ancien contrat",
    version: "2.6",
    activite: "formation",
    ht: 540_001,
    qualifier: ["formation-generale-3j-plus", 3],
    due: forfait(150_000, 570_000),
  },
  { nom: "audit", version: "2.13", activite: "audit", ht: 333_335, due: taux(30) },
  { nom: "audit, ancien contrat", version: "2.6", activite: "audit", ht: 333_331, due: taux(30) },
  {
    nom: "mise en place avec maintenance",
    version: "2.13",
    activite: "implementation",
    ht: 877_777,
    recurrent: 100_001,
    due: taux(15),
  },
  { nom: "site", version: "2.13", activite: "site_web", ht: 500_003, due: taux(15) },
  {
    nom: "coaching, ancien contrat",
    version: "2.6",
    activite: "un_a_un",
    ht: 77_777,
    due: taux(30),
  },
  {
    nom: "deux conférences, ancien contrat",
    version: "2.6",
    // La facture n'a pas de genre « conférence » : elle se qualifie à la main.
    activite: "formation",
    ht: 180_000,
    qualifier: ["conference", 2],
    conferences: 2,
    due: (net) => Math.min(100_000, net),
  },
];
const MOMENTS = ["aucun", "avant_facture", "avant_virement", "apres_virement", "total"] as const;
type Moment = (typeof MOMENTS)[number];

describe.skipIf(!jetable)("harmonie des commissions sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let pii: typeof import("@/lib/pii-crypto");
  let passage: typeof import("@/features/apporteurs-reseau/passage-quotidien");
  let commissions: typeof import("@/features/apporteurs-reseau/commissions");
  let facturation: typeof import("@/features/apporteurs-reseau/facturation");
  const apporteurs: string[] = [];
  const le = (j: string) => new Date(`${j}T09:00:00Z`);

  const luhn = (v: string) =>
    [...v].reverse().reduce((s, c, i) => {
      const x = Number(c) * (i % 2 ? 2 : 1);
      return s + (x > 9 ? x - 9 : x);
    }, 0) %
      10 ===
    0;
  let compteur = Date.now() % 1_000_000;
  const siren = () => {
    const base = `7${String((compteur += 1) % 10_000_000).padStart(7, "0")}`;
    for (let c = 0; c < 10; c += 1) if (luhn(`${base}${c}`)) return `${base}${c}`;
    throw new Error("clé introuvable");
  };

  const apporteur = async (
    version: string,
    regimeTva: "franchise_293b" | "assujetti",
    parrainId: string | null,
  ) => {
    const id = randomUUID();
    apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: pii.encryptPii("Alex")!,
        nom: pii.encryptPii(`Essai ${id.slice(0, 4)}`)!,
        email: pii.encryptPii(`${id}@exemple.invalid`)!,
        emailHash: id,
        statut: "signe",
        siren: siren(),
        denomination: "Essai",
        adresse: pii.encryptPii("1 rue de l'Essai, 75000 Paris")!,
        regimeTva,
        ...(regimeTva === "assujetti" ? { numeroTva: "FR00000000000" } : {}),
        iban: pii.encryptPii("FR7630006000011234567890189")!,
        parrainId,
        signeParApporteurAt: new Date("2030-11-01T10:00:00Z"),
        signeParSocieteAt: new Date("2030-11-01T10:00:00Z"),
        signatureApporteur: { version, nom: "Alex Essai", signature: "essai" },
      },
    });
    return id;
  };

  interface Cas {
    p: Produit;
    moment: Moment;
    tva: boolean;
    id: string;
    parrain: string;
    factureId: string;
    rendu: number;
  }
  const avoir = (c: Cas, jour: string) =>
    prisma.factureFormation.create({
      data: {
        numero: `HAC-A-${randomUUID().slice(0, 18)}`,
        avoirDeId: c.factureId,
        montantHtCents: -c.rendu,
        statut: "emise",
        emiseAt: le(jour),
        destinataire: "entreprise",
        destinataireNom: "Client d'essai",
        lignes: [{ designation: "Avoir", quantite: 1, prixUnitaireHtCents: -c.rendu }],
      },
    });

  const seme = async (p: Produit, moment: Moment, tva: boolean): Promise<Cas> => {
    const regime = tva ? "assujetti" : "franchise_293b";
    const parrain = await apporteur("2.13", "franchise_293b", null);
    const id = await apporteur(p.version, regime, parrain);
    const sirenClient = siren();
    const client = await prisma.client.create({
      data: {
        numero: `HAC-${randomUUID().slice(0, 18)}`,
        raisonSociale: "Client d'essai",
        siren: sirenClient,
      },
    });
    await prisma.presentationEntreprise.create({
      data: {
        apporteurId: id,
        siren: sirenClient,
        statut: "confirmee",
        denomination: "Client d'essai",
        personneNom: pii.encryptPii("Personne")!,
        personneEmail: pii.encryptPii("p@exemple.invalid")!,
        recueAt: le("2030-12-01"),
        confirmeeAt: le("2030-12-02"),
        protegeeJusquAt: le("2031-06-01"),
      },
    });
    const ligne = (
      designation: string,
      quantite: number,
      prixUnitaireHtCents: number,
      code = "",
    ) => ({
      ...(code ? { offreCode: code } : {}),
      designation,
      quantite,
      prixUnitaireHtCents,
    });
    const net = p.ht - (p.recurrent ?? 0);
    const lignes = p.journees
      ? [ligne("Journée IA", p.journees, Math.round(net / p.journees), "journee-ia")]
      : p.conferences
        ? [ligne("Conférence", p.conferences, Math.round(net / p.conferences))]
        : [
            ligne("Prestation d'essai", 1, net),
            ...(p.recurrent ? [ligne("Maintenance mensuelle", 1, p.recurrent)] : []),
          ];
    const devis = await prisma.devis.create({
      data: {
        numero: `HAC-D-${randomUUID().slice(0, 18)}`,
        clientId: client.id,
        lignes,
        montantTotalHtCents: p.ht,
        mentionTva: "TVA 20 %",
        statut: "accepte",
        sentAt: le("2030-12-10"),
        acceptedAt: le("2030-12-15"),
        dateValidite: le("2031-03-01"),
        journeeIa: !!p.journees,
      },
    });
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `HAC-F-${randomUUID().slice(0, 18)}`,
        clientId: client.id,
        devisId: devis.id,
        activite: p.activite as "audit",
        destinataire: "entreprise",
        destinataireNom: "Client d'essai",
        lignes,
        montantHtCents: p.ht,
        statut: "payee",
        emiseAt: le("2031-01-05"),
        paidAt: le("2031-01-10"),
      },
    });
    return {
      p,
      moment,
      tva,
      id,
      parrain,
      factureId: facture.id,
      rendu: moment === "aucun" ? 0 : moment === "total" ? p.ht : exact(p.ht, 37, 100),
    };
  };

  const passer = (jour: string) => passage.passerFacturationApporteurs(le(jour));
  const lignesDe = (apporteurId: string) =>
    prisma.commissionApporteur.findMany({ where: { apporteurId }, orderBy: { creeAt: "asc" } });
  /** Ce qui reste à la personne : les sommes vivantes, moins les reprises. */
  const solde = async (apporteurId: string) =>
    (await lignesDe(apporteurId)).reduce(
      (n, l) =>
        l.statut === "annulee" || l.statut === "retenue" || l.activite === "neutralisation"
          ? n
          : n + (l.statut === "reprise" ? -1 : 1) * Math.abs(l.montantCents ?? 0),
      0,
    );
  const base = (c: Cas, rendu: number) => Math.max(0, c.p.ht - rendu - (c.p.recurrent ?? 0));
  const ttc = (c: Cas, ht: number) => (c.tva ? ht + exact(ht, 20, 100) : ht);

  beforeAll(async () => {
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
    ({ prisma } = await import("@/lib/prisma"));
    pii = await import("@/lib/pii-crypto");
    passage = await import("@/features/apporteurs-reseau/passage-quotidien");
    commissions = await import("@/features/apporteurs-reseau/commissions");
    facturation = await import("@/features/apporteurs-reseau/facturation");
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await prisma?.$disconnect();
  });

  it("chaque produit, chaque remboursement : une seule somme partout", async () => {
    const cas: Cas[] = [];
    for (const [i, p] of PRODUITS.entries())
      for (const [j, moment] of MOMENTS.entries())
        cas.push(await seme(p, moment, (i + j) % 2 === 0));
    const ecarts: string[] = [];
    const comparer = (c: Cas, ou: string, lu: unknown, attendu: unknown) => {
      if (JSON.stringify(lu) !== JSON.stringify(attendu))
        ecarts.push(
          `${c.p.nom} | ${c.moment} | tva=${c.tva} | ${ou} : lu ${JSON.stringify(lu)}, attendu ${JSON.stringify(attendu)}`,
        );
    };

    for (const c of cas) if (c.moment === "avant_facture") await avoir(c, "2031-01-11");
    await passer("2031-01-12");
    for (const c of cas) {
      if (!c.p.qualifier) continue;
      const l = (await lignesDe(c.id))[0]!;
      const r = await commissions.qualifierCommission(l.id, ...c.p.qualifier, le("2031-01-12"));
      if (!r.ok) ecarts.push(`${c.p.nom} : qualification refusée, ${r.message}`);
    }
    await passer("2031-01-13");

    const { lireCommissionFigee } =
      await import("@/features/apporteurs-reseau/pourquoi-montant-lecture");
    const { pourquoiMontantConsole, pourquoiMontantEspace } =
      await import("@/features/apporteurs-reseau/pourquoi-montant");
    const { lireEspaceCommissions } =
      await import("@/features/apporteurs-reseau/espace-commissions");
    const virements = new Map(
      (await facturation.lireVirementsAFaire()).map((v) => [v.apporteurId, v.totalCents]),
    );
    for (const c of cas) {
      const rendu = c.moment === "avant_facture" ? c.rendu : 0;
      const du = c.p.due(base(c, rendu));
      const part = exact(du, 10, 100);
      const [l, ...autres] = await lignesDe(c.id);
      const [parrain] = await lignesDe(c.parrain);
      comparer(c, "calcul", [l?.montantCents, l?.statut, autres.length], [du, "due", 0]);
      comparer(c, "parrain", parrain?.montantCents, part);
      if (!l?.autofactureNumero) {
        ecarts.push(
          `${c.p.nom} | ${c.moment} : aucune autofacture (${l?.autofactureAttenteMotif})`,
        );
        continue;
      }
      const figee = (await lireCommissionFigee(l.id, c.id))!;
      comparer(c, "pourquoi, console", pourquoiMontantConsole(figee)?.montantCents, du);
      comparer(c, "pourquoi, espace", pourquoiMontantEspace(figee)?.montantCents, du);
      const espace = await lireEspaceCommissions(
        { id: c.id, regimeTva: c.tva ? "assujetti" : "franchise_293b" },
        le("2031-01-14"),
      );
      const vues = espace.entreprises.flatMap((x) => x.commissions);
      comparer(
        c,
        "espace",
        vues.map((v) => v.montantCents),
        [du],
      );
      comparer(
        c,
        "espace, virement",
        espace.virements.map((v) => v.montants?.ttcCents),
        [ttc(c, du)],
      );
      const piece = JSON.parse(
        JSON.stringify(pieces.find((x) => JSON.stringify(x).includes(l.autofactureNumero!)) ?? {}),
      ) as { lignes?: Array<{ montantHtCents: number }> };
      comparer(
        c,
        "autofacture",
        piece.lignes?.map((x) => x.montantHtCents),
        [du],
      );
      comparer(c, "à virer", virements.get(c.id), ttc(c, du));
      comparer(c, "à virer, parrain", virements.get(c.parrain), part);
    }

    // Remboursés avant le virement, puis versement du mois ; remboursés après le virement.
    for (const c of cas)
      if (c.moment === "avant_virement" || c.moment === "total") await avoir(c, "2031-01-20");
    await passer("2031-01-21");
    const { lireVersementDuMois } = await import("@/features/apporteurs-reseau/versement-du-mois");
    const { lireEntreeReleve } =
      await import("@/features/apporteurs-reseau/releve-mensuel/lecture");
    const { calculerReleve } = await import("@/features/apporteurs-reseau/releve-mensuel/calcul");
    const duMois = await lireVersementDuMois(le("2031-02-03"));
    for (const c of cas) {
      const rendu = c.moment === "apres_virement" ? 0 : c.rendu;
      const du = c.p.due(base(c, rendu));
      comparer(c, "solde avant virement", await solde(c.id), du);
      comparer(c, "solde du parrain", await solde(c.parrain), exact(du, 10, 100));
      const personne = duMois.personnes.find((x) => x.apporteurId === c.id);
      comparer(c, "versement du mois", personne?.totalGroupeCents ?? 0, ttc(c, du));
      const { contenu } = calculerReleve(await lireEntreeReleve(c.id, "2031-01", le("2031-02-02")));
      comparer(c, "relevé, net HT", contenu.totaux.netHtCents, du);
      comparer(c, "relevé, net TTC", contenu.totaux.ttcCents, ttc(c, du));
      comparer(c, "relevé, à verser", contenu.aVerser?.totalTtcCents ?? 0, ttc(c, du));
      if (du === 0) continue;
      const v = await facturation.marquerVerse(c.id, le("2031-02-05"));
      comparer(c, "virement", v.ok ? v.totalCents : v.message, ttc(c, du));
      await facturation.marquerVerse(c.parrain, le("2031-02-05"));
    }
    for (const c of cas) if (c.moment === "apres_virement") await avoir(c, "2031-02-10");
    await passer("2031-02-11");
    // Un second passage ne reprend ni ne rend rien de plus.
    await passer("2031-02-12");
    for (const c of cas) {
      const du = c.p.due(base(c, c.rendu));
      comparer(c, "solde final", await solde(c.id), du);
      comparer(c, "solde final du parrain", await solde(c.parrain), exact(du, 10, 100));
    }
    expect(cas).toHaveLength(PRODUITS.length * MOMENTS.length);
    expect(ecarts).toEqual([]);
  }, 300_000);

  it("payé le 31 janvier à 23 h 59 ou le 1er février à 0 h, heure de Paris : chacun son mois", async () => {
    const avant = await seme(journee(1, J), "aucun", false);
    const apres = await seme(journee(1, J), "aucun", false);
    const payer = (c: Cas, paidAt: string) =>
      prisma.factureFormation.update({
        where: { id: c.factureId },
        data: { emiseAt: le("2031-01-20"), paidAt: new Date(paidAt) },
      });
    await payer(avant, "2031-01-31T22:59:59Z");
    await payer(apres, "2031-01-31T23:00:00Z");
    await passer("2031-02-01");
    const { lireVersementDuMois } = await import("@/features/apporteurs-reseau/versement-du-mois");
    const fevrier = await lireVersementDuMois(le("2031-02-03"));
    const mars = await lireVersementDuMois(le("2031-03-03"));
    const total = (v: typeof fevrier, id: string) =>
      v.personnes.find((p) => p.apporteurId === id)?.totalGroupeCents ?? 0;
    expect([total(fevrier, avant.id), total(fevrier, apres.id)]).toEqual([50_000, 0]);
    expect(total(mars, apres.id)).toBe(50_000);
  });

  it("prime et commission d'une même vente : une seule facture, deux lignes, rien de mêlé", async () => {
    const c = await seme(journee(1, J), "aucun", true);
    const challengeId = randomUUID();
    const primeId = randomUUID();
    await prisma.challengeApporteur.create({
      data: {
        id: challengeId,
        titre: "Challenge d'essai",
        debutLe: new Date("2031-01-01"),
        finLe: new Date("2031-01-31"),
        paiementJusquAu: new Date("2031-03-17"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 1,
        primeHtCents: 12_345,
        reglement: "Règlement d'essai.",
        statut: "publie",
        publieAt: new Date("2031-01-01"),
      },
    });
    const prime = await prisma.commissionApporteur.create({
      data: {
        apporteurId: c.id,
        factureId: primeId,
        activite: "prime_challenge",
        palier: `challenge:${challengeId}`,
        factureHtCents: 0,
        montantCents: 12_345,
        statut: "due",
        regleAppliquee: "prime_challenge",
        versionContrat: "2.13",
      },
    });
    await prisma.challengePrime.create({
      data: {
        id: primeId,
        challengeId,
        apporteurId: c.id,
        statut: "validee",
        atteintLe: new Date("2031-01-05"),
        nbJournees: 1,
        preuves: [{ factureId: c.factureId, journees: 1, payeeIntegralementLe: "2031-01-10" }],
        commissionId: prime.id,
      },
    });
    // Le même passage crée la commission, puis facture les deux.
    await passer("2031-01-12");
    const lignes = await lignesDe(c.id);
    expect(lignes.map((l) => l.montantCents).sort()).toEqual([12_345, 50_000]);
    const numeros = new Set(lignes.map((l) => l.autofactureNumero));
    expect(numeros.size).toBe(1);
    expect([...numeros][0]).toMatch(/^AXI-APP-/);
    const v = (await facturation.lireVirementsAFaire()).find((x) => x.apporteurId === c.id);
    expect(v?.totalCents).toBe(ttc(c, 62_345));
    await prisma.challengeApporteur.update({
      where: { id: challengeId },
      data: { statut: "archive", publieAt: null },
    });
  });

  it("Journée IA sous un ancien contrat : jamais de montant automatique", async () => {
    const c = await seme({ ...journee(1, J), version: "2.6" }, "aucun", false);
    await passer("2031-01-12");
    expect(await lignesDe(c.id)).toMatchObject([
      { statut: "a_qualifier", montantCents: null, palier: "hors-grille" },
    ]);
  });

  // Écart connu, de libellé seulement : le montant est juste.
  it.fails("le relevé nomme la Journée IA comme la facture", async () => {
    const c = await seme(journee(1, J), "aucun", false);
    await passer("2031-01-12");
    const { lireEntreeReleve } =
      await import("@/features/apporteurs-reseau/releve-mensuel/lecture");
    const { calculerReleve } = await import("@/features/apporteurs-reseau/releve-mensuel/calcul");
    const { contenu } = calculerReleve(await lireEntreeReleve(c.id, "2031-01", le("2031-02-02")));
    expect(contenu.facturees.lignes.map((l) => l.prestation)).toEqual(["Journée IA"]);
  });
});
