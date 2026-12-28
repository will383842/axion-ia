/**
 * Prime payée sur la facture de la personne (lot 4-F1), contre un vrai Postgres. Données et montants INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/factures-recues-postgres.spec.ts
 *
 * Sème ses propres lignes. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: "super_admin" } }) }));
vi.mock("@/lib/r2-storage", async (original) => ({
  ...(await original<typeof import("@/lib/r2-storage")>()),
  isR2Configured: () => true,
  uploadToR2: vi.fn(async () => ({ key: "k", etag: null, sizeBytes: 1 })),
}));
vi.mock("@/server/pieces/depot-controle", async (original) => ({
  ...(await original<typeof import("@/server/pieces/depot-controle")>()),
  chiffrerPieceAuRepos: (o: Uint8Array) => Buffer.from(o),
  controlerPiece: async (nomFichier: string, octets: Uint8Array) => ({
    ok: true,
    typeMime: "application/pdf",
    taille: octets.length,
    sha256: (await import("node:crypto")).createHash("sha256").update(octets).digest("hex"),
    octets,
    nomFichier,
  }),
}));
const confirmation = vi.fn(async (_e: unknown) => ({ enqueued: true }));
vi.mock("@/features/apporteurs-reseau/envois", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/envois")>()),
  envoyerConfirmationVirement: (e: unknown) => confirmation(e),
}));
vi.mock("@/features/apporteurs-reseau/envoi-argent", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/envoi-argent")>()),
  signalerSiNonParti: vi.fn(),
}));

const ajustement = vi.fn();
vi.mock("@/features/apporteurs-reseau/avoir-client", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/avoir-client")>()),
  prevenirAjustement: (e: unknown) => ajustement(e),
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

const MOTIF = "la facture à établir par l'apporteur";

describe.skipIf(!jetable)("factures reçues sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let service: typeof import("@/features/apporteurs-reseau/facture-recue");
  let facturation: typeof import("@/features/apporteurs-reseau/facturation");
  let primesConsole: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  const challengeId = randomUUID();
  const personnes: string[] = [];
  const maintenant = new Date("2027-01-20T10:00:00Z");
  const cases = ["personne", "societe", "numero_date", "objet", "montants", "paiement"];

  beforeAll(async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIMES_ENABLED", "true");
    vi.stubEnv("APPORTEUR_PRIMES_SUR_FACTURE_ENABLED", "true");
    ({ prisma } = await import("@/lib/prisma"));
    service = await import("@/features/apporteurs-reseau/facture-recue");
    facturation = await import("@/features/apporteurs-reseau/facturation");
    primesConsole = await import("@/features/apporteurs-reseau/actions-primes-console");
    await prisma.challengeApporteur.create({
      data: {
        id: challengeId,
        titre: "Challenge d'essai",
        debutLe: new Date("2026-12-01"),
        finLe: new Date("2026-12-31"),
        paiementJusquAu: new Date("2027-03-31"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 2,
        primeHtCents: 7_000,
        reglement:
          "Versée au plus tard 30 jours après le paiement intégral de la deuxième Journée.",
        statut: "publie",
        publieAt: new Date("2026-12-01"),
      },
    });
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!prisma) return;
    // Pièces et primes ne se suppriment pas (déclencheurs) : levés pour ce seul ménage d'essai.
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      await tx.apporteurFactureRecue.deleteMany({ where: { apporteurId: { in: personnes } } });
      await tx.pieceAutofactureApporteur.deleteMany({ where: { apporteurId: { in: personnes } } });
      await tx.challengePrime.deleteMany({ where: { challengeId } });
      await tx.challengeApporteur.deleteMany({ where: { id: challengeId } });
      await tx.commissionApporteur.deleteMany({ where: { apporteurId: { in: personnes } } });
      // Les numéros réservés restent réservés pour toujours en production : libérés pour ce seul essai.
      for (const id of personnes)
        await tx.$executeRaw`DELETE FROM "apporteur_numeros_reserves" WHERE "apporteur_id" = ${id}::uuid`;
    });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: personnes } } });
    await prisma.$disconnect();
  });

  async function personne(regimeTva: "franchise_293b" | "assujetti" = "franchise_293b") {
    const id = randomUUID();
    personnes.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: "Alex",
        nom: "Essai",
        email: `${id}@exemple.invalid`,
        emailHash: id,
        statut: "signe",
        siren: "000000000",
        regimeTva,
      },
    });
    return id;
  }

  /** `sansPrime` : une seconde ligne (un complément) sans prime distincte, la base n'en admet qu'une par période. */
  async function prime(
    apporteurId: string,
    statut: "due" | "en_attente_vigilance" = "due",
    sansPrime = false,
  ) {
    const primeId = randomUUID();
    const c = await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: primeId,
        activite: "prime_challenge",
        palier: `challenge:${challengeId}`,
        factureHtCents: 0,
        montantCents: 7_000,
        statut,
        regleAppliquee: "prime_challenge",
        autofactureAttenteMotif: MOTIF,
      },
    });
    if (sansPrime) return { commissionId: c.id, primeId };
    await prisma.challengePrime.create({
      data: {
        id: primeId,
        challengeId,
        apporteurId,
        statut: "validee",
        atteintLe: new Date("2027-01-02T10:00:00Z"),
        nbJournees: 2,
        preuves: [],
        commissionId: c.id,
      },
    });
    return { commissionId: c.id, primeId };
  }

  function saisir(
    apporteurId: string,
    commissionId: string,
    numero: string,
    tvaCents = 0,
    adminId = "adm-1",
  ) {
    return service.enregistrerFacture({
      apporteurId,
      commissionIds: [commissionId],
      saisie: {
        numero,
        dateFacture: "2027-01-10",
        recueLe: "2027-01-11",
        totalHtCents: 7_000,
        totalTvaCents: tvaCents,
        totalTtcCents: 7_000 + tvaCents,
      },
      fichier: { nom: "f.pdf", octets: Buffer.from(`%PDF- ${numero} ${apporteurId}`) },
      adminId,
      maintenant,
      alerterAntivirusIndisponible: () => {},
    });
  }

  const conforme = (id: string) =>
    service.declarerConforme({ id, cases, adminId: "adm-1", maintenant });

  async function jusquaConforme(regime: "franchise_293b" | "assujetti" = "franchise_293b") {
    const a = await personne(regime);
    const p = await prime(a);
    const r = await saisir(a, p.commissionId, "F-1", regime === "assujetti" ? 1_400 : 0);
    if (!r.ok) throw new Error(r.message);
    const c = await conforme(r.id);
    if (!c.ok) throw new Error(c.message);
    const ligne = await prisma.commissionApporteur.findUniqueOrThrow({
      where: { id: p.commissionId },
    });
    return { a, ...p, factureId: r.id, reference: ligne.autofactureNumero! };
  }

  it.each([
    ["franchise_293b", 7_000],
    ["assujetti", 8_400],
  ] as const)("parcours entier (%s) : versée, la prime reste validée", async (regime, vire) => {
    const x = await jusquaConforme(regime);
    expect(x.reference).toMatch(/^AXI-FRA-2027-\d{4}$/);
    const liste = (await facturation.lireVirementsAFaire()).find((v) => v.numero === x.reference)!;
    expect(liste.totalCents).toBe(vire);
    expect(liste.numeroPersonne).toBe("F-1");
    confirmation.mockClear();
    const r = await facturation.marquerVerse(x.a, maintenant, x.reference);
    expect(r).toMatchObject({ ok: true, totalCents: vire });
    const ligne = await prisma.commissionApporteur.findUniqueOrThrow({
      where: { id: x.commissionId },
    });
    expect(ligne.statut).toBe("versee");
    const p = await prisma.challengePrime.findUniqueOrThrow({ where: { id: x.primeId } });
    expect(p.statut).toBe("validee");
    const { lignesDas2Apporteurs } = await import("@/features/apporteurs-reseau/commissions");
    const das2 = (await lignesDas2Apporteurs(2027)).map((l) => l.totalCents);
    expect(das2).toContain(vire);
  });

  it("effacement : une facture refusée est vidée, une conforme est gardée", async () => {
    const x = await jusquaConforme();
    const p2 = await prime(x.a, "due", true);
    const r = await saisir(x.a, p2.commissionId, "E-1");
    if (!r.ok) throw new Error(r.message);
    await service.refuserFacture({ id: r.id, motifCode: "autre", motif: "x", adminId: "adm-1" });
    // La même requête que l'effacement d'une personne.
    await prisma.apporteurFactureRecue.updateMany({
      where: { apporteurId: x.a, statut: { in: ["a_controler", "refusee"] } },
      data: { cleR2: null, motif: null },
    });
    const lues = await prisma.apporteurFactureRecue.findMany({ where: { apporteurId: x.a } });
    expect(lues.find((f) => f.id === r.id)).toMatchObject({ cleR2: null, motif: null });
    expect(lues.find((f) => f.id === x.factureId)!.cleR2).not.toBeNull();
  });

  it("effacement réel : « conforme » refusé sur une facture sans fichier, commission inchangée", async () => {
    const { eraseReseauApporteurForEmail } = await import("@/lib/rgpd-erase");
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    const a = await personne();
    const email = `${a}@exemple.invalid`;
    await prisma.apporteurReseau.update({
      where: { id: a },
      data: { emailHash: hashEmailForLookup(email)! },
    });
    const p = await prime(a);
    const s = await saisir(a, p.commissionId, "Z-1");
    if (!s.ok) throw new Error(s.message);
    await eraseReseauApporteurForEmail(email);
    const f = await prisma.apporteurFactureRecue.findUniqueOrThrow({ where: { id: s.id } });
    expect(f.cleR2).toBeNull();
    expect(await conforme(s.id)).toEqual({ ok: false, message: service.SANS_FICHIER });
    const l = await prisma.commissionApporteur.findUniqueOrThrow({ where: { id: p.commissionId } });
    expect(l).toMatchObject({ statut: "due", autofactureNumero: null });
    const lue = (await service.lireFacturesRecues()).find((x) => x.id === s.id);
    expect(lue?.fichierPresent).toBe(false);
  });

  it("fichiers sans ligne : notés au journal, repris par l'effacement", async () => {
    const { eraseReseauApporteurForEmail } = await import("@/lib/rgpd-erase");
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    const a = await personne();
    const email = `${a}@exemple.invalid`;
    await prisma.apporteurReseau.update({
      where: { id: a },
      data: { emailHash: hashEmailForLookup(email)! },
    });
    const p = await prime(a);
    // Le journal exige un administrateur existant.
    const admin = await prisma.adminUser.create({
      data: { name: "Essai", email: `${randomUUID()}@exemple.invalid`, passwordHash: "x" },
    });
    // Les trois dépôts s'attendent : sans cela, une saisie déjà validée arrête les autres avant leur dépôt.
    const { uploadToR2 } = await import("@/lib/r2-storage");
    let deposes = 0;
    let ouvrir = () => {};
    const tousDeposes = new Promise<void>((r) => (ouvrir = r));
    const depot = async () => {
      if (++deposes === 3) ouvrir();
      await tousDeposes;
      return { key: "k", etag: null, sizeBytes: 1 };
    };
    for (let i = 0; i < 3; i++) vi.mocked(uploadToR2).mockImplementationOnce(depot as never);
    const trois = await Promise.all(
      ["W-1", "W-1", "W-1"].map((n) => saisir(a, p.commissionId, n, 0, admin.id)),
    );
    expect(trois.filter((s) => s.ok)).toHaveLength(1);
    // Les deux refusées ont déposé un fichier (course) : chacun est noté.
    const notes = await prisma.activityLog.findMany({
      where: { action: "prime.facture_fichier_sans_ligne", targetId: a },
    });
    expect(notes).toHaveLength(2);
    await eraseReseauApporteurForEmail(email);
    const aSupprimer = await prisma.activityLog.findFirstOrThrow({
      where: { action: "prime.facture_fichiers_a_supprimer", targetId: a },
    });
    expect((aSupprimer.changes as { fichiers: string[] }).fichiers).toHaveLength(3);
  });

  it("espace, relevé et gel : échéance de la facture et numéro de la personne", async () => {
    const x = await jusquaConforme();
    const { lireEspaceCommissions } =
      await import("@/features/apporteurs-reseau/espace-commissions");
    const espace = await lireEspaceCommissions(
      { id: x.a, regimeTva: "franchise_293b" },
      maintenant,
    );
    const v = espace.virements[0]!;
    // Reçue le 11/01, acceptée le 20/01 : échéance au 10/02, pas 30 jours après l'acceptation.
    expect(v).toMatchObject({ numero: "F-1", factureRecue: true });
    expect(v.echeanceLe.toISOString().slice(0, 10)).toBe("2027-02-10");
    // Datée du 10/01 par la personne, acceptée le 20/01.
    expect(v.factureLe.toISOString().slice(0, 10)).toBe("2027-01-10");
    expect(JSON.stringify(espace)).not.toContain("AXI-FRA");

    const { lireEntreeReleve } =
      await import("@/features/apporteurs-reseau/releve-mensuel/lecture");
    const { calculerReleve } = await import("@/features/apporteurs-reseau/releve-mensuel/calcul");
    const { contenu } = calculerReleve(
      await lireEntreeReleve(x.a, "2027-01", new Date("2027-02-02T10:00:00Z")),
    );
    expect(contenu.facturees.lignes[0]).toMatchObject({
      pieceNumero: "F-1",
      statut: { code: "facturee", echeanceLe: "2027-02-10" },
    });
    expect(contenu.report.facturesNonVirees[0]).toMatchObject({
      pieceNumero: "F-1",
      echeanceLe: "2027-02-10",
      recue: true,
    });
    expect(JSON.stringify(contenu)).not.toContain("AXI-FRA");
    // Factures illisibles : pas de relevé faux, la préparation échoue.
    const { lireEcheancesRecues } =
      await import("@/features/apporteurs-reseau/facture-recue-lecture");
    // Vraie panne (table renommée un instant) : un espion casserait les lectures suivantes de Prisma.
    await prisma.$executeRaw`ALTER TABLE "apporteur_factures_recues" RENAME TO "afr_panne"`;
    try {
      expect((await lireEcheancesRecues([x.reference])).size).toBe(0);
      await expect(
        lireEntreeReleve(x.a, "2027-01", new Date("2027-02-02T10:00:00Z")),
      ).rejects.toThrow();
    } finally {
      await prisma.$executeRaw`ALTER TABLE "afr_panne" RENAME TO "apporteur_factures_recues"`;
    }

    const { etatGelDesLignes } = await import("@/features/apporteurs-reseau/gel-virements-regles");
    const gel = etatGelDesLignes(
      { statut: "en_attente" } as never,
      [{ emissionAt: maintenant, echeanceFigee: v.echeanceLe }],
      maintenant,
    );
    expect(JSON.stringify(gel)).toContain("2027-02-10");
  });

  it("numéro : mêmes espaces et casse refusés, autre personne et renvoi après refus acceptés", async () => {
    const a = await personne();
    const b = await personne();
    const [p1, p2, p3] = [await prime(a), await prime(a, "due", true), await prime(b)];
    const r1 = await saisir(a, p1.commissionId, "F 9");
    expect(r1.ok).toBe(true);
    expect((await saisir(a, p2.commissionId, "f9")).ok).toBe(false);
    expect((await saisir(b, p3.commissionId, "F9")).ok).toBe(true);
    if (!r1.ok) return;
    expect(
      (await service.refuserFacture({ id: r1.id, motifCode: "tva", motif: "", adminId: "adm-1" }))
        .ok,
    ).toBe(true);
    expect((await saisir(a, p2.commissionId, "F9")).ok).toBe(true);
  });

  it("deux saisies, deux « conforme », deux virements ensemble : un seul effet", async () => {
    const a = await personne();
    const p = await prime(a);
    const saisies = await Promise.all([
      saisir(a, p.commissionId, "S-1"),
      saisir(a, p.commissionId, "S-2"),
    ]);
    expect(saisies.filter((s) => s.ok)).toHaveLength(1);
    const id = saisies.flatMap((s) => (s.ok ? [s.id] : []))[0]!;
    const deux = await Promise.all([conforme(id), conforme(id)]);
    expect(deux.filter((s) => s.ok)).toHaveLength(1);
    const ligne = await prisma.commissionApporteur.findUniqueOrThrow({
      where: { id: p.commissionId },
    });
    const virements = await Promise.allSettled([
      facturation.marquerVerse(a, maintenant, ligne.autofactureNumero!),
      facturation.marquerVerse(a, maintenant, ligne.autofactureNumero!),
    ]);
    expect(virements.filter((v) => v.status === "fulfilled" && v.value.ok)).toHaveLength(1);
  });

  it("« conforme » contre « confirmer la reprise » : cohérent, aucun avoir de notre série", async () => {
    for (let i = 0; i < 6; i++) {
      const a = await personne();
      const p = await prime(a);
      const s = await saisir(a, p.commissionId, `R-${i}`);
      if (!s.ok) throw new Error(s.message);
      await prisma.challengePrime.update({
        where: { id: p.primeId },
        data: { statut: "a_reprendre" },
      });
      await Promise.all([
        conforme(s.id),
        primesConsole.confirmerReprisePrime(p.primeId, "essai de reprise"),
      ]);
      const lignes = await prisma.commissionApporteur.findMany({ where: { apporteurId: a } });
      expect(lignes).toHaveLength(1);
      expect(lignes[0]!.avoirNumero).toBeNull();
      const f = await prisma.apporteurFactureRecue.findUniqueOrThrow({ where: { id: s.id } });
      if (lignes[0]!.statut === "annulee") {
        expect(lignes[0]!.autofactureNumero).toBeNull();
        expect(["a_controler", "retiree"]).toContain(f.statut);
      }
    }
  });

  it("reprise d'une facture acceptée non virée : facture retirée, commission annulée", async () => {
    const x = await jusquaConforme();
    await prisma.challengePrime.update({
      where: { id: x.primeId },
      data: { statut: "a_reprendre" },
    });
    const avant = await prisma.apporteurFactureRecue.findUniqueOrThrow({
      where: { id: x.factureId },
    });
    // Code de retour propre à ce cas, et aucun e-mail.
    confirmation.mockClear();
    ajustement.mockClear();
    expect(await primesConsole.confirmerReprisePrime(x.primeId, "essai")).toEqual({
      ok: true,
      factureRetiree: true,
    });
    expect(ajustement).not.toHaveBeenCalled();
    expect(confirmation).not.toHaveBeenCalled();
    const f = await prisma.apporteurFactureRecue.findUniqueOrThrow({ where: { id: x.factureId } });
    // Le retrait s'écrit à part : l'acceptation reste lisible.
    expect(f).toMatchObject({
      statut: "retiree",
      retireePar: "adm-1",
      decideePar: avant.decideePar,
      decideeAt: avant.decideeAt,
    });
    const l = await prisma.commissionApporteur.findUniqueOrThrow({ where: { id: x.commissionId } });
    expect(l).toMatchObject({ statut: "annulee", autofactureNumero: null, avoirNumero: null });
  });

  it("« conforme » : montant changé ou ligne suspendue refusés ; échéance lue dans les virements", async () => {
    const a = await personne();
    const p = await prime(a);
    const s = await saisir(a, p.commissionId, "M-1");
    if (!s.ok) throw new Error(s.message);
    const changer = (data: { montantCents?: number; litigeDepuis?: Date | null }) =>
      prisma.commissionApporteur.update({ where: { id: p.commissionId }, data });
    await changer({ montantCents: 6_900 });
    expect(await conforme(s.id)).toMatchObject({ ok: false });
    await changer({ montantCents: 7_000, litigeDepuis: maintenant });
    expect(await conforme(s.id)).toMatchObject({ ok: false });
    const l = await changer({ litigeDepuis: null });
    expect(l.autofactureNumero).toBeNull();
    expect(await conforme(s.id)).toMatchObject({ ok: true });
    const v = (await facturation.lireVirementsAFaire()).find((x) => x.apporteurId === a);
    expect(v?.echeanceFigee?.toISOString().slice(0, 10)).toBe("2027-02-10");
  });

  it("fraude après virement : refus, aucune ligne créée", async () => {
    const x = await jusquaConforme();
    await facturation.marquerVerse(x.a, maintenant, x.reference);
    const r = await primesConsole.reprendrePrimePourFraude(x.primeId, "essai de fraude");
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("la direction") });
    expect(await prisma.commissionApporteur.count({ where: { apporteurId: x.a } })).toBe(1);
  });

  it("vigilance : « conforme » refusé puis accepté", async () => {
    const a = await personne();
    const p = await prime(a, "en_attente_vigilance");
    const s = await saisir(a, p.commissionId, "V-1");
    if (!s.ok) throw new Error(s.message);
    expect(await conforme(s.id)).toMatchObject({ ok: false });
    await prisma.commissionApporteur.update({
      where: { id: p.commissionId },
      data: { statut: "due" },
    });
    expect(await conforme(s.id)).toMatchObject({ ok: true });
  });

  it("« Virement fait » sans numéro ne prend jamais une facture reçue", async () => {
    const x = await jusquaConforme();
    const r = await facturation.marquerVerse(x.a, maintenant);
    expect(r.ok).toBe(false);
    const l = await prisma.commissionApporteur.findUniqueOrThrow({ where: { id: x.commissionId } });
    expect(l.statut).toBe("due");
  });

  it("rôles et réglage éteint : actions refusées, virement d'une facture acceptée possible", async () => {
    const x = await jusquaConforme();
    vi.stubEnv("APPORTEUR_PRIMES_SUR_FACTURE_ENABLED", "false");
    const actions = await import("@/features/apporteurs-reseau/actions-facture-recue");
    const fd = new FormData();
    fd.set("confirmer", "oui");
    fd.set("id", x.factureId);
    expect((await actions.declarerConformeAction({ etat: "initial" }, fd)).etat).toBe("erreur");
    expect((await facturation.marquerVerse(x.a, maintenant, x.reference)).ok).toBe(true);
    vi.stubEnv("APPORTEUR_PRIMES_SUR_FACTURE_ENABLED", "true");
  });
});
