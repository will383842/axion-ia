/**
 * GESTES D'APPEL (prise, essai, contact) contre un VRAI Postgres : verrous, Serializable, index partiel, rejeu.
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/appel-gestes-postgres.spec.ts
 *
 * Sème ses propres lignes (SIREN fictifs, motif `test-appel-gestes`) et les supprime. Sans `DATABASE_URL` jetable, il se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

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

describe.skipIf(!jetable)("gestes d'appel sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let g: typeof import("@/server/equipe/demandes/appel-gestes");
  let ra: typeof import("@/features/apporteurs-reseau/regle-attribution");

  const TAG = "test-appel-gestes";
  // Un lundi, 10 h UTC : l'heure limite (+2 h) et les jours ouvrés suivants sont sans piège.
  const T0 = new Date("2026-12-21T10:00:00.000Z");
  const GARDE = new Date("2026-12-21T12:00:00.000Z");
  const SIREN_APP = "552100554";
  const apporteurs: string[] = [];
  const demandes: string[] = [];
  const pages: string[] = [];
  const presentations: string[] = [];
  let sirenSuivant = 100_000_000;

  /** SIREN fictif distinct par test (9 chiffres, sans contrôle Luhn : le moteur ne le demande pas). */
  const nouveauSiren = () => String(sirenSuivant++).padStart(9, "0");

  async function semerApporteur(
    o: { siren?: string | null; statut?: "signe" | "resilie"; signature?: unknown } = {},
  ) {
    const id = randomUUID();
    apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        statut: o.statut ?? "signe",
        prenom: "x",
        nom: "x",
        email: `${TAG}-${id}@example.invalid`,
        emailHash: `${TAG}-${id}`.padEnd(64, "0").slice(0, 64),
        siren: o.siren === undefined ? SIREN_APP : o.siren,
        ...(o.signature ? { signatureApporteur: o.signature as object } : {}),
      },
    });
    return id;
  }

  async function semerDemande(o: {
    apporteurId: string | null;
    siren: string | null;
    siret: string | null;
    garde?: Date | null;
    promesse?: Date | null;
    etat?: string | null;
    prisAt?: Date | null;
    jusqu?: Date | null;
    prolongations?: number | null;
    repriseAt?: Date | null;
    regime?: string | null;
    memberId?: string;
  }) {
    const id = randomUUID();
    demandes.push(id);
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId: randomUUID(),
        memberId: o.memberId ?? randomUUID(),
        informe: TAG,
        apporteurId: o.apporteurId,
        siren: o.siren,
        siret: o.siret,
        regime: o.regime === undefined ? "appel_v4" : o.regime,
        gardeJusquAt: o.garde === undefined ? GARDE : o.garde,
        promesseClientAt: o.promesse === undefined ? new Date("2026-12-21T13:00:00Z") : o.promesse,
        appelEtat: o.etat ?? null,
        appelPrisAt: o.prisAt ?? null,
        appelJusquAt: o.jusqu ?? null,
        appelProlongations: o.prolongations ?? null,
        repriseAt: o.repriseAt ?? null,
      },
    });
    return id;
  }

  /** Une demande déjà PRISE (option) à T0, prête pour essai / contact. */
  async function semerOption(apporteurId: string, siren: string | null, siret: string | null) {
    return semerDemande({
      apporteurId,
      siren,
      siret,
      etat: "option",
      prisAt: T0,
      jusqu: GARDE,
      prolongations: 0,
    });
  }

  /** Une ligne de l'avenant d'appel (acceptée à T0 − 1 j) ; `retireAt` la termine (article 15.4). */
  async function semerAvenant(
    apporteurId: string,
    o: { statut: "accepte" | "retire"; retireAt?: Date | null },
  ) {
    await prisma.teamPageAvenant.create({
      data: {
        id: randomUUID(),
        apporteurId,
        version: "option-appel-v1",
        texte: TAG,
        texteSha256: "0".repeat(64),
        statut: o.statut,
        accepteAt: new Date("2026-12-20T10:00:00.000Z"),
        retireAt: o.retireAt ?? null,
        preuve: { version: "option-appel-v1" },
      },
    });
  }

  const lire = (id: string) => prisma.teamMemberDemande.findUniqueOrThrow({ where: { id } });
  const journal = (id: string) =>
    prisma.teamMemberDemandeAppel.findMany({
      where: { demandeId: id },
      orderBy: { declareAt: "asc" },
    });
  const moteur = (maintenant: Date) => g.creerGestesAppel(() => maintenant);

  const essai = (
    id: string,
    app: string,
    o: Partial<{ cle: string; vues: 0 | 1 | 2; faitAt: Date }> = {},
  ) => ({
    demandeId: id,
    apporteurId: app,
    cleEnvoi: o.cle ?? randomUUID(),
    prolongationsVues: o.vues ?? 0,
    moyen: "telephone" as const,
    faitAt: o.faitAt ?? new Date("2026-12-21T10:30:00Z"),
  });
  const contact = (id: string, app: string, o: Partial<{ cle: string; faitAt: Date }> = {}) => ({
    demandeId: id,
    apporteurId: app,
    cleEnvoi: o.cle ?? randomUUID(),
    moyen: "telephone" as const,
    faitAt: o.faitAt ?? new Date("2026-12-21T10:30:00Z"),
    personneJointe: "Alex Martin",
    suite: "rappel" as const,
    motifSansSuite: null,
    suiteAt: new Date("2026-12-22T12:00:00Z"),
    note: "a demandé un devis",
    certifie: true as const,
  });

  beforeAll(async () => {
    process.env["PII_ENCRYPTION_KEY"] ??= "a".repeat(64);
    ({ prisma } = await import("@/lib/prisma"));
    g = await import("@/server/equipe/demandes/appel-gestes");
    ra = await import("@/features/apporteurs-reseau/regle-attribution");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env["APPORTEURS_VALIDATION_RDV"];
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.teamMemberDemandeAppel.deleteMany({ where: { demandeId: { in: demandes } } });
    await prisma.presentationReservation.deleteMany({
      where: { presentationId: { in: presentations } },
    });
    const ps = await prisma.presentationEntreprise.findMany({
      where: { apporteurId: { in: apporteurs } },
      select: { id: true },
    });
    const ids = ps.map((p) => p.id);
    await prisma.presentationReservation.deleteMany({ where: { presentationId: { in: ids } } });
    await prisma.presentationEtablissement.deleteMany({ where: { presentationId: { in: ids } } });
    await prisma.presentationEntreprise.deleteMany({ where: { id: { in: ids } } });
    await prisma.teamMemberDemande.deleteMany({ where: { informe: TAG } });
    await prisma.teamPageAvenant.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.teamMemberReglage.deleteMany({ where: { memberId: { in: pages } } });
    await prisma.apporteurReseauRetrait.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.$disconnect();
  });

  // ─────────────── PRISE ───────────────

  it("prise : écrit l'option (appel_pris_at, option, fin = garde, 0 prolongation), sans aucune présentation", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerDemande({ apporteurId: app, siren: s, siret: `${s}00011` });
    expect(await moteur(T0).prendre({ demandeId: id, apporteurId: app })).toEqual({
      ok: true,
      fait: "pris",
      deja: false,
    });
    const d = await lire(id);
    expect(d.appelEtat).toBe("option");
    expect(d.appelPrisAt?.toISOString()).toBe(T0.toISOString());
    expect(d.appelJusquAt?.toISOString()).toBe(GARDE.toISOString());
    expect(d.appelProlongations).toBe(0);
    expect(d.presentationId).toBeNull();
    expect(await prisma.presentationEntreprise.count({ where: { apporteurId: app } })).toBe(0);
    // Un second clic : « déjà noté », aucune réécriture.
    expect(
      await moteur(new Date(T0.getTime() + 60_000)).prendre({ demandeId: id, apporteurId: app }),
    ).toEqual({
      ok: true,
      fait: "pris",
      deja: true,
    });
    expect((await lire(id)).appelPrisAt?.toISOString()).toBe(T0.toISOString());
  });

  it("deux prises simultanées du même établissement : une seule passe, l'autre est « deja_prise » sans nommer personne", async () => {
    const s = nouveauSiren();
    const a1 = await semerApporteur();
    const a2 = await semerApporteur();
    const d1 = await semerDemande({ apporteurId: a1, siren: s, siret: `${s}00011` });
    const d2 = await semerDemande({ apporteurId: a2, siren: s, siret: `${s}00011` });
    const [r1, r2] = await Promise.all([
      moteur(T0).prendre({ demandeId: d1, apporteurId: a1 }),
      moteur(T0).prendre({ demandeId: d2, apporteurId: a2 }),
    ]);
    const oks = [r1, r2].filter((r) => r.ok);
    const ko = [r1, r2].filter((r) => !r.ok);
    expect(oks).toHaveLength(1);
    expect(ko).toEqual([{ ok: false, code: "deja_prise" }]);
    expect(JSON.stringify(ko)).not.toMatch(new RegExp(`${a1}|${a2}`));
    const etats = [(await lire(d1)).appelEtat, (await lire(d2)).appelEtat].sort();
    expect(etats).toEqual([null, "option"]);
  });

  it("prise : l'avenant d'appel a pris fin (art. 15.4) → refusée, rien d'écrit ; encore vivant ou préavis en cours → permise", async () => {
    const fini = await semerApporteur();
    await semerAvenant(fini, { statut: "retire", retireAt: new Date("2026-12-21T09:00:00Z") });
    const s1 = nouveauSiren();
    const d1 = await semerDemande({ apporteurId: fini, siren: s1, siret: `${s1}00011` });
    expect(await moteur(T0).prendre({ demandeId: d1, apporteurId: fini })).toEqual({
      ok: false,
      code: "non_prenable",
    });
    const l1 = await lire(d1);
    expect(l1.appelEtat).toBeNull();
    expect(l1.appelPrisAt).toBeNull();

    // Préavis de la Société encore en cours (fin dans le futur) : l'avenant vit, la prise passe.
    const preavis = await semerApporteur();
    await semerAvenant(preavis, { statut: "retire", retireAt: new Date("2027-01-20T10:00:00Z") });
    const s2 = nouveauSiren();
    const d2 = await semerDemande({ apporteurId: preavis, siren: s2, siret: `${s2}00011` });
    expect((await moteur(T0).prendre({ demandeId: d2, apporteurId: preavis })).ok).toBe(true);

    // Avenant accepté, jamais fini : la prise passe.
    const vivant = await semerApporteur();
    await semerAvenant(vivant, { statut: "accepte" });
    const s3 = nouveauSiren();
    const d3 = await semerDemande({ apporteurId: vivant, siren: s3, siret: `${s3}00011` });
    expect((await moteur(T0).prendre({ demandeId: d3, apporteurId: vivant })).ok).toBe(true);
  });

  it("prise : une option déjà PRISE avant la fin de l'avenant se poursuit (essai noté, rejeu de la prise)", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    await semerAvenant(app, { statut: "retire", retireAt: new Date("2026-12-21T10:10:00Z") });
    expect(await moteur(T0).prendre({ demandeId: id, apporteurId: app })).toEqual({
      ok: true,
      fait: "pris",
      deja: true,
    });
    const r = await moteur(new Date("2026-12-21T10:40:00Z")).noterEssai(essai(id, app));
    expect(r.ok).toBe(true);
  });

  it("prise : propre entreprise (même SIREN) refusée ; deux SIREN vides ne sont jamais égaux", async () => {
    const s = nouveauSiren();
    const moi = await semerApporteur({ siren: s });
    const propre = await semerDemande({ apporteurId: moi, siren: s, siret: `${s}00011` });
    expect(await moteur(T0).prendre({ demandeId: propre, apporteurId: moi })).toEqual({
      ok: false,
      code: "non_prenable",
    });
    expect((await lire(propre)).appelEtat).toBeNull();
    // Demande sans SIREN : rien n'est comparé, la prise passe (le SIREN de l'apporteur est un autre).
    const autre = await semerApporteur();
    const sans = await semerDemande({ apporteurId: autre, siren: null, siret: null });
    expect((await moteur(T0).prendre({ demandeId: sans, apporteurId: autre })).ok).toBe(true);
  });

  it("prise : refus aux limites (heure exacte, reprise, promesse, apporteur non signé, hors régime, demande d'un autre)", async () => {
    const app = await semerApporteur();
    const s = () => nouveauSiren();
    const sa = s();
    const exacte = await semerDemande({ apporteurId: app, siren: sa, siret: `${sa}00011` });
    expect(await moteur(GARDE).prendre({ demandeId: exacte, apporteurId: app })).toEqual({
      ok: false,
      code: "trop_tard",
    });
    expect(
      await moteur(new Date(GARDE.getTime() - 1)).prendre({ demandeId: exacte, apporteurId: app }),
    ).toMatchObject({ ok: true });

    const sb = s();
    const reprise = await semerDemande({
      apporteurId: app,
      siren: sb,
      siret: `${sb}00011`,
      repriseAt: T0,
    });
    expect(await moteur(T0).prendre({ demandeId: reprise, apporteurId: app })).toEqual({
      ok: false,
      code: "reprise_equipe",
    });
    const sc = s();
    const sansPromesse = await semerDemande({
      apporteurId: app,
      siren: sc,
      siret: `${sc}00011`,
      promesse: null,
    });
    expect(await moteur(T0).prendre({ demandeId: sansPromesse, apporteurId: app })).toEqual({
      ok: false,
      code: "non_prenable",
    });
    const sd = s();
    const horsRegime = await semerDemande({
      apporteurId: app,
      siren: sd,
      siret: `${sd}00011`,
      regime: "garde_v3",
    });
    expect((await moteur(T0).prendre({ demandeId: horsRegime, apporteurId: app })).ok).toBe(false);
    const nonSigne = await semerApporteur({ statut: "resilie" });
    const se = s();
    const dNonSigne = await semerDemande({ apporteurId: nonSigne, siren: se, siret: `${se}00011` });
    expect(await moteur(T0).prendre({ demandeId: dNonSigne, apporteurId: nonSigne })).toEqual({
      ok: false,
      code: "non_prenable",
    });
    const sansSiren = await semerApporteur({ siren: null });
    const sf = s();
    const dSansSiren = await semerDemande({
      apporteurId: sansSiren,
      siren: sf,
      siret: `${sf}00011`,
    });
    expect(await moteur(T0).prendre({ demandeId: dSansSiren, apporteurId: sansSiren })).toEqual({
      ok: false,
      code: "non_prenable",
    });
    // La demande d'un autre apporteur : même réponse qu'une demande absente.
    const autre = await semerApporteur();
    expect(await moteur(T0).prendre({ demandeId: dNonSigne, apporteurId: autre })).toEqual({
      ok: false,
      code: "refus",
    });
  });

  it("prise : une option déjà posée sur le périmètre (même échue) refuse, y compris une autre option de la même personne", async () => {
    const s = nouveauSiren();
    const app = await semerApporteur();
    await semerDemande({
      apporteurId: app,
      siren: s,
      siret: `${s}00011`,
      etat: "option",
      prisAt: T0,
      jusqu: new Date("2020-01-01T00:00:00Z"),
    });
    const d = await semerDemande({ apporteurId: app, siren: s, siret: `${s}00011` });
    expect(await moteur(T0).prendre({ demandeId: d, apporteurId: app })).toEqual({
      ok: false,
      code: "deja_prise",
    });
  });

  // ─────────────── ESSAI ───────────────

  it("essai : journal + prolongations +1 + nouvelle fin + état « essai » ; double clic = une seule ligne", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    const e = essai(id, app);
    const maintenant = new Date("2026-12-21T10:45:00Z");
    const [r1, r2] = await Promise.all([
      moteur(maintenant).noterEssai(e),
      moteur(maintenant).noterEssai(e),
    ]);
    expect([r1, r2].filter((r) => r.ok && !r.deja)).toHaveLength(1);
    expect([r1, r2].filter((r) => r.ok && r.deja)).toHaveLength(1);
    const d = await lire(id);
    expect(d.appelProlongations).toBe(1);
    expect(d.appelEtat).toBe("essai");
    expect(d.appelJusquAt!.getTime()).toBeGreaterThan(GARDE.getTime());
    const lignes = await journal(id);
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({
      nature: "essai",
      auteur: "apporteur",
      controle: "a_controler",
      cleEnvoi: e.cleEnvoi,
    });
  });

  it("essai : le 2e est strictement après l'heure limite de départ ; le 3e est refusé", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    expect((await moteur(new Date("2026-12-21T10:45:00Z")).noterEssai(essai(id, app))).ok).toBe(
      true,
    );
    const apres1 = await lire(id);
    // 2e essai AU MOMENT de l'heure limite de départ (pas strictement après) : trop tôt.
    const tard = new Date(GARDE.getTime() + 5 * 60_000);
    expect(await moteur(tard).noterEssai(essai(id, app, { vues: 1, faitAt: GARDE }))).toEqual({
      ok: false,
      code: "essai_trop_tot",
    });
    // Écran périmé : l'écran croit 0, la base en est à 1.
    expect(await moteur(tard).noterEssai(essai(id, app, { vues: 0, faitAt: tard }))).toEqual({
      ok: false,
      code: "conflit",
    });
    expect((await moteur(tard).noterEssai(essai(id, app, { vues: 1, faitAt: tard }))).ok).toBe(
      true,
    );
    const apres2 = await lire(id);
    expect(apres2.appelProlongations).toBe(2);
    expect(apres2.appelJusquAt!.getTime()).toBeGreaterThan(apres1.appelJusquAt!.getTime());
    // 3e essai.
    const encoreTard = new Date(tard.getTime() + 60_000);
    expect(
      await moteur(encoreTard).noterEssai(essai(id, app, { vues: 2, faitAt: encoreTard })),
    ).toEqual({
      ok: false,
      code: "essais_epuises",
    });
    expect((await lire(id)).appelProlongations).toBe(2);
    expect(await journal(id)).toHaveLength(2);
  });

  it("essai : à l'heure limite exacte, aucune prolongation (journal « non_retenue »), et le rejeu rend la même réponse", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    const e = essai(id, app, { faitAt: new Date(GARDE.getTime() - 60_000) });
    expect(await moteur(GARDE).noterEssai(e)).toEqual({ ok: false, code: "trop_tard" });
    const d = await lire(id);
    expect(d.appelProlongations).toBe(0);
    expect(d.appelJusquAt!.toISOString()).toBe(GARDE.toISOString());
    expect(d.appelEtat).toBe("option");
    expect((await journal(id)).map((l) => l.controle)).toEqual(["non_retenue"]);
    expect(await moteur(GARDE).noterEssai(e)).toEqual({ ok: false, code: "trop_tard" });
    expect(await journal(id)).toHaveLength(1);
  });

  it("essai : l'heure du fait est bornée (minute de la prise ≤ fait ≤ maintenant) ; la Société ne prolonge pas", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    const maintenant = new Date("2026-12-21T10:45:00Z");
    expect(
      await moteur(maintenant).noterEssai(
        essai(id, app, { faitAt: new Date("2026-12-21T09:59:59Z") }),
      ),
    ).toEqual({ ok: false, code: "saisie" });
    expect(
      await moteur(maintenant).noterEssai(
        essai(id, app, { faitAt: new Date("2026-12-21T10:45:00.001Z") }),
      ),
    ).toEqual({ ok: false, code: "saisie" });
    // Dans la minute de la prise (10:00:00 → fait à 10:00:00 pile) : accepté.
    expect(
      (
        await moteur(maintenant).noterEssai({
          ...essai(id, app, { faitAt: T0 }),
          auteur: "societe",
          saisiPar: "admin-1",
        })
      ).ok,
    ).toBe(true);
    const d = await lire(id);
    expect(d.appelProlongations).toBe(0);
    expect(d.appelEtat).toBe("option");
    expect((await journal(id))[0]).toMatchObject({ auteur: "societe", saisiPar: "admin-1" });
  });

  it("essai : sans clé d'envoi valide, refus de saisie ; une reprise de l'équipe refuse", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    expect(await moteur(T0).noterEssai({ ...essai(id, app), cleEnvoi: "" })).toEqual({
      ok: false,
      code: "saisie",
    });
    await prisma.teamMemberDemande.update({ where: { id }, data: { repriseAt: T0 } });
    expect(await moteur(T0).noterEssai(essai(id, app))).toEqual({
      ok: false,
      code: "reprise_equipe",
    });
  });

  it("40P01 : un interblocage est rejoué, une seule ligne de journal", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    const vrai = prisma.$transaction.bind(prisma);
    let appels = 0;
    vi.spyOn(prisma, "$transaction").mockImplementation(((...a: unknown[]) => {
      // Seules les transactions du geste (Serializable) comptent : une offre posée garde ses e-mails, dont la mise en
      // file ouvre sa propre transaction de journal, hors du sujet de ce cas.
      const duGeste =
        (a[1] as { isolationLevel?: string } | undefined)?.isolationLevel === "Serializable";
      if (duGeste) appels += 1;
      if (duGeste && appels === 1)
        return Promise.reject(
          Object.assign(new Error("deadlock"), { code: "P2010", meta: { code: "40P01" } }),
        );
      return (vrai as (...x: unknown[]) => unknown)(...a);
    }) as never);
    const r = await moteur(new Date("2026-12-21T10:45:00Z")).noterEssai(essai(id, app));
    expect(r).toEqual({ ok: true, fait: "essai", deja: false });
    expect(appels).toBe(2);
    expect(await journal(id)).toHaveLength(1);
    expect((await lire(id)).appelProlongations).toBe(1);
  });

  it("M1 : l'heure est relue à chaque relance : limite − 1 s au 1er tour, limite + 1 s au 2e → trop_tard, rien prolongé", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    const vrai = prisma.$transaction.bind(prisma);
    let appels = 0;
    // Le 1er tour fait son travail dans une vraie transaction, puis lève P2034 : tout est annulé et le geste est relancé.
    vi.spyOn(prisma, "$transaction").mockImplementation(((...a: unknown[]) => {
      appels += 1;
      if (appels > 1) return (vrai as (...x: unknown[]) => unknown)(...a);
      const [fn, opts] = a as [(tx: unknown) => Promise<unknown>, unknown];
      return (vrai as (...x: unknown[]) => unknown)(async (tx: unknown) => {
        await fn(tx);
        throw Object.assign(new Error("serialisation"), { code: "P2034" });
      }, opts);
    }) as never);
    const heures = [new Date(GARDE.getTime() - 1000), new Date(GARDE.getTime() + 1000)];
    let lues = 0;
    const r = await g
      .creerGestesAppel(() => heures[Math.min(lues++, 1)]!)
      .noterEssai(essai(id, app));
    expect(appels).toBe(2);
    expect(lues).toBe(2);
    expect(r).toEqual({ ok: false, code: "trop_tard" });
    expect((await lire(id)).appelProlongations).toBe(0);
    expect(await journal(id)).toHaveLength(1); // l'essai tardif est journalisé, sans rien prolonger
  });

  // ─────────────── CONTACT ───────────────

  it("contact : journal, présentation « reservee » (recueAt = déclaration), réservation de 60 jours, liens et affectation", async () => {
    process.env["APPORTEURS_VALIDATION_RDV"] = "true";
    const app = await semerApporteur({ signature: { version: "2.8" } });
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    const maintenant = new Date("2026-12-21T10:45:00Z");
    const c = contact(id, app);
    expect(await moteur(maintenant).noterContact(c)).toEqual({
      ok: true,
      fait: "contact",
      deja: false,
    });
    const d = await lire(id);
    const lignes = await journal(id);
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({
      nature: "contact",
      suite: "rappel",
      controle: "a_controler",
    });
    // Chiffrés : jamais en clair en base.
    expect(lignes[0]!.personneJointe).not.toContain("Alex");
    expect(lignes[0]!.note).not.toContain("devis");
    expect(d.appelEtat).toBe("contact");
    expect(d.appelContactId).toBe(lignes[0]!.id);
    expect(d.rappelPersonneAt?.toISOString()).toBe(maintenant.toISOString());
    expect(d.affectation).toBe("gardee");
    expect(d.presentationId).not.toBeNull();
    const p = await prisma.presentationEntreprise.findUniqueOrThrow({
      where: { id: d.presentationId! },
    });
    presentations.push(p.id);
    expect(p.statut).toBe("reservee");
    expect(p.recueAt.toISOString()).toBe(maintenant.toISOString());
    const r = await prisma.presentationReservation.findFirstOrThrow({
      where: { presentationId: p.id },
    });
    expect(r.reserveeJusquAt.toISOString()).toBe(ra.finReservation(maintenant).toISOString());
    // 60 jours (le jour de la déclaration compte pour le premier).
    const jours = (r.reserveeJusquAt.getTime() - maintenant.getTime()) / 86_400_000;
    expect(jours).toBeGreaterThan(59);
    expect(jours).toBeLessThan(61);
    // Rejeu de la même clé : même réponse (« déjà noté »), aucune seconde ligne ni présentation.
    expect(await moteur(new Date(maintenant.getTime() + 3 * 3600_000)).noterContact(c)).toEqual({
      ok: true,
      fait: "contact",
      deja: true,
    });
    expect(await journal(id)).toHaveLength(1);
    expect(await prisma.presentationEntreprise.count({ where: { apporteurId: app } })).toBe(1);
  });

  it("contact sans SIRET : journal gardé, aucune présentation, presentation_id vide", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, null);
    expect((await moteur(new Date("2026-12-21T10:45:00Z")).noterContact(contact(id, app))).ok).toBe(
      true,
    );
    const d = await lire(id);
    expect(d.presentationId).toBeNull();
    expect(d.appelEtat).toBe("contact");
    expect(await prisma.presentationEntreprise.count({ where: { apporteurId: app } })).toBe(0);
    expect(await journal(id)).toHaveLength(1);
  });

  it("contact tardif avec une date incohérente : trop_tard (pas saisie) et la ligne « non_retenue » est gardée", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    // `faitAt` dans le futur de l'horloge : incohérent, mais le contrôle « trop tard » passe avant.
    const c = contact(id, app, { faitAt: new Date(GARDE.getTime() + 3_600_000) });
    expect(await moteur(GARDE).noterContact(c)).toEqual({ ok: false, code: "trop_tard" });
    const lignes = await journal(id);
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({ controle: "non_retenue", personneJointe: null, note: null });
    // Avant la limite, la même incohérence reste un refus de saisie, sans ligne.
    const s2 = nouveauSiren();
    const id2 = await semerOption(app, s2, `${s2}00011`);
    expect(
      await moteur(T0).noterContact(
        contact(id2, app, { faitAt: new Date(T0.getTime() + 3_600_000) }),
      ),
    ).toEqual({
      ok: false,
      code: "saisie",
    });
    expect(await journal(id2)).toHaveLength(0);
  });

  it("contact contre reprise à l'heure exacte : trop_tard, ligne « non_retenue » SEULE ; une milliseconde avant, il passe", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    const c = contact(id, app, { faitAt: new Date(GARDE.getTime() - 60_000) });
    expect(await moteur(GARDE).noterContact(c)).toEqual({ ok: false, code: "trop_tard" });
    const d = await lire(id);
    expect(d.appelContactId).toBeNull();
    expect(d.appelEtat).toBe("option");
    expect(d.presentationId).toBeNull();
    expect(d.rappelPersonneAt).toBeNull();
    const lignes = await journal(id);
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({ controle: "non_retenue", personneJointe: null, note: null });
    expect(await prisma.presentationEntreprise.count({ where: { apporteurId: app } })).toBe(0);
    // Même clé rejouée : même refus.
    expect(await moteur(GARDE).noterContact(c)).toEqual({ ok: false, code: "trop_tard" });
    // Une autre demande, une milliseconde avant l'heure : passe.
    const s2 = nouveauSiren();
    const id2 = await semerOption(app, s2, `${s2}00011`);
    expect(
      (
        await moteur(new Date(GARDE.getTime() - 1)).noterContact(
          contact(id2, app, { faitAt: new Date(GARDE.getTime() - 60_000) }),
        )
      ).ok,
    ).toBe(true);
  });

  it("contact : une présentation existante du même périmètre est liée sans changer ses dates", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const siret = `${s}00011`;
    const recue = new Date("2026-12-01T09:00:00Z");
    const p = await prisma.presentationEntreprise.create({
      data: {
        apporteurId: app,
        siren: s,
        statut: "reservee",
        denomination: "Test",
        personneNom: "x",
        personneEmail: "x",
        recueAt: recue,
      },
    });
    presentations.push(p.id);
    await prisma.presentationEtablissement.create({
      data: { presentationId: p.id, siret, entreprise: false },
    });
    const id = await semerOption(app, s, siret);
    expect((await moteur(new Date("2026-12-21T10:45:00Z")).noterContact(contact(id, app))).ok).toBe(
      true,
    );
    const d = await lire(id);
    expect(d.presentationId).toBe(p.id);
    expect(d.affectation).toBe("gardee");
    const apres = await prisma.presentationEntreprise.findUniqueOrThrow({ where: { id: p.id } });
    expect(apres.recueAt.toISOString()).toBe(recue.toISOString());
    expect(await prisma.presentationEntreprise.count({ where: { apporteurId: app } })).toBe(1);
  });

  it("contact : périmètre occupé entre-temps → journal gardé, aucune présentation, affectation à trancher", async () => {
    const app = await semerApporteur();
    const autre = await semerApporteur();
    const s = nouveauSiren();
    const siret = `${s}00011`;
    const id = await semerOption(app, s, siret);
    const occupant = await prisma.presentationEntreprise.create({
      data: {
        apporteurId: autre,
        siren: s,
        statut: "reservee",
        denomination: "Occupant",
        personneNom: "x",
        personneEmail: "x",
        recueAt: new Date("2026-12-20T09:00:00Z"),
      },
    });
    presentations.push(occupant.id);
    await prisma.presentationEtablissement.create({
      data: { presentationId: occupant.id, siret, entreprise: false },
    });
    const r = await moteur(new Date("2026-12-21T10:45:00Z")).noterContact(contact(id, app));
    expect(r).toEqual({ ok: true, fait: "contact", deja: false });
    const d = await lire(id);
    expect(d.presentationId).toBeNull();
    expect(d.affectation).toBe("a_trancher");
    expect(d.appelEtat).toBe("contact");
    expect(await journal(id)).toHaveLength(1);
    expect(await prisma.presentationEntreprise.count({ where: { apporteurId: app } })).toBe(0);
  });

  it("contact : la Société ne réserve pas ; les textes trop longs et les dates incohérentes sont refusés avant toute écriture", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    const maintenant = new Date("2026-12-21T10:45:00Z");
    expect(
      await moteur(maintenant).noterContact({ ...contact(id, app), note: "x".repeat(501) }),
    ).toEqual({ ok: false, code: "saisie" });
    expect(
      await moteur(maintenant).noterContact({
        ...contact(id, app),
        personneJointe: "x".repeat(121),
      }),
    ).toEqual({ ok: false, code: "saisie" });
    expect(
      await moteur(maintenant).noterContact({
        ...contact(id, app),
        suiteAt: new Date("2026-12-21T10:00:00Z"),
      }),
    ).toEqual({ ok: false, code: "saisie" });
    expect(await journal(id)).toHaveLength(0);
    expect(
      (
        await moteur(maintenant).noterContact({
          ...contact(id, app),
          auteur: "societe",
          saisiPar: "admin-1",
        })
      ).ok,
    ).toBe(true);
    expect((await lire(id)).presentationId).toBeNull();
    expect(await prisma.presentationEntreprise.count({ where: { apporteurId: app } })).toBe(0);
  });

  // ─────────────── CORRECTIONS DU VERDICT #4132 ───────────────

  /** Une demande déjà en « essai » (1 prolongation), de limite de départ `garde`, prête pour le 2e essai. */
  async function semerSecondEssai(apporteurId: string, garde: Date) {
    const s = nouveauSiren();
    return semerDemande({
      apporteurId,
      siren: s,
      siret: `${s}00011`,
      garde,
      etat: "essai",
      prisAt: T0,
      jusqu: new Date("2026-12-22T14:00:50Z"),
      prolongations: 1,
    });
  }

  it("essai : l'heure limite de départ se compare à la MINUTE (secondes ignorées), sans affaiblir le « strictement après »", async () => {
    const app = await semerApporteur();
    const maintenant = new Date("2026-12-21T12:30:00Z");
    const garde = new Date("2026-12-21T12:00:50Z");
    const id = await semerSecondEssai(app, garde);
    // Même minute que la limite (12:00), quelles que soient les secondes saisies : trop tôt.
    for (const faitAt of ["2026-12-21T12:00:00Z", "2026-12-21T12:00:55Z", "2026-12-21T12:00:49Z"]) {
      expect(
        await moteur(maintenant).noterEssai(essai(id, app, { vues: 1, faitAt: new Date(faitAt) })),
      ).toEqual({ ok: false, code: "essai_trop_tot" });
    }
    expect(await journal(id)).toHaveLength(0);
    expect((await lire(id)).appelProlongations).toBe(1);
    // La minute suivante (avec ou sans secondes) : accepté.
    expect(
      (
        await moteur(maintenant).noterEssai(
          essai(id, app, { vues: 1, faitAt: new Date("2026-12-21T12:01:30Z") }),
        )
      ).ok,
    ).toBe(true);
    expect((await lire(id)).appelProlongations).toBe(2);
    // Limite pile à la minute, heure pile : toujours refusé (strictement après).
    const id2 = await semerSecondEssai(app, GARDE);
    expect(
      await moteur(maintenant).noterEssai(essai(id2, app, { vues: 1, faitAt: GARDE })),
    ).toEqual({ ok: false, code: "essai_trop_tot" });
  });

  it("contact : la date de suite est refusée avec « rien » et « ne_plus_contacter », bornée à un an, jamais dans le passé", async () => {
    const app = await semerApporteur();
    const maintenant = new Date("2026-12-21T10:45:00Z");
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    const suiteAt = new Date("2026-12-22T12:00:00Z");
    const refuses = [
      { suite: "rien" as const, motifSansSuite: "budget" as const, suiteAt },
      { suite: "ne_plus_contacter" as const, motifSansSuite: null, suiteAt },
      { suite: "rappel" as const, suiteAt: new Date("2027-12-21T10:46:00Z") }, // un an et une minute
      { suite: "rdv" as const, suiteAt: new Date("3000-01-01T00:00:00Z") },
      { suite: "documentation" as const, suiteAt: new Date("2026-12-21T10:40:00Z") }, // passé, mais après le fait
    ];
    for (const o of refuses) {
      expect(await moteur(maintenant).noterContact({ ...contact(id, app), ...o })).toEqual({
        ok: false,
        code: "saisie",
      });
    }
    expect(await journal(id)).toHaveLength(0);
    // Facultative pour les autres suites ; à un an pile et à la minute courante : acceptée.
    const ok = [
      { suite: "rappel" as const, suiteAt: null },
      { suite: "rien" as const, motifSansSuite: "moment" as const, suiteAt: null },
      { suite: "rdv" as const, suiteAt: new Date("2027-12-21T10:45:00Z") },
      { suite: "documentation" as const, suiteAt: maintenant },
    ];
    for (const o of ok) {
      const s2 = nouveauSiren();
      const i2 = await semerOption(app, s2, `${s2}00011`);
      expect((await moteur(maintenant).noterContact({ ...contact(i2, app), ...o })).ok).toBe(true);
    }
  });

  it("contact : le même contact renvoyé avec une AUTRE clé d'envoi après succès ne fait aucun double", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    const maintenant = new Date("2026-12-21T10:45:00Z");
    expect((await moteur(maintenant).noterContact(contact(id, app))).ok).toBe(true);
    const r = await moteur(new Date(maintenant.getTime() + 60_000)).noterContact(contact(id, app));
    expect(r).toEqual({ ok: true, fait: "deja", deja: true });
    expect(await journal(id)).toHaveLength(1);
    const d = await lire(id);
    if (d.presentationId) presentations.push(d.presentationId);
    expect(await prisma.presentationEntreprise.count({ where: { apporteurId: app } })).toBe(1);
  });

  it("essai après contact : refusé, sans écriture ; trace en code fermé sans donnée personnelle", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    const maintenant = new Date("2026-12-21T10:45:00Z");
    expect((await moteur(maintenant).noterContact(contact(id, app))).ok).toBe(true);
    const d0 = await lire(id);
    if (d0.presentationId) presentations.push(d0.presentationId);
    const trace = vi.spyOn(prisma.teamMemberEvent, "create").mockResolvedValue({} as never);
    expect(await moteur(maintenant).noterEssai(essai(id, app))).toEqual({
      ok: false,
      code: "refus",
    });
    expect(await journal(id)).toHaveLength(1);
    expect((await lire(id)).appelProlongations).toBe(0);
    expect(trace).toHaveBeenCalledTimes(1);
    const data = (trace.mock.calls[0]![0] as { data: { action: string; details: object } }).data;
    expect(data.action).toBe("demande.appel_essai_refuse");
    expect(data.details).toEqual({ demandeId: id, code: "refus" });
  });

  it("contact sur une demande non prise : refus « non_prenable » avec trace en code fermé", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerDemande({ apporteurId: app, siren: s, siret: `${s}00011` });
    const trace = vi.spyOn(prisma.teamMemberEvent, "create").mockResolvedValue({} as never);
    expect(await moteur(new Date("2026-12-21T10:45:00Z")).noterContact(contact(id, app))).toEqual({
      ok: false,
      code: "non_prenable",
    });
    expect(await journal(id)).toHaveLength(0);
    expect(trace).toHaveBeenCalledTimes(1);
    const data = (trace.mock.calls[0]![0] as { data: { action: string; details: object } }).data;
    expect(data.action).toBe("demande.appel_contact_refuse");
    expect(data.details).toEqual({ demandeId: id, code: "non_prenable" });
  });

  it("la demande d'un AUTRE apporteur : même refus que pour une demande absente, pour les trois gestes, rien d'écrit", async () => {
    const proprio = await semerApporteur();
    const intrus = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(proprio, s, `${s}00011`);
    const s2 = nouveauSiren();
    const nonPrise = await semerDemande({ apporteurId: proprio, siren: s2, siret: `${s2}00011` });
    const maintenant = new Date("2026-12-21T10:45:00Z");
    const absent = randomUUID();
    const reponses = [
      await moteur(maintenant).prendre({ demandeId: nonPrise, apporteurId: intrus }),
      await moteur(maintenant).noterEssai(essai(id, intrus)),
      await moteur(maintenant).noterContact(contact(id, intrus)),
    ];
    const reponsesAbsent = [
      await moteur(maintenant).prendre({ demandeId: absent, apporteurId: intrus }),
      await moteur(maintenant).noterEssai(essai(absent, intrus)),
      await moteur(maintenant).noterContact(contact(absent, intrus)),
    ];
    expect(reponses).toEqual([
      { ok: false, code: "refus" },
      { ok: false, code: "refus" },
      { ok: false, code: "refus" },
    ]);
    expect(reponses).toEqual(reponsesAbsent);
    expect(JSON.stringify(reponses)).not.toMatch(new RegExp(`${proprio}|${intrus}`));
    expect(await journal(id)).toHaveLength(0);
    expect((await lire(id)).appelEtat).toBe("option");
    expect((await lire(nonPrise)).appelEtat).toBeNull();
  });

  it("prise : la traduction P2002 de l'index « une option par SIRET » rend « deja_prise » (SIREN vide, hors verrou SIREN)", async () => {
    const a1 = await semerApporteur();
    const a2 = await semerApporteur();
    const siret = `${nouveauSiren()}00011`;
    const d1 = await semerDemande({ apporteurId: a1, siren: null, siret });
    const d2 = await semerDemande({ apporteurId: a2, siren: null, siret });
    expect((await moteur(T0).prendre({ demandeId: d1, apporteurId: a1 })).ok).toBe(true);
    // Aucun contrôle d'occupation sans SIREN : seul l'index partiel arrête la seconde, et son erreur est traduite.
    expect(await moteur(T0).prendre({ demandeId: d2, apporteurId: a2 })).toEqual({
      ok: false,
      code: "deja_prise",
    });
    expect((await lire(d2)).appelEtat).toBeNull();
  });

  it("prise : à la prise, la fin de l'option est EXACTEMENT l'heure limite de garde (secondes comprises)", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const garde = new Date("2026-12-21T12:00:37.250Z");
    const id = await semerDemande({ apporteurId: app, siren: s, siret: `${s}00011`, garde });
    expect((await moteur(T0).prendre({ demandeId: id, apporteurId: app })).ok).toBe(true);
    const d = await lire(id);
    // Le 2e essai se mesure sur `gardeJusquAt` : tant que les deux sont égaux à la prise, le seuil est celui de l'option.
    expect(d.appelJusquAt!.getTime()).toBe(d.gardeJusquAt!.getTime());
    expect(d.appelJusquAt!.toISOString()).toBe(garde.toISOString());
  });

  // ─── contrôle de l'apporteur au contact et à l'essai (R2) ───

  async function contactApresChangement(
    changer: (app: string, siren: string) => Promise<void>,
    o: { sirenApporteur?: string | null } = {},
  ) {
    const s = nouveauSiren();
    const app = await semerApporteur(
      o.sirenApporteur === undefined ? {} : { siren: o.sirenApporteur },
    );
    const id = await semerOption(app, s, `${s}00011`);
    await changer(app, s);
    const r = await moteur(new Date("2026-12-21T10:45:00Z")).noterContact(contact(id, app));
    const d = await lire(id);
    if (d.presentationId) presentations.push(d.presentationId);
    return { r, d, app, id };
  }
  const sansPresentation = async (x: {
    r: unknown;
    d: Awaited<ReturnType<typeof lire>>;
    app: string;
    id: string;
  }) => {
    expect(x.r).toEqual({ ok: true, fait: "contact", deja: false });
    expect(x.d.appelEtat).toBe("contact");
    expect(x.d.presentationId).toBeNull();
    expect(x.d.affectation).toBe("a_trancher");
    expect(await journal(x.id)).toHaveLength(1);
    expect(await prisma.presentationEntreprise.count({ where: { apporteurId: x.app } })).toBe(0);
  };

  it("contact : apporteur résilié depuis la prise → journal gardé, aucune présentation, affectation à trancher", async () => {
    await sansPresentation(
      await contactApresChangement((app) =>
        prisma.apporteurReseau
          .update({ where: { id: app }, data: { statut: "resilie" } })
          .then(() => undefined),
      ),
    );
  });

  it("contact : apporteur avec un retrait ouvert, ou effacé → aucune présentation ; une remise dans le réseau rouvre", async () => {
    await sansPresentation(
      await contactApresChangement((app) =>
        prisma.apporteurReseauRetrait.create({ data: { apporteurId: app } }).then(() => undefined),
      ),
    );
    await sansPresentation(
      await contactApresChangement((app) =>
        prisma.apporteurReseau
          .update({ where: { id: app }, data: { effaceLe: new Date() } })
          .then(() => undefined),
      ),
    );
    const remis = await contactApresChangement((app) =>
      prisma.apporteurReseauRetrait
        .create({ data: { apporteurId: app, remisLe: new Date() } })
        .then(() => undefined),
    );
    expect(remis.d.affectation).toBe("gardee");
    expect(remis.d.presentationId).not.toBeNull();
  });

  it("contact : même SIREN que la demande → aucune présentation, affectation à trancher", async () => {
    const s = nouveauSiren();
    const app = await semerApporteur({ siren: s });
    const id = await semerOption(app, s, `${s}00011`);
    const r = await moteur(new Date("2026-12-21T10:45:00Z")).noterContact(contact(id, app));
    await sansPresentation({ r, d: await lire(id), app, id });
  });

  it("contact : un SIREN d'apporteur seulement devenu inactif (vide) ne bloque pas le contact d'un client déjà pris", async () => {
    const x = await contactApresChangement(async () => undefined, { sirenApporteur: null });
    expect(x.r).toEqual({ ok: true, fait: "contact", deja: false });
    expect(x.d.affectation).toBe("gardee");
    expect(x.d.presentationId).not.toBeNull();
  });

  it("essai : un apporteur résilié, en retrait ou de même SIREN ne prolonge rien ; un SIREN vide n'y change rien", async () => {
    const maintenant = new Date("2026-12-21T10:45:00Z");
    const resilie = await semerApporteur();
    const s1 = nouveauSiren();
    const i1 = await semerOption(resilie, s1, `${s1}00011`);
    await prisma.apporteurReseau.update({ where: { id: resilie }, data: { statut: "resilie" } });
    expect(await moteur(maintenant).noterEssai(essai(i1, resilie))).toEqual({
      ok: false,
      code: "non_prenable",
    });
    const retire = await semerApporteur();
    const s2 = nouveauSiren();
    const i2 = await semerOption(retire, s2, `${s2}00011`);
    await prisma.apporteurReseauRetrait.create({ data: { apporteurId: retire } });
    expect(await moteur(maintenant).noterEssai(essai(i2, retire))).toEqual({
      ok: false,
      code: "non_prenable",
    });
    const s3 = nouveauSiren();
    const memeSiren = await semerApporteur({ siren: s3 });
    const i3 = await semerOption(memeSiren, s3, `${s3}00011`);
    expect(await moteur(maintenant).noterEssai(essai(i3, memeSiren))).toEqual({
      ok: false,
      code: "non_prenable",
    });
    for (const i of [i1, i2, i3]) {
      expect(await journal(i)).toHaveLength(0);
      const d = await lire(i);
      expect(d.appelProlongations).toBe(0);
      expect(d.appelEtat).toBe("option");
    }
    const sansSiren = await semerApporteur({ siren: null });
    const s4 = nouveauSiren();
    const i4 = await semerOption(sansSiren, s4, `${s4}00011`);
    expect((await moteur(maintenant).noterEssai(essai(i4, sansSiren))).ok).toBe(true);
    expect((await lire(i4)).appelProlongations).toBe(1);
  });

  // ─────────────── PAUSE POSÉE APRÈS L'OFFRE ───────────────

  async function poserPause(memberId: string) {
    pages.push(memberId);
    await prisma.teamMemberReglage.create({
      data: {
        memberId,
        information: "pause",
        motif: "demande_collaborateur",
        depuisAt: T0,
        parId: TAG,
      },
    });
  }

  it("prise : la page est en pause depuis l'arrivée de l'offre → refusée, rien d'écrit, aucune trace de prolongation", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const memberId = randomUUID();
    const id = await semerDemande({ apporteurId: app, siren: s, siret: `${s}00011`, memberId });
    await poserPause(memberId);
    expect(await moteur(T0).prendre({ demandeId: id, apporteurId: app })).toEqual({
      ok: false,
      code: "non_prenable",
    });
    const d = await lire(id);
    expect(d).toMatchObject({
      appelEtat: null,
      appelPrisAt: null,
      appelJusquAt: null,
      appelProlongations: null,
    });
    expect(d.gardeJusquAt?.toISOString()).toBe(GARDE.toISOString());
    expect(await journal(id)).toHaveLength(0);
    // La reprise de la pause ne rouvre rien d'elle-même, mais la prise redevient possible tant que l'offre vit.
    await prisma.teamMemberReglage.update({ where: { memberId }, data: { information: "active" } });
    expect((await moteur(T0).prendre({ demandeId: id, apporteurId: app })).ok).toBe(true);
  });

  it("prise : une demande DÉJÀ prise avant la pause continue normalement (rejeu, essai, contact)", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const memberId = randomUUID();
    const id = await semerDemande({ apporteurId: app, siren: s, siret: `${s}00011`, memberId });
    expect((await moteur(T0).prendre({ demandeId: id, apporteurId: app })).ok).toBe(true);
    await poserPause(memberId);
    expect(
      await moteur(new Date(T0.getTime() + 60_000)).prendre({ demandeId: id, apporteurId: app }),
    ).toEqual({
      ok: true,
      fait: "pris",
      deja: true,
    });
    expect((await moteur(new Date("2026-12-21T10:45:00Z")).noterEssai(essai(id, app))).ok).toBe(
      true,
    );
    expect((await lire(id)).appelProlongations).toBe(1);
  });

  it("prise : à l'heure limite, la pause ne change rien (trop_tard comme avant)", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const memberId = randomUUID();
    const id = await semerDemande({ apporteurId: app, siren: s, siret: `${s}00011`, memberId });
    await poserPause(memberId);
    expect(await moteur(GARDE).prendre({ demandeId: id, apporteurId: app })).toEqual({
      ok: false,
      code: "trop_tard",
    });
  });

  // ─────────────── FORMULAIRE D'ESSAI RESTÉ OUVERT ───────────────

  it("essai : formulaire resté ouvert (écran 0, base 1) avec une heure ≤ limite de départ → « essai_trop_tot », rien d'écrit", async () => {
    const app = await semerApporteur();
    const s = nouveauSiren();
    const id = await semerOption(app, s, `${s}00011`);
    expect((await moteur(new Date("2026-12-21T10:45:00Z")).noterEssai(essai(id, app))).ok).toBe(
      true,
    );
    const avant = await lire(id);
    const lignesAvant = (await journal(id)).length;
    const tard = new Date(GARDE.getTime() + 5 * 60_000);
    for (const faitAt of [new Date("2026-12-21T10:50:00Z"), GARDE]) {
      expect(await moteur(tard).noterEssai(essai(id, app, { vues: 0, faitAt }))).toEqual({
        ok: false,
        code: "essai_trop_tot",
      });
    }
    const apres = await lire(id);
    expect(apres.appelProlongations).toBe(1);
    expect(apres.appelJusquAt?.toISOString()).toBe(avant.appelJusquAt?.toISOString());
    expect((await journal(id)).length).toBe(lignesAvant);
    // Heure après la limite mais écran toujours périmé : le vrai « conflit », sans rien écrire.
    expect(await moteur(tard).noterEssai(essai(id, app, { vues: 0, faitAt: tard }))).toEqual({
      ok: false,
      code: "conflit",
    });
    expect((await journal(id)).length).toBe(lignesAvant);
  });
});
