/**
 * Le workflow peut copier le script neuf sur un worker dont l'image porte un ancien `ecriture.ts` :
 * le script réel est lancé ici avec un module sans `VERSION_ECRITURE`, base simulée.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { ACTION_RESTAURATION, ACTION_RETRAIT } from "./plan";

const A = "3c8b1e86-4407-4edd-8718-709e3754127e";
const SHA = "1".repeat(64);

async function lancer(args: string[], sansVersion: boolean, journal: object[] = []) {
  vi.resetModules();
  const appels: string[] = [];
  let fini: () => void;
  const fin = new Promise<void>((r) => (fini = r));
  const table = (nom: string) =>
    new Proxy(
      {},
      {
        get: (_c, methode: string) => async (q?: { where?: { action?: { in: string[] } } }) => {
          appels.push(`${nom}.${methode}`);
          const actions = q?.where?.action?.in;
          if (nom !== "contentGenAuditLog" || !actions) return [];
          return journal.filter((l) => actions.includes((l as { action: string }).action));
        },
      },
    );
  vi.doMock("../../../../prisma/generated/client", () => ({
    Prisma: { DbNull: null },
    PrismaClient: class {
      constructor() {
        return new Proxy(
          {},
          {
            get: (c, nom: string) => {
              if (nom === "$disconnect") return async () => fini();
              // La relance relit (sans écrire) les contenus déjà restaurés.
              if (nom === "$transaction")
                return async (f: (tx: unknown) => unknown) =>
                  f({ articleTranslation: { findUnique: async () => null } });
              return table(nom);
            },
          },
        );
      }
    },
  }));
  if (sansVersion)
    vi.doMock("./ecriture", async (original) => {
      const reel = await original<typeof import("./ecriture")>();
      // Un ancien module : les fonctions existent, la constante non.
      return { ...reel, VERSION_ECRITURE: undefined };
    });
  else vi.doUnmock("./ecriture");
  const sorties: string[] = [];
  const noter = (x: unknown) => void sorties.push(String(x));
  vi.spyOn(console, "log").mockImplementation(noter);
  vi.spyOn(console, "error").mockImplementation(noter);
  const argv = process.argv;
  process.argv = ["node", "script", ...args];
  process.exitCode = 0;
  try {
    await import("../../../../scripts/content-gen/retrait-mentions-financement");
    await fin;
    return { appels, sortie: sorties.join("\n"), code: process.exitCode };
  } finally {
    process.argv = argv;
    process.exitCode = 0;
  }
}

afterEach(() => void vi.restoreAllMocks());

describe("script avec un ecriture.ts sans VERSION_ECRITURE", () => {
  it.each([
    ["apply", ["--apply", `--plan-sha=${SHA}`]],
    ["restore", ["--restore"]],
    ["restore-dernier", ["--restore-dernier", `--plan-sha=${SHA}`]],
  ])("--%s : refusé avant tout accès à la base", async (_mode, args) => {
    const r = await lancer([...args, `--only=${A}`], true);
    expect(r.code).toBe(1);
    expect(r.sortie).toMatch(/ecriture\.ts.*ancien.*Rien n'a été lu ni écrit/);
    expect(r.appels).toEqual([]);
  });

  it("essai à blanc : permis, avec un avertissement", async () => {
    const r = await lancer(["--dry-run", `--only=${A}`], true);
    expect(r.code).toBe(0);
    expect(r.sortie).toMatch(/⚠.*ecriture\.ts.*ancien/);
    expect(r.sortie).toContain("Essai à blanc : RIEN n'a été écrit");
  });

  it("module à jour : aucun avertissement, un --restore sans rien à défaire sort à 0", async () => {
    const essai = await lancer(["--dry-run", `--only=${A}`], false);
    expect(essai.sortie).not.toMatch(/ancien/);
    expect((await lancer(["--restore", `--only=${A}`], false)).code).toBe(0);
  });

  it("restore-dernier : une clé refusée donne un code de sortie non nul", async () => {
    const B = "8b68b8bb-e1e7-4d1e-8e18-26b7b3045e43";
    const base = {
      settingKey: `article_translation:${A}`,
      oldValue: { body: "avant" },
      newValue: { body: "après" },
    };
    const journal = [
      {
        ...base,
        id: "s1",
        action: ACTION_RETRAIT,
        description: `plan-sha=${SHA}`,
        createdAt: new Date(1),
      },
      {
        ...base,
        id: "r1",
        action: ACTION_RESTAURATION,
        description: "sauvegarde=s1",
        createdAt: new Date(2),
      },
    ];
    const args = ["--restore-dernier", `--plan-sha=${SHA}`];
    const bon = await lancer([...args, `--only=${A}`], false, journal);
    expect(bon.code).toBe(0);
    const refuse = await lancer([...args, `--only=${A},${B}`], false, journal);
    expect(refuse.code).toBe(1);
    expect(refuse.sortie).toContain(`${B} : aucune sauvegarde`);
  });
});
