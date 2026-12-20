/**
 * Avenant n° 2 contre un VRAI Postgres : passage 2.6 → 2.8 (avenant n° 1) → 2.11 (avenant n° 2), acceptation
 * concurrente (deux onglets) sans double effet, et lectures « ligne en cours d'abord » / « toutes les pièces ».
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/avenant-2-11-parcours-postgres.spec.ts
 *
 * L'interrupteur du contrat 2.11 est simulé allumé (`contrat2_11Actif`) ; R2, le rendu PDF et la lecture du lien sont
 * remplacés (le sujet est la base). Lignes semées avec des identifiants aléatoires, retirées à la fin. Sans base
 * jetable, le test se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ allume: true, dossier: null as Record<string, unknown> | null }));

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/contrat-v2-11", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/apporteurs-reseau/contrat-v2-11")>()),
  contrat2_11Actif: () => h.allume,
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => h.dossier,
}));
vi.mock("@/features/apporteurs-reseau/avenant/acceptation-pdf", () => ({
  rendreAvenantPdf: async () => Buffer.from("PDF"),
}));
vi.mock("@/features/apporteurs-reseau/avenant/pieces", () => ({
  poserContratAccepte: async () => undefined,
}));
vi.mock("@/lib/r2-storage", () => ({
  uploadToR2: async () => ({ key: "cle", etag: null, sizeBytes: 3 }),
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

describe.skipIf(!jetable)("avenant n° 2 sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let depot: typeof import("@/features/apporteurs-reseau/avenant/depot");
  let acceptation: typeof import("@/features/apporteurs-reseau/avenant/acceptation");
  let cible: typeof import("@/features/apporteurs-reseau/avenant/cible");
  let texte1: typeof import("@/features/apporteurs-reseau/avenant/console-texte");
  let texte2: typeof import("@/features/apporteurs-reseau/avenant/texte-avenant-2-11");
  const A = randomUUID();
  const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    depot = await import("@/features/apporteurs-reseau/avenant/depot");
    acceptation = await import("@/features/apporteurs-reseau/avenant/acceptation");
    cible = await import("@/features/apporteurs-reseau/avenant/cible");
    texte1 = await import("@/features/apporteurs-reseau/avenant/console-texte");
    texte2 = await import("@/features/apporteurs-reseau/avenant/texte-avenant-2-11");
    h.dossier = {
      id: A,
      statut: "signe",
      prenom: "Camille",
      nom: "Essai",
      statutJuridique: "micro_entrepreneur",
      siren: "552100554",
      adresse: "1 rue de l'Essai, 38000 Grenoble",
      signeParSocieteAt: new Date("2026-06-01T10:00:00Z"),
      contratSigneSha256: "c".repeat(64),
    };
  });

  afterAll(async () => {
    await prisma.apporteurAvenant.deleteMany({ where: { apporteurId: A } });
    await prisma.$disconnect();
  });

  const accepter = (cases: string[], empreinteLue: string) =>
    acceptation.deciderAvenant({
      apporteurId: A,
      jeton: JETON,
      decision: "accepte",
      cases,
      ipHash: "ip-hachee",
      userAgent: "Mozilla/5.0 Firefox/130.0",
      empreinteLue,
    });

  const enVigueur = async () => {
    const m = await depot.lireAvenantsEnregistres([A]);
    return cible.versionEnVigueur("2.6", m.get(A) ?? null, new Date());
  };

  it("2.6 : avenant n° 1 proposé, accepté, enregistré → en vigueur 2.8", async () => {
    expect(cible.avenantPourVersion(await enVigueur(), true)).toEqual(cible.AVENANT_N1);
    const n1 = await depot.creerProposition({
      apporteurId: A,
      versionCible: "2.8",
      versionDepart: "2.6",
      texteAvenant: texte1.TEXTE_AVENANT_2_8,
      texteAvenantSha256: texte1.TEXTE_AVENANT_SHA256,
      texteContratSha256: texte1.TEXTE_CONTRAT_SHA256,
    });
    expect(
      await accepter(
        ["avenant_lu_moins_favorable", "avenant_accepte_2_8"],
        texte1.TEXTE_AVENANT_SHA256,
      ),
    ).toEqual({ ok: true, statut: "accepte" });
    await depot.changerStatut(n1.id, "enregistre", {
      enregistreAt: new Date(Date.now() - 2 * 24 * 3600 * 1000),
    });
    expect(await enVigueur()).toBe("2.8");
  });

  it("en vigueur 2.8 : l'avenant n° 2 se propose malgré le n° 1 enregistré (nouvel index)", async () => {
    const a = cible.avenantPourVersion(await enVigueur(), true);
    expect(a).toEqual(cible.AVENANT_N2);
    const n2 = await depot.creerProposition({
      apporteurId: A,
      versionCible: "2.11",
      versionDepart: "2.8",
      texteAvenant: texte2.TEXTE_AVENANT_2_11,
      texteAvenantSha256: texte2.TEXTE_AVENANT_2_11_SHA256,
      texteContratSha256: texte2.TEXTE_CONTRAT_2_11_SHA256,
    });
    expect(n2.numero).toBe(2);
    // La ligne EN COURS d'abord, jamais « la première trouvée ».
    expect((await depot.avenantActif(A))?.id).toBe(n2.id);
    // Une seconde proposition (deux clics en console) : refusée.
    await expect(
      depot.creerProposition({
        apporteurId: A,
        versionCible: "2.11",
        versionDepart: "2.8",
        texteAvenant: texte2.TEXTE_AVENANT_2_11,
        texteAvenantSha256: texte2.TEXTE_AVENANT_2_11_SHA256,
        texteContratSha256: texte2.TEXTE_CONTRAT_2_11_SHA256,
      }),
    ).rejects.toMatchObject({ code: "deja_actif" });
  });

  it("deux onglets acceptent en même temps : une seule acceptation écrite, les deux voient « accepté »", async () => {
    const cases = ["resume_lu", "avenant_accepte", "article_14_accepte"];
    const r = await Promise.all([
      accepter(cases, texte2.TEXTE_AVENANT_2_11_SHA256),
      accepter(cases, texte2.TEXTE_AVENANT_2_11_SHA256),
      accepter(cases, texte2.TEXTE_AVENANT_2_11_SHA256),
    ]);
    for (const x of r) expect(x).toEqual({ ok: true, statut: "accepte" });
    const lignes = await prisma.apporteurAvenant.findMany({
      where: { apporteurId: A, versionCible: "2.11" },
    });
    expect(lignes).toHaveLength(1);
    expect(lignes[0]?.statut).toBe("accepte");
    const preuve = lignes[0]?.preuve as { cases: string[]; casesDetail: { cochee: boolean }[] };
    expect(preuve.cases).toEqual(cases);
    expect(preuve.casesDetail.map((c) => c.cochee)).toEqual([true, true, true, false]);
    expect(lignes[0]?.pdfCle).toMatch(/\/avenant-2\.11-/);
  });

  it("enregistrement du n° 2 : deux avenants enregistrés, en vigueur 2.11, plus rien à proposer", async () => {
    const n2 = await depot.avenantEnCours(A);
    expect(n2?.versionCible).toBe("2.11");
    await depot.changerStatut(n2?.id as string, "enregistre");
    const acceptes = await depot.avenantsAcceptes(A);
    expect(acceptes.map((l) => [l.versionCible, l.statut])).toEqual([
      ["2.8", "enregistre"],
      ["2.11", "enregistre"],
    ]);
    expect(await enVigueur()).toBe("2.11");
    expect(cible.avenantPourVersion(await enVigueur(), true)).toBeNull();
    // Le n° 1 et ses pièces restent : aucune ligne n'est écrasée.
    expect(acceptes[0]?.pdfCle).toMatch(/\/avenant-2\.8-/);
    // Un second n° 2 enregistré : refusé par la base.
    await expect(
      prisma.apporteurAvenant.create({
        data: {
          apporteurId: A,
          numero: 9,
          versionCible: "2.11",
          versionDepart: "2.8",
          texteAvenant: "x",
          texteAvenantSha256: "a".repeat(64),
          texteContratSha256: "a".repeat(64),
          statut: "enregistre",
          enregistreAt: new Date(),
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
  });
});
