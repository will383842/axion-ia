import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  ACTION_JOURNAL,
  CODES_SORTIE,
  aBlanc,
  appliquer,
  codeErreur,
  etat,
  etatCompte,
  lireArguments,
  parcoursAppliquer,
  type ClientBase,
  type LigneCompte,
} from "../secours-2fa-logique";

const RACINE = path.resolve(import.meta.dirname, "../../../../..");

function faux(opts: { journalEchoue?: boolean } = {}) {
  const comptes = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      email: "a@example.test",
      role: "super_admin",
      status: "active",
      twoFactorEnabled: true,
      twoFactorVerified: true,
      twoFactorSecret: "SECRET",
    },
  ];
  const journal: unknown[] = [];
  let ecritures = 0;
  const outils = (c: typeof comptes) => ({
    adminUser: {
      findMany: async () => c as unknown as LigneCompte[],
      findUnique: async (a: { where: { email: string } }) =>
        (c.find((x) => x.email === a.where.email) as unknown as LigneCompte) ?? null,
      update: async (a: { data: Record<string, unknown> }) => {
        ecritures++;
        Object.assign(c[0]!, a.data);
      },
    },
    activityLog: {
      create: async (a: { data: unknown }) => {
        if (opts.journalEchoue) throw new Error("journal indisponible");
        ecritures++;
        journal.push(a.data);
      },
    },
  });
  const db = {
    ...outils(comptes),
    $transaction: async (fn: (tx: ReturnType<typeof outils>) => Promise<unknown>) => {
      const copie = structuredClone(comptes);
      const copieJ = [...journal];
      try {
        return await fn(outils(comptes));
      } catch (e) {
        comptes.splice(0, comptes.length, ...copie);
        journal.splice(0, journal.length, ...copieJ);
        throw e;
      }
    },
  };
  return { db: db as unknown as ClientBase, comptes, journal, ecritures: () => ecritures };
}

