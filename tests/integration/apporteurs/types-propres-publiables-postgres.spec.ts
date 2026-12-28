/**
 * « Premiers pas », « Carte de l'année » et « Présenter un contact » contre un vrai Postgres : créés par
 * l'écran ET par l'import, publiés, puis comptés comme leur règlement le promet. Montants INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/types-propres-publiables-postgres.spec.ts
 *
 * L'horloge est posée en 2035 : aucune vente d'un autre essai n'y tombe. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECT ${u}`);
  },
}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async () => true,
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

const JOUR_J = new Date("2035-02-01T09:00:00Z");
const PRIX = 77_700;

interface Cas {
  niveau: string;
  finLe: string;
  paiementJusquAu: string;
  marches: [number, number][];
  propres: Record<string, string>;
}
const CAS: Record<"premiersPas" | "carte" | "contact", Cas> = {
  premiersPas: {
    niveau: "demarrage",
    finLe: "2035-11-28",
    paiementJusquAu: "2035-12-28",
    marches: [
      [1, 1_100],
      [2, 3_300],
    ],
    propres: {
      dureeIndividuelleJours: "90",
      departAuPlusTotLe: "2035-02-01",
      entrantsJusquAu: "2035-08-30",
    },
  },
  carte: {
    niveau: "annuel",
    finLe: "2035-12-31",
    paiementJusquAu: "2036-02-14",
    marches: [
      [2, 1_100],
      [4, 3_300],
    ],
    propres: {},
  },
  contact: {
    niveau: "cooptation",
    finLe: "2035-11-30",
    paiementJusquAu: "2036-05-31",
    marches: [[2, 5_500]],
    propres: { fenetreMois: "4", plafondBeneficiaires: "7" },
  },
};
const LES_TROIS = Object.entries(CAS);

describe.skipIf(!jetable)("types de challenge à règle propre, sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let actions: typeof import("@/features/apporteurs-reseau/actions-challenges-console");
  let donnees: typeof import("@/features/apporteurs-reseau/challenge-donnees");
  let imports: typeof import("@/features/apporteurs-reseau/challenge-import");
  let premiersPas: typeof import("@/features/apporteurs-reseau/challenge-premiers-pas");
  let cooptation: typeof import("@/features/apporteurs-reseau/challenge-cooptation");
  const apporteurs: string[] = [];
  let clientId = "";

  const formulaire = (cas: Cas, geste: string, reglement = "", debutLe = "2035-02-01") => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({
      geste,
      titre: `Essai ${cas.niveau}`,
      niveau: cas.niveau,
      debutLe,
      finLe: cas.finLe,
      paiementJusquAu: cas.paiementJusquAu,
      reglement,
      ...cas.propres,
    }))
      fd.set(k, v);
    for (const [seuil, cents] of cas.marches) {
      fd.append("marche_seuil", String(seuil));
      fd.append("marche_montant", String(cents / 100));
      fd.append("marche_type", "argent");
      fd.append("marche_libelle", "");
    }
    return fd;
  };
  const generer = async (cas: Cas, debutLe?: string) => {
    const r = await actions.creerChallengePaliersAction(
      { etat: "initial" },
      formulaire(cas, "generer", "", debutLe),
    );
    if (r.etat !== "saisie") throw new Error("génération");
    return r;
  };
  /** L'adresse où mène un geste qui se termine par une redirection. */
  const versOu = (p: Promise<unknown>): Promise<string> =>
    p.then(
      (r) => `RIEN ${JSON.stringify(r)}`,
      (e: Error) => e.message,
    );
  const parLEcran = async (cas: Cas, debutLe?: string) => {
    const { textes } = await generer(cas, debutLe);
    const ou = await versOu(
      actions.creerChallengePaliersAction(
        { etat: "initial" },
        formulaire(cas, "enregistrer", textes.reglement, debutLe),
      ),
    );
    const id = /vu=([0-9a-f-]{36})/.exec(ou)?.[1];
    if (!id) throw new Error(ou);
    return id;
  };
  const fiche = async (cas: Cas) => {
    const { textes } = await generer(cas);
    const nombres = ["dureeIndividuelleJours", "fenetreMois", "plafondBeneficiaires"];
    return JSON.stringify({
      challenges: [
        {
          id: "X",
          importable_tel_quel: true,
          champs_import: {
            niveau: cas.niveau,
            titre: `Essai ${cas.niveau}`,
            debutLe: "2035-02-01",
            finLe: cas.finLe,
            paiementJusquAu: cas.paiementJusquAu,
            produit: "journee-ia",
            critere: "facturees_dans_la_periode",
            seuil: cas.marches[0]![0],
            primeHtCents: cas.marches[0]![1],
            prixNetMinimumCents: PRIX,
            carenceJours: 30,
            ...Object.fromEntries(
              Object.entries(cas.propres).map(([k, v]) => [k, nombres.includes(k) ? Number(v) : v]),
            ),
          },
          paliers: cas.marches.map(([seuil, cents], i) => ({
            rang: i + 1,
            seuil,
            type: "argent",
            cumul_ht_cents: cents,
            libelle: `${seuil} Journées`,
          })),
          reglement: textes.reglement,
        },
      ],
    });
  };
  const parLImport = async (cas: Cas) => {
    const r = await imports.importerCalendrier(await fiche(cas), "adm-1");
    if (!r.ok || r.lignes[0]?.etat !== "cree") throw new Error(JSON.stringify(r));
    return (await prisma.challengeApporteur.findFirstOrThrow({ where: { statut: "brouillon" } }))
      .id;
  };
  const publier = async (id: string) => {
    const c = await prisma.challengeApporteur.findUniqueOrThrow({ where: { id } });
    const fd = new FormData();
    for (const [k, v] of Object.entries({
      id,
      version: c.majAt.toISOString(),
      case1: "oui",
      case2: "oui",
      case3: "oui",
      // La case d'annonce n'est à l'écran que pour un challenge qui s'annonce.
      ...(c.niveau === "annuel" || process.env["APPORTEUR_CHALLENGES_PALIERS_ENABLED"] !== "true"
        ? { case5: "oui" }
        : {}),
    }))
      fd.set(k, v);
    return versOu(actions.publierChallengeAction(fd));
  };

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
        siren: String(300_000_000 + apporteurs.length),
        signeParSocieteAt: new Date(`${signeLe}T10:00:00Z`),
        signatureApporteur: { version: "2.13" },
      },
    });
    return id;
  };
  const journee = async (apporteurId: string, jour: string, htCents = 100_000) => {
    const lignes = [
      {
        offreCode: "journee-ia",
        designation: "Journée IA",
        quantite: 1,
        prixUnitaireHtCents: htCents,
      },
    ];
    const suffixe = randomUUID().slice(0, 18);
    const devis = await prisma.devis.create({
      data: {
        numero: `ESSAI-D-${suffixe}`,
        clientId,
        lignes,
        montantTotalHtCents: htCents,
        mentionTva: "TVA 20 %",
        dateValidite: new Date("2035-12-01"),
        journeeIa: true,
        acceptedAt: new Date(`${jour}T08:00:00Z`),
      },
    });
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-F-${suffixe}`,
        clientId,
        devisId: devis.id,
        lignes,
        montantHtCents: htCents,
        statut: "payee",
        emiseAt: new Date(`${jour}T10:00:00Z`),
        paidAt: new Date(`${jour}T12:00:00Z`),
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: htCents / 5,
        montantTtcCents: (htCents * 6) / 5,
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: facture.id,
        activite: "formation",
        factureHtCents: htCents,
        montantCents: 1_000,
        statut: "due",
      },
    });
  };

  const menage = async () => {
    const miens = { creePar: "adm-1", debutLe: { gte: new Date("2035-01-01") } };
    const ids = (
      await prisma.challengeApporteur.findMany({ where: miens, select: { id: true } })
    ).map((c) => c.id);
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      await tx.challengePrime.deleteMany({ where: { challengeId: { in: ids } } });
      await tx.challengePalier.deleteMany({ where: { challengeId: { in: ids } } });
      await tx.challengeHistorique.deleteMany({ where: { objetId: { in: ids } } });
      await tx.challengeApporteur.deleteMany({ where: { id: { in: ids } } });
    });
    await prisma.presentationContact.deleteMany({ where: { presenteId: { in: apporteurs } } });
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    if (clientId) {
      await prisma.factureFormation.deleteMany({ where: { clientId } });
      await prisma.devis.deleteMany({ where: { clientId } });
      await prisma.client.deleteMany({ where: { id: clientId } });
    }
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    apporteurs.length = 0;
    clientId = "";
  };

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    actions = await import("@/features/apporteurs-reseau/actions-challenges-console");
    donnees = await import("@/features/apporteurs-reseau/challenge-donnees");
    imports = await import("@/features/apporteurs-reseau/challenge-import");
    premiersPas = await import("@/features/apporteurs-reseau/challenge-premiers-pas");
    cooptation = await import("@/features/apporteurs-reseau/challenge-cooptation");
  });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: JOUR_J });
    for (const n of ["CONSOLE", "PRIMES", "PALIERS", "COOPTATION", "ESPACE", "ANNONCE"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", String(PRIX));
    await menage();
    clientId = randomUUID();
    await prisma.client.create({
      data: { id: clientId, numero: `ESSAI-C-${clientId.slice(0, 18)}`, raisonSociale: "Client" },
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  afterAll(async () => {
    if (!prisma) return;
    await menage();
    await prisma.$disconnect();
  });

  const lire = (id: string) => prisma.challengeApporteur.findUniqueOrThrow({ where: { id } });

  describe.each(LES_TROIS)("%s", (_nom, cas) => {
    it.each([
      ["l'écran", () => parLEcran(cas)],
      ["l'import", () => parLImport(cas)],
    ])("créé par %s, publié par l'écran, avec ses règles en base", async (_porte, creer) => {
      const id = await creer();
      expect(await publier(id)).toContain("retour=publie");
      const c = await lire(id);
      expect(c).toMatchObject({
        statut: "publie",
        niveau: cas.niveau,
        typeLigne: cas.niveau === "cooptation" ? "presentes" : "marches",
        prixNetMinimumCents: PRIX,
        carenceJours: 30,
        dureeIndividuelleJours: Number(cas.propres["dureeIndividuelleJours"] ?? 0) || null,
        fenetreMois: Number(cas.propres["fenetreMois"] ?? 0) || null,
        plafondBeneficiaires: Number(cas.propres["plafondBeneficiaires"] ?? 0) || null,
      });
      expect(c.reglementSha256).toMatch(/^[0-9a-f]{64}$/);
    });
  });

  it("deux publications en même temps : une seule passe", async () => {
    const id = await parLEcran(CAS.contact);
    const version = (await lire(id)).majAt.toISOString();
    const geste = () =>
      donnees
        .publierChallenge(id, "adm-1", version, {
          aujourdhui: "2035-02-01",
          confirmeDejaCommence: false,
        })
        .then(
          (r) => r.ok,
          () => false,
        );
    expect((await Promise.all([geste(), geste()])).filter(Boolean)).toHaveLength(1);
  });

  it("🔴 réglage de la présentation éteint : ni créé, ni importé, ni publié", async () => {
    const id = await parLEcran(CAS.contact);
    const texte = await fiche(CAS.contact);
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "");
    expect(await publier(id)).toContain("erreur=niveau_pas_pret");
    expect((await lire(id)).statut).toBe("brouillon");
    await menage();
    expect((await generer(CAS.contact)).message).toContain("Choisissez un type");
    const r = await imports.importerCalendrier(texte, "adm-1");
    expect(r.ok && r.lignes[0]).toMatchObject({
      etat: "refuse",
      motif: "Ce type de challenge ne se crée pas encore ici.",
    });
    expect(await prisma.challengeApporteur.count({ where: { creePar: "adm-1" } })).toBe(0);
  });

  it("🔴 niveaux éteints : Premiers pas ne se publie pas", async () => {
    const id = await parLEcran(CAS.premiersPas);
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    expect(await publier(id)).toContain("erreur=niveau_pas_pret");
    expect((await lire(id)).statut).toBe("brouillon");
  });

  it("🔴 règle changée en base après l'enregistrement : refusé, rien n'est publié", async () => {
    const id = await parLEcran(CAS.contact);
    await prisma.challengeApporteur.update({ where: { id }, data: { fenetreMois: 6 } });
    expect(await publier(id)).toContain("erreur=regle_propre_differente");
    expect((await lire(id)).statut).toBe("brouillon");
  });

  it("🔴 Présenter un contact avant son premier jour : refusé", async () => {
    const id = await parLEcran(CAS.contact, "2035-02-02");
    expect(await publier(id)).toContain("erreur=presentation_trop_tot");
  });

  it("aucune annonce n'est décidée, même quand l'annonce est demandée", async () => {
    const id = await parLEcran(CAS.contact);
    const version = (await lire(id)).majAt.toISOString();
    await donnees.publierChallenge(id, "adm-1", version, {
      aujourdhui: "2035-02-01",
      confirmeDejaCommence: false,
      annoncer: true,
    });
    expect(await lire(id)).toMatchObject({ statut: "publie", annonceDecision: null });
    expect(await donnees.deciderAnnonce(id, "adm-1", "2035-02-01")).toMatchObject({
      ok: false,
      code: "annonce_regle_propre",
    });
  });

  it("modifier un brouillon garde ses règles, puis les change avec le texte", async () => {
    const id = await parLEcran(CAS.contact);
    const six: Cas = { ...CAS.contact, propres: { fenetreMois: "6", plafondBeneficiaires: "9" } };
    const fd = formulaire(six, "enregistrer", (await generer(six)).textes.reglement);
    fd.set("id", id);
    fd.set("version", (await lire(id)).majAt.toISOString());
    fd.set("confirmer", "oui");
    expect(await versOu(actions.modifierChallengePublieAction({ etat: "initial" }, fd))).toContain(
      "retour=modifie",
    );
    expect(await lire(id)).toMatchObject({
      fenetreMois: 6,
      plafondBeneficiaires: 9,
      typeLigne: "presentes",
      version: 2,
    });
    expect(await publier(id)).toContain("retour=publie");
  });

  it("Présenter un contact publié : deux primes à la 2e Journée, au montant écrit, une seule fois", async () => {
    const id = await parLEcran(CAS.contact);
    await publier(id);
    const parrain = await nouvelApporteur("2034-06-01");
    // Signé le jour même de la publication : le règlement le compte.
    const presente = await nouvelApporteur("2035-02-01");
    const autre = await nouvelApporteur("2035-02-05");
    await prisma.presentationContact.create({
      data: {
        presentateurId: parrain,
        presenteId: presente,
        source: "lien",
        presenteLe: new Date("2035-01-10"),
      },
    });
    const constater = () =>
      cooptation.constaterPresentations(new Date("2035-04-01T08:00:00Z"), { challengeId: id });
    await journee(presente, "2035-03-01");
    // Sous le prix minimum écrit au règlement : elle ne compte pas.
    await journee(presente, "2035-03-02", PRIX - 100);
    // Un autre apporteur, jamais présenté : rien pour lui.
    await journee(autre, "2035-03-01");
    await journee(autre, "2035-03-02");
    expect(await constater()).toEqual({ creees: 0, interrompu: false });
    await journee(presente, "2035-03-10");
    expect(await constater()).toEqual({ creees: 2, interrompu: false });
    expect(await constater()).toEqual({ creees: 0, interrompu: false });
    const primes = await prisma.challengePrime.findMany({ where: { challengeId: id } });
    expect(primes.map((p) => [p.apporteurId, p.montantHtCents, p.statut]).sort()).toEqual(
      [
        [parrain, 5_500, "a_valider"],
        [presente, 5_500, "a_valider"],
      ].sort(),
    );
  });

  it("Premiers pas publié : la prime naît au niveau atteint, dans la période de chacun", async () => {
    const id = await parLImport(CAS.premiersPas);
    await publier(id);
    const ancien = await nouvelApporteur("2034-06-01");
    const nouveau = await nouvelApporteur("2035-03-01");
    // Période de l'ancien : du 1er février au 2 mai. Du nouveau : du 1er mars au 30 mai.
    await journee(ancien, "2035-05-02");
    await journee(nouveau, "2035-05-02");
    await journee(nouveau, "2035-05-03");
    vi.setSystemTime(new Date("2035-05-02T20:00:00Z"));
    await premiersPas.etapeConstatFranchissement(new Date("2035-05-02T20:00:00Z"));
    await premiersPas.etapeConstatFranchissement(new Date("2035-05-03T20:00:00Z"));
    const primes = await prisma.challengePrime.findMany({ where: { challengeId: id } });
    const de = (a: string) => primes.find((p) => p.apporteurId === a);
    expect(primes).toHaveLength(2);
    expect(de(ancien)?.montantHtCents).toBe(1_100);
    expect(de(ancien)?.fenetreFinLe?.toISOString().slice(0, 10)).toBe("2035-05-02");
    expect(de(nouveau)?.fenetreFinLe?.toISOString().slice(0, 10)).toBe("2035-05-30");
  });
});
