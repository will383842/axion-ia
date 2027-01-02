/**
 * « Mon mois » sur Postgres réel : un mois complet joué (rendez-vous de mai 2027 sur avril), et les MÊMES
 * sommes que les trois pages d'origine. Montants, dates et personnes INVENTÉS. Base jetable NEUVE.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/mon-mois-postgres.spec.ts
 */
import { randomInt, randomUUID } from "node:crypto";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  admin: "7a1c2e90-4a4a-4b7e-9c31-0f6a1b2c3d4f",
  courriels: [] as unknown[][],
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: h.admin, role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`redirection ${u}`);
  },
  notFound: () => {
    throw new Error("introuvable");
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({ alerteInterne: async () => true }));
vi.mock("@/features/apporteurs-reseau/envois", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/envois")>()),
  envoyer: async () => "envoye",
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
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Essai" }),
}));
vi.mock("@/server/qualiopi/documents/render", () => ({
  renderPdfToBuffer: async () => ({ buffer: Buffer.from("pdf") }),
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
vi.mock("@/server/queue/queues", async (original) => ({
  ...(await original<typeof import("@/server/queue/queues")>()),
  enqueueEmail: async (...a: unknown[]) => {
    h.courriels.push(a);
    return { enqueued: true };
  },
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

import { empreinteChallenge } from "@/features/apporteurs-reseau/challenge-regles";

const AN = 2027;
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

const NIVEAUX_AVRIL = [
  [2, 40],
  [4, 50],
  [6, 60],
] as const;
/** Le rendez-vous : début mai, sur les relevés et les virements d'avril. */
const RENDEZ_VOUS = D(J("05", "03"), "08:00");

const texte = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

describe.skipIf(!jetable)("« Mon mois » : un mois complet, les sommes des pages d'origine", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let constat: typeof import("@/features/apporteurs-reseau/challenge-constat");
  let facturation: typeof import("@/features/apporteurs-reseau/facturation");
  let lecture: typeof import("@/features/apporteurs-reseau/mon-mois-lecture");
  const challenges: string[] = [];
  let avril = "";
  let demarrage = "";
  const prets: Awaited<ReturnType<typeof personne>>[] = [];
  let enAttente: Awaited<ReturnType<typeof personne>>;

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
  async function personne(nom: string) {
    const { encryptPii } = await import("@/lib/pii-crypto");
    const id = randomUUID();
    const clientId = randomUUID();
    const siren = String(randomInt(100_000_000, 999_999_999));
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: encryptPii("Alex"),
        nom: encryptPii(nom),
        email: encryptPii(`${id}@exemple.invalid`),
        emailHash: id,
        statut: "signe",
        siren: "732829320",
        regimeTva: "franchise_293b",
        adresse: encryptPii("1 rue de l'Essai, 75000 Paris"),
        signeParApporteurAt: new Date("2026-01-02T10:00:00Z"),
        signeParSocieteAt: new Date("2026-01-02T10:00:00Z"),
        signatureApporteur: { version: "2.13", signature: "essai" },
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
        recueAt: new Date("2026-02-01T10:00:00Z"),
        statut: "confirmee",
        confirmeeAt: new Date("2026-02-02T10:00:00Z"),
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

  const supprimerPrimes = (challengeId: string, sauf: string[]) =>
    prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      const where = { challengeId, apporteurId: { notIn: sauf } };
      const ids = (await tx.challengePrime.findMany({ where, select: { id: true } })).map(
        (p) => p.id,
      );
      await tx.challengePrimeVersement.deleteMany({ where: { primeId: { in: ids } } });
      await tx.challengePrime.deleteMany({ where });
    });

  const constater = async (challengeId: string) => {
    await constat.constaterChallenges(RENDEZ_VOUS, { challengeId });
    const etapes = await import("@/features/apporteurs-reseau/challenge-premiers-pas");
    await etapes.etapeConstatFranchissement(RENDEZ_VOUS);
  };

  const page = async () => {
    const { default: Page } =
      await import("@/app/[locale]/(admin)/[adminPrefix]/apporteurs/mon-mois/page");
    return renderToStaticMarkup(await Page({ params: Promise.resolve({ adminPrefix: "x" }) }));
  };
  const parametres = (extra: Record<string, unknown> = {}) => ({
    params: Promise.resolve({ adminPrefix: "x", ...extra }),
    searchParams: Promise.resolve({} as Record<string, string | undefined>),
  });

  beforeAll(async () => {
    for (const n of ["CONSOLE", "PRIMES", "PALIERS"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CONSOLE_DESSIN_ENABLED", "true");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(RENDEZ_VOUS);
    ({ prisma } = await import("@/lib/prisma"));
    constat = await import("@/features/apporteurs-reseau/challenge-constat");
    facturation = await import("@/features/apporteurs-reseau/facturation");
    lecture = await import("@/features/apporteurs-reseau/mon-mois-lecture");
    await prisma.adminUser.upsert({
      where: { id: h.admin },
      update: {},
      create: {
        id: h.admin,
        email: "mois@exemple.invalid",
        name: "Essai",
        passwordHash: "x",
        role: "super_admin",
      },
    });

    // Trois primes prêtes (40, 50, 60 €) sur le challenge d'avril.
    avril = await creerChallenge({
      niveau: "mensuel",
      debut: J("04", "01"),
      fin: J("04", "30"),
      paiement: J("05", "31"),
      niveaux: NIVEAUX_AVRIL,
    });
    for (const [i, journees] of [2, 4, 6].entries()) {
      const p = await personne(`Essai ${i + 1}`);
      await commande(p, journees, J("04", "05"), J("04", "20"));
      prets.push(p);
    }
    await constater(avril);

    // Une quatrième, au démarrage : un niveau qui comprend la prime de mars, dont une vente attend.
    await creerChallenge({
      niveau: "mensuel",
      debut: J("03", "01"),
      fin: J("03", "31"),
      paiement: J("05", "15"),
      niveaux: MARS,
      reglement: `Règlement inventé. ${PAIEMENT}`,
    });
    demarrage = await creerChallenge({
      niveau: "demarrage",
      debut: J("03", "01"),
      fin: J("06", "30"),
      paiement: J("07", "31"),
      niveaux: DEMARRAGE,
      reglement: REGLEMENT,
    });
    enAttente = await personne("Essai Attente");
    await commande(enAttente, 8, J("04", "10"), J("04", "18"));
    await constater(demarrage);
    await supprimerPrimes(demarrage, [enAttente.id]);
    await commande(enAttente, 1, J("03", "12"), null);

    // Les autofactures des commissions d'avril : ce qui est à virer en mai.
    for (const p of prets) {
      const r = await facturation.facturerApporteur(p.id, D(J("04", "25")));
      if (!r.ok) throw new Error(r.message);
    }
  }, 120_000);

  afterAll(async () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await prisma?.$disconnect();
  });

  it("primes : trois cases et 150 €, la quatrième à part avec sa raison et sa date", async () => {
    const html = await page();
    const vu = texte(html);
    expect(html.match(/type="checkbox"[^>]*name="prime"/g)).toHaveLength(3);
    expect(vu).toContain("3 prime(s) prête(s) : 150 € HT");
    expect(vu).toContain("Elles attendent (1)");
    expect(vu).toMatch(/Alex Essai Attente · 900 € HT · seuil atteint le \d{2}\/\d{2}\/2027/);
    expect(vu).toContain(
      "En attente : une vente de mars attend son paiement, ce niveau se valide plus tard. Le paiement compte jusqu'au 15/05/2027.",
    );
  });

  it("égalité avec « Primes à valider » et les pages des primes de chaque challenge", async () => {
    const { default: Toutes } =
      await import("@/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/primes/page");
    const origine = texte(renderToStaticMarkup(await Toutes(parametres())));
    // 150 € prêts + 900 € qui attendent.
    expect(origine).toContain("À valider, HT 1 050 €");

    const { lirePrimesATraiter } =
      await import("@/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/primes/donnees");
    const lues = await lecture.lirePrimesDuMois(await lirePrimesATraiter(), {
      peutDecider: true,
      maintenant: RENDEZ_VOUS,
    });
    expect(lecture.totalDesPrimes(lues.pretes)).toBe(15_000);
    expect(lecture.totalDesPrimes([...lues.pretes, ...lues.attente])).toBe(105_000);

    // Les mêmes cases, à la même valeur, que sur la page des primes de chaque challenge.
    const { default: DuChallenge } =
      await import("@/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/[id]/primes/page");
    const cases = (html: string) =>
      [...html.matchAll(/name="prime"[^>]*value="([^"]+)"/g)].map((m) => m[1]!).sort();
    const surPlace = [
      ...cases(renderToStaticMarkup(await DuChallenge(parametres({ id: avril }) as never))),
      ...cases(renderToStaticMarkup(await DuChallenge(parametres({ id: demarrage }) as never))),
    ].sort();
    expect(cases(await page())).toEqual(surPlace);
  });

  it("relevés pas préparés : « Préparation en cours », aucun bouton d'envoi", async () => {
    const html = await page();
    expect(html).toContain("Préparation en cours");
    expect(html).not.toContain("Envoyer les relevés à tout le monde");
  });

  it("relevés préparés : les mêmes comptes et les mêmes sommes que leurs deux pages, rien ne part", async () => {
    const { preparerTranche } =
      await import("@/features/apporteurs-reseau/releve-mensuel/preparation");
    await preparerTranche("2027-04", RENDEZ_VOUS);
    const { default: Periode } =
      await import("@/app/[locale]/(admin)/[adminPrefix]/apporteurs/releves/[periode]/page");
    const origine = texte(
      renderToStaticMarkup(await Periode(parametres({ periode: "2027-04" }) as never)),
    );
    const mienne = texte(await page());
    const comptes = /Déjà envoyés : \d+ ; à envoyer : \d+/;
    const surPlace = comptes.exec(
      texte(
        renderToStaticMarkup(
          createElement(
            (await import("@/components/admin/apporteurs/releves/BoutonEnvoyerATous"))
              .BoutonEnvoyerATous,
            await envoiDeLaPeriode(),
          ),
        ),
      ),
    )![0];
    expect(mienne).toContain(surPlace);
    expect(mienne).toContain("Envoyer les relevés à tout le monde");
    const nombre = Number(/à envoyer : (\d+)/.exec(mienne)![1]);
    expect(nombre).toBeGreaterThanOrEqual(3);
    expect(origine.match(/Écarter/g)!.length).toBe(nombre);

    const { lireVueStatistiques } =
      await import("@/features/apporteurs-reseau/releve-mensuel/statistiques");
    const { montantEnLettres } = await import("@/features/apporteurs-reseau/challenge-regles");
    const { cartes } = await lireVueStatistiques(RENDEZ_VOUS);
    expect(mienne).toContain(`Facturé : ${montantEnLettres(cartes.facturesHtCents)} HT`);
    expect(cartes.periode).toBe("2027-04");
    expect(h.courriels.filter((c) => String(c[0]).includes("releve"))).toEqual([]);
  });

  async function envoiDeLaPeriode() {
    const r = await lecture.lireRelevesDuMois(RENDEZ_VOUS, true);
    return {
      periode: r.periode,
      libelleMois: "avril 2027",
      aEnvoyer: r.aEnvoyer,
      dejaEnvoyes: r.dejaEnvoyes,
      echecs: r.echecs,
      bloque: r.bloque,
      toutEnvoyeLe: null,
    };
  }

  it("virements : les mêmes personnes et sommes que « Versement du mois »", async () => {
    const { default: Versement } =
      await import("@/app/[locale]/(admin)/[adminPrefix]/apporteurs/versement/page");
    const origine = renderToStaticMarkup(await Versement(parametres()));
    const mienne = await page();
    const montants = (html: string) =>
      [...html.matchAll(/name="attenduCents" value="(\d+)"/g)].map((m) => Number(m[1])).sort();
    const { lireVersementDuMois } = await import("@/features/apporteurs-reseau/versement-du-mois");
    const lu = await lireVersementDuMois(RENDEZ_VOUS);
    expect(montants(mienne)).toEqual(lu.personnes.map((p) => p.totalGroupeCents).sort());
    expect(montants(mienne)).toHaveLength(3);
    const personnes = (html: string) =>
      [...html.matchAll(/data-personne="([^"]+)"/g)].map((m) => m[1]).sort();
    expect(personnes(mienne)).toEqual(personnes(origine));
    // Les formulaires de la page d'origine sont dans un panneau : ses montants se lisent en toutes lettres.
    const { euros } = await import("@/features/apporteurs-reseau/regles");
    for (const m of montants(mienne)) expect(texte(origine)).toContain(texte(euros(m)));
    expect(texte(mienne)).toContain(texte(euros(lu.totalCents)));
    expect(texte(origine)).toContain(texte(euros(lu.totalCents)));
  });

  it("une prime refusée pendant le lot : les autres validées, celle-ci reste", async () => {
    const { validerPrimesEnLotAction } =
      await import("@/features/apporteurs-reseau/actions-primes-lot");
    const valeurs = [...(await page()).matchAll(/name="prime"[^>]*value="([^"]+)"/g)].map(
      (m) => m[1]!,
    );
    // La vente de la deuxième personne est annulée après l'affichage.
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: prets[1]!.id, activite: "formation" },
      data: { statut: "annulee" },
    });
    const fd = new FormData();
    fd.set("challengeId", avril);
    for (const v of valeurs) fd.append("prime", v);
    const renvoi = await validerPrimesEnLotAction(fd).catch((e: Error) => e.message);
    expect(renvoi).toContain("lot=2");
    expect(decodeURIComponent(String(renvoi))).toContain(":sous_seuil");
    const vu = texte(await page());
    expect(vu).toContain("1 prime(s) prête(s) : 50 € HT");
  });

  it("double clic sur « viré » : une seule écriture", async () => {
    const { marquerVerseAction } = await import("@/features/apporteurs-reseau/actions-commissions");
    const { lireVersementDuMois } = await import("@/features/apporteurs-reseau/versement-du-mois");
    const p = (await lireVersementDuMois(RENDEZ_VOUS)).personnes.find(
      (x) => x.apporteurId === prets[0]!.id,
    )!;
    const clic = () => {
      const fd = new FormData();
      fd.set("apporteurId", p.apporteurId);
      fd.set("confirmer", "oui");
      fd.set("numeros", p.groupees.map((x) => x.numero).join(","));
      fd.set("avoirs", p.groupees.flatMap((x) => x.avoirs).join(","));
      fd.set("attenduCents", String(p.totalGroupeCents));
      fd.set("montantVire", (p.totalGroupeCents / 100).toFixed(2).replace(".", ","));
      return marquerVerseAction({ etat: "initial" }, fd);
    };
    const resultats = await Promise.all([clic(), clic()]);
    expect(resultats.map((r) => r.etat).sort()).toEqual(["erreur", "ok"]);
    const versees = await prisma.commissionApporteur.findMany({
      where: { apporteurId: p.apporteurId, statut: "versee" },
    });
    expect(versees.reduce((t, c) => t + c.montantCents!, 0)).toBe(p.totalGroupeCents);
    const apres = await lireVersementDuMois(RENDEZ_VOUS);
    expect(apres.personnes.map((x) => x.apporteurId)).not.toContain(p.apporteurId);
    expect(apres.dejaVire.find((x) => x.apporteurId === p.apporteurId)?.totalCents).toBe(
      p.totalGroupeCents,
    );
  });
});