describe("secours-2fa — logique", () => {
  it("--etat n'écrit rien et n'affiche aucun secret", async () => {
    const f = faux();
    const r = await etat(f.db);
    expect(r.code).toBe(0);
    expect(r.lignes.join("\n")).not.toContain("SECRET");
    expect(f.ecritures()).toBe(0);
  });

  it("le mode à blanc n'écrit rien", async () => {
    const f = faux();
    const r = await aBlanc(f.db, "a@example.test");
    expect(r.code).toBe(0);
    expect(f.ecritures()).toBe(0);
    expect(f.comptes[0]!.twoFactorEnabled).toBe(true);
  });

  it("compte inconnu : erreur sans écriture", async () => {
    const f = faux();
    expect((await aBlanc(f.db, "x@example.test")).code).toBe(CODES_SORTIE.compteInconnu);
    expect((await appliquer(f.db, "x@example.test", "x@example.test")).code).toBe(
      CODES_SORTIE.compteInconnu,
    );
    expect(f.ecritures()).toBe(0);
  });

  it("e-mail retapé différent : rien n'est modifié", async () => {
    const f = faux();
    const r = await appliquer(f.db, "a@example.test", "b@example.test");
    expect(r.code).toBe(CODES_SORTIE.confirmationDifferente);
    expect(f.ecritures()).toBe(0);
  });

  it("succès : champs remis à zéro et journal présent", async () => {
    const f = faux();
    const r = await appliquer(f.db, "a@example.test", " A@Example.test ");
    expect(r.code).toBe(0);
    expect(f.comptes[0]!).toMatchObject({
      twoFactorEnabled: false,
      twoFactorVerified: false,
      twoFactorSecret: null,
      role: "super_admin",
    });
    // Les sessions ouvertes du compte tombent.
    expect(f.comptes[0]!).toMatchObject({ sessionVersion: { increment: 1 } });
    expect(f.journal).toHaveLength(1);
    expect(f.journal[0]).toMatchObject({ action: ACTION_JOURNAL, targetType: "admin_user" });
    expect(r.lignes.join("\n")).not.toContain("SECRET");
  });

  it("succès : message final clair, sans mention d'un compte suspendu pour un compte actif", async () => {
    const f = faux();
    const r = await appliquer(f.db, "a@example.test", "a@example.test");
    const texte = r.lignes.join("\n");
    expect(texte).toContain(
      "La double authentification est désactivée : reconnectez-vous et réactivez-la tout de suite.",
    );
    expect(texte).not.toMatch(/suspendu/i);
  });

  it("compte suspendu : signalé à blanc et à l'application", async () => {
    const f = faux();
    f.comptes[0]!.status = "suspended";
    expect((await aBlanc(f.db, "a@example.test")).lignes.join("\n")).toMatch(/suspendu/i);
    const r = await appliquer(f.db, "a@example.test", "a@example.test");
    expect(r.code).toBe(0);
    expect(r.lignes.join("\n")).toMatch(/suspendu/i);
  });

  it("compte suspendu : pas de « reconnectez-vous » après l'application", async () => {
    const f = faux();
    f.comptes[0]!.status = "suspended";
    const r = await appliquer(f.db, "a@example.test", "a@example.test");
    expect(r.lignes.join("\n")).not.toMatch(/reconnectez-vous/i);
  });

  it("état avant confirmation : état du compte seul, sans phrase du mode à blanc", async () => {
    const f = faux();
    const r = await etatCompte(f.db, "a@example.test");
    const texte = r.lignes.join("\n");
    expect(r.code).toBe(0);
    expect(texte).toContain("a@example.test");
    expect(texte).not.toMatch(/à blanc|serait|--appliquer|jamais touchés/i);
    expect(f.ecritures()).toBe(0);
  });

  it("échec du journal : rien n'est modifié", async () => {
    const f = faux({ journalEchoue: true });
    const r = await appliquer(f.db, "a@example.test", "a@example.test");
    expect(r.code).toBe(CODES_SORTIE.echecBase);
    expect(f.comptes[0]!.twoFactorEnabled).toBe(true);
    expect(f.comptes[0]!.twoFactorSecret).toBe("SECRET");
  });

  it("échec du journal : seul le code de l'erreur est affiché, jamais son message", async () => {
    const f = faux({ journalEchoue: true });
    const r = await appliquer(f.db, "a@example.test", "a@example.test");
    const texte = r.lignes.join("\n");
    expect(texte).not.toContain("journal indisponible");
    expect(texte).toContain("Détail : inconnu");
  });

  it("le vrai code de l'erreur est lu, sous `code` comme sous `errorCode`", () => {
    expect(codeErreur(Object.assign(new Error("message long"), { code: "P2002" }))).toBe("P2002");
    expect(codeErreur(Object.assign(new Error("message long"), { errorCode: "P1001" }))).toBe(
      "P1001",
    );
    expect(codeErreur(new Error("message long"))).toBe("inconnu");
    expect(codeErreur(null)).toBe("inconnu");
  });

  it("la commande n'écrit jamais l'erreur elle-même : client sans journal, code seul", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../secours-2fa.ts", import.meta.url), "utf8");
    expect(src).toContain("new PrismaClient({ log: [] })");
    expect(src).not.toMatch(/err instanceof Error \? err\.message/);
    expect(src.match(/codeErreur\(err\)/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("lecture des arguments", () => {
    expect(lireArguments(["--appliquer"])).toHaveProperty("erreur");
    expect(lireArguments([])).toHaveProperty("erreur");
    expect(lireArguments(["--etat", "--compte", "a@b.c"])).toHaveProperty("erreur");
    expect(lireArguments(["--compte", "a@b.c", "--appliquer"])).toMatchObject({ appliquer: true });
  });
});

describe("secours-2fa — commande avec --appliquer", () => {
  function lancer(f: ReturnType<typeof faux>, compte: string, reponse: string | null) {
    const sortie: { ligne: string; erreur: boolean }[] = [];
    let questions = 0;
    return parcoursAppliquer(
      f.db,
      compte,
      async () => {
        questions++;
        return reponse;
      },
      (ligne, erreur) => sortie.push({ ligne, erreur }),
    ).then((code) => ({ code, sortie, questions }));
  }

  it("compte inconnu : code 2, aucune question, rien modifié", async () => {
    const f = faux();
    const r = await lancer(f, "x@example.test", "x@example.test");
    expect(r.code).toBe(CODES_SORTIE.compteInconnu);
    expect(r.questions).toBe(0);
    expect(r.sortie.every((l) => l.erreur)).toBe(true);
    expect(f.ecritures()).toBe(0);
  });

  it("entrée fermée avant la réponse : code 3, rien modifié", async () => {
    const f = faux();
    const r = await lancer(f, "a@example.test", null);
    expect(r.code).toBe(CODES_SORTIE.confirmationDifferente);
    expect(r.sortie.some((l) => l.erreur && /Entrée fermée/.test(l.ligne))).toBe(true);
    expect(f.ecritures()).toBe(0);
    expect(f.comptes[0]!.twoFactorEnabled).toBe(true);
  });

  it("affiche l'état sans phrase du mode à blanc, puis applique", async () => {
    const f = faux();
    const r = await lancer(f, "a@example.test", "a@example.test");
    expect(r.code).toBe(0);
    expect(r.sortie.map((l) => l.ligne).join("\n")).not.toMatch(/à blanc|serait/i);
    expect(f.comptes[0]!.twoFactorEnabled).toBe(false);
  });
});

describe("secours-2fa — graphe d'imports", () => {
  it("aucun import de server-only, direct ou indirect", () => {
    const vus = new Set<string>();
    const pile = [path.join(RACINE, "src/server/auth/cli/secours-2fa.ts")];
    while (pile.length) {
      const f = pile.pop() as string;
      if (vus.has(f)) continue;
      vus.add(f);
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(/(?:import|from|require\()\s*\(?\s*["']server-only["']/);
      for (const m of src.matchAll(/from\s+"(\.[^"]*)"/g)) {
        const base = path.resolve(path.dirname(f), m[1] as string);
        const candidat = [base, `${base}.ts`, path.join(base, "index.ts")].find(
          (p) => existsSync(p) && p.endsWith(".ts"),
        );
        if (candidat) pile.push(candidat);
      }
    }
    expect(vus.size).toBeGreaterThanOrEqual(2);
  });
});

describe("secours-2fa — démarrage réel", () => {
  it("tsx --help démarre et affiche l'aide en français", () => {
    const r = spawnSync(
      path.join(RACINE, "node_modules/.bin/tsx"),
      ["src/server/auth/cli/secours-2fa.ts", "--help"],
      { cwd: RACINE, encoding: "utf8", env: { ...process.env, DATABASE_URL: "" } },
    );
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("Commande de maintenance");
  }, 60_000);

  it("--appliquer sans terminal : code 1, message clair, rien modifié", () => {
    const r = spawnSync(
      path.join(RACINE, "node_modules/.bin/tsx"),
      ["src/server/auth/cli/secours-2fa.ts", "--compte", "a@example.test", "--appliquer"],
      { cwd: RACINE, encoding: "utf8", input: "", env: { ...process.env, DATABASE_URL: "" } },
    );
    expect(r.status).not.toBe(0);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(
      "Terminal interactif requis (docker exec -it) : rien n'a été modifié",
    );
  }, 60_000);
});
