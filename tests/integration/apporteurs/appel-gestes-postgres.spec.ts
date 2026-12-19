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
  }) {
    const id = randomUUID();
    demandes.push(id);
    await prisma.teamMemberDemande.create({
      data: {
        id,
        submissionId: randomUUID(),
        memberId: randomUUID(),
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
      appels += 1;
      if (appels === 1)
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
});
