/**
 * Index des avenants d'apporteurs contre un VRAI Postgres (migration 20261219230000).
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/avenants-index-postgres.spec.ts
 *
 * Règles prouvées : une seule ligne EN COURS (propose, accepte) par apporteur ; une seule ligne `enregistre` par
 * apporteur ET par version cible ; l'avenant n° 1 enregistré n'empêche plus le n° 2 ; et `creerProposition` refuse
 * toujours, comme avant, une proposition à un apporteur qui a une ligne enregistrée (comportement inchangé).
 * Le test sème ses propres lignes (identifiants aléatoires) et les retire. Sans base jetable, il se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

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

const SHA = "a".repeat(64);

describe.skipIf(!jetable)("index des avenants sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let depot: typeof import("@/features/apporteurs-reseau/avenant/depot");
  const apporteurs: string[] = [];

  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    depot = await import("@/features/apporteurs-reseau/avenant/depot");
  });

  afterAll(async () => {
    if (apporteurs.length > 0)
      await prisma.apporteurAvenant.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.$disconnect();
  });

  function nouvelApporteur(): string {
    const id = randomUUID();
    apporteurs.push(id);
    return id;
  }

  async function ligne(apporteurId: string, numero: number, statut: string, versionCible: string) {
    return prisma.apporteurAvenant.create({
      data: {
        apporteurId,
        numero,
        versionCible,
        versionDepart: versionCible === "2.8" ? "2.6" : "2.8",
        texteAvenant: "modèle",
        texteAvenantSha256: SHA,
        texteContratSha256: SHA,
        statut,
        ...(statut === "enregistre" ? { enregistreAt: new Date() } : {}),
      },
    });
  }

  const codeDe = async (p: Promise<unknown>) => {
    try {
      await p;
      return "ok";
    } catch (err) {
      return (err as { code?: string }).code ?? "autre";
    }
  };

  it("l'ancien index n'existe plus, les deux nouveaux oui", async () => {
    const r = await prisma.$queryRaw<{ indexname: string }[]>`
      SELECT indexname FROM pg_indexes WHERE tablename = 'apporteur_avenants' ORDER BY indexname`;
    const noms = r.map((x) => x.indexname);
    expect(noms).toContain("apporteur_avenants_un_en_cours_uniq");
    expect(noms).toContain("apporteur_avenants_un_enregistre_par_version_uniq");
    expect(noms).not.toContain("apporteur_avenants_une_active_uniq");
  });

  it("avenant n° 1 enregistré : une ligne n° 2 en cours est admise par la base", async () => {
    const a = nouvelApporteur();
    await ligne(a, 1, "enregistre", "2.8");
    expect(await codeDe(ligne(a, 2, "propose", "2.11"))).toBe("ok");
  });

  it("deux lignes en cours pour un apporteur : refusé (propose + propose, propose + accepte)", async () => {
    const a = nouvelApporteur();
    await ligne(a, 1, "propose", "2.11");
    expect(await codeDe(ligne(a, 2, "propose", "2.11"))).toBe("P2002");
    expect(await codeDe(ligne(a, 3, "accepte", "2.8"))).toBe("P2002");
  });

  it("deux lignes enregistrées pour la même version cible : refusé ; deux versions différentes : admis", async () => {
    const a = nouvelApporteur();
    await ligne(a, 1, "enregistre", "2.8");
    expect(await codeDe(ligne(a, 2, "enregistre", "2.8"))).toBe("P2002");
    expect(await codeDe(ligne(a, 3, "enregistre", "2.11"))).toBe("ok");
  });

  it("lignes déclinées ou retirées : aucune limite", async () => {
    const a = nouvelApporteur();
    await ligne(a, 1, "decline", "2.8");
    await ligne(a, 2, "retire", "2.8");
    await ligne(a, 3, "retire", "2.8");
    expect(await codeDe(ligne(a, 4, "propose", "2.8"))).toBe("ok");
  });

  it("comportement du code inchangé : `creerProposition` refuse encore un apporteur dont l'avenant est enregistré", async () => {
    const a = nouvelApporteur();
    await ligne(a, 1, "enregistre", "2.8");
    await expect(
      depot.creerProposition({
        apporteurId: a,
        versionCible: "2.8",
        versionDepart: "2.6",
        texteAvenant: "modèle",
        texteAvenantSha256: SHA,
        texteContratSha256: SHA,
      }),
    ).rejects.toMatchObject({ code: "deja_actif" });
    expect(await prisma.apporteurAvenant.count({ where: { apporteurId: a } })).toBe(1);
  });

  it("comportement du code inchangé : deux propositions simultanées, une seule ligne", async () => {
    const a = nouvelApporteur();
    const entree = {
      apporteurId: a,
      versionCible: "2.8",
      versionDepart: "2.6",
      texteAvenant: "modèle",
      texteAvenantSha256: SHA,
      texteContratSha256: SHA,
    };
    const r = await Promise.allSettled([
      depot.creerProposition(entree),
      depot.creerProposition(entree),
      depot.creerProposition(entree),
    ]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    for (const x of r)
      if (x.status === "rejected") expect(x.reason).toMatchObject({ code: "deja_actif" });
    expect(await prisma.apporteurAvenant.count({ where: { apporteurId: a } })).toBe(1);
  });
});
