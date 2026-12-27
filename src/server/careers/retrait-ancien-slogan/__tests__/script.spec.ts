// @vitest-environment node
/**
 * Le script lui-même, exécuté avec un faux client Prisma : aucune connexion à une base.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { PHRASES } from "../plan";

const { base, ecritures } = vi.hoisted(() => ({
  base: { offres: [] as Record<string, unknown>[] },
  ecritures: {
    transaction: vi.fn(),
    updateMany: vi.fn(),
    create: vi.fn(),
    deconnexion: vi.fn(),
  },
}));

vi.mock("../../../../../prisma/generated/client", () => ({
  PrismaClient: class {
    jobOffer = { findMany: async () => base.offres, updateMany: ecritures.updateMany };
    contentGenAuditLog = { findMany: async () => [], create: ecritures.create };
    $transaction = ecritures.transaction;
    $disconnect = async () => ecritures.deconnexion();
  },
}));

const offres = (corps: (p: (typeof PHRASES)[number], i: number) => string) =>
  PHRASES.map((p, i) => ({
    id: `id-${i}`,
    slug: p.slug,
    bodyFr: corps(p, i),
    updatedAt: new Date("2026-08-13T08:00:00.000Z"),
    publishedAt: null,
    status: "published",
  }));

const argvInitial = process.argv;

async function lancer(...args: string[]): Promise<string> {
  const lignes: string[] = [];
  vi.spyOn(console, "log").mockImplementation((l: unknown) => void lignes.push(String(l)));
  process.argv = ["node", "script", ...args];
  vi.resetModules();
  await import("../../../../../scripts/carrieres/retrait-ancien-slogan-offres");
  await vi.waitFor(() => expect(ecritures.deconnexion).toHaveBeenCalled());
  return lignes.join("\n");
}

afterEach(() => {
  process.argv = argvInitial;
  process.exitCode = 0;
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("script de retrait : à blanc par défaut", () => {
  it.each([[[]], [["--dry-run"]]])("arguments %j : zéro écriture", async (args) => {
    base.offres = offres((p) => `<p>${p.avant}</p>`);
    const sortie = await lancer(...args);
    expect(sortie).toContain("a-ecrire=10 deja-fait=0 refus=0");
    expect(sortie).toContain("RIEN n'a été écrit");
    expect(ecritures.transaction).not.toHaveBeenCalled();
    expect(ecritures.updateMany).not.toHaveBeenCalled();
    expect(ecritures.create).not.toHaveBeenCalled();
  });

  it("déjà fait ou refus : affiche le texte lu en base, pas la liste figée", async () => {
    base.offres = offres((p, i) =>
      i === 0
        ? `<p>${p.apres}</p><p>Suite lue en base.</p>`
        : i === 1
          ? "<p>Axion-IA est un cabinet réécrit en console.</p>"
          : `<p>${p.avant}</p>`,
    );
    const sortie = await lancer();
    const bloc = (slug: string) => sortie.split(`### ${slug} : `)[1]!.split("\n### ")[0]!;

    const fait = bloc(PHRASES[0]!.slug);
    expect(fait).toMatch(/^deja-fait\n/);
    expect(fait).toContain("lu en base : « ");
    expect(fait).toContain("Suite lue en base.");
    expect(fait).not.toMatch(/^(avant|après) : /m);

    const refus = bloc(PHRASES[1]!.slug);
    expect(refus).toMatch(/^refus\n/);
    expect(refus).toContain("lu en base : « <p>Axion-IA est un cabinet réécrit en console.</p> »");
    expect(refus).not.toMatch(/^(avant|après) : /m);

    expect(bloc(PHRASES[2]!.slug)).toContain(`avant : ${PHRASES[2]!.avant}`);
    expect(ecritures.transaction).not.toHaveBeenCalled();
  });
});
