// Sûreté d'usage du script de rotation et présence dans l'image du worker. Clés et valeurs FICTIVES ; aucune base.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { colonnesALire } from "@/lib/pii-colonnes-chiffrees";
import { cleQuiDechiffre, encryptPii } from "@/lib/pii-crypto";

import { executer, rotationPii, type ClientRotation } from "../rotation-cle-pii";

const ANCIENNE = randomBytes(32).toString("hex");
const NOUVELLE = randomBytes(32).toString("hex");
const AUTRE = randomBytes(32).toString("hex");

function sousCle(courante: string, lecture?: string): void {
  process.env.PII_ENCRYPTION_KEY = courante;
  if (lecture === undefined) delete process.env.PII_ENCRYPTION_KEYS_LECTURE;
  else process.env.PII_ENCRYPTION_KEYS_LECTURE = lecture;
}

function chiffre(cle: string, clair: string): string {
  sousCle(cle);
  const v = encryptPii(clair);
  sousCle(NOUVELLE, ANCIENNE);
  return v;
}

type Ligne = { id: string; prenom: string };

/** Toutes les tables sont vides, sauf `apporteurReseau.prenom`. */
function fauxClient(lignes: Ligne[], panneSur?: string) {
  const traces = { ecritures: 0, ouvertures: 0 };
  const delegat = (modele: string) => ({
    findMany: async (a: { where?: { id?: { gt: string } }; select: object }) =>
      modele === "apporteurReseau" && "prenom" in a.select
        ? lignes.filter((l) => !a.where?.id || l.id > a.where.id.gt)
        : [],
    findUnique: async () => null,
    updateMany: async (a: { where: { id: string }; data: { prenom: string } }) => {
      if (a.where.id === panneSur) throw new Error(`détail SQL : ${a.data.prenom}`);
      const l = lignes.find((x) => x.id === a.where.id)!;
      l.prenom = a.data.prenom;
      traces.ecritures += 1;
      return { count: 1 };
    },
  });
  const client = new Proxy({} as Record<string, unknown>, {
    get: (_c, nom: string) => (nom === "then" ? undefined : delegat(nom)),
  }) as unknown as ClientRotation;
  const ouvrir = async () => {
    traces.ouvertures += 1;
    return client;
  };
  return { client, ouvrir, traces };
}

async function lancer(args: string[], ouvrir: () => Promise<ClientRotation>) {
  const sortie: string[] = [];
  try {
    const code = await executer(args, ouvrir, (l) => sortie.push(l));
    return { code, sortie: sortie.join("\n"), refus: "" };
  } catch (e) {
    return { code: null, sortie: sortie.join("\n"), refus: (e as Error).message };
  }
}

const APPLIQUER = ["--appliquer", "--accepter-non-couverts"];

beforeEach(() => sousCle(NOUVELLE, ANCIENNE));
afterEach(() => {
  delete process.env.PII_ENCRYPTION_KEY;
  delete process.env.PII_ENCRYPTION_KEYS_LECTURE;
});

describe("rien n'est écrit sans --appliquer", () => {
  it.each([[[]], [["--controle"]], [["--accepter-non-couverts"]]])("%j", async (args) => {
    const { ouvrir, traces } = fauxClient([{ id: "a1", prenom: chiffre(ANCIENNE, "Fictif") }]);
    expect((await lancer(args, ouvrir)).code).toBe(0);
    expect(traces.ecritures).toBe(0);
  });

  it("--appliquer complet écrit", async () => {
    const { ouvrir, traces } = fauxClient([{ id: "a1", prenom: chiffre(ANCIENNE, "Fictif") }]);
    expect((await lancer(APPLIQUER, ouvrir)).code).toBe(0);
    expect(traces.ecritures).toBe(1);
  });
});

describe("refus, avant même d'ouvrir la base", () => {
  const cas: Array<[string, () => void, string[], RegExp]> = [
    ["sans nouvelle clé", () => delete process.env.PII_ENCRYPTION_KEY, APPLIQUER, /absente/],
    ["nouvelle clé mal formée", () => sousCle("abc", ANCIENNE), APPLIQUER, /mal formée/],
    ["sans ancienne clé", () => sousCle(NOUVELLE), APPLIQUER, /ancienne clé/],
    ["ancienne clé mal formée", () => sousCle(NOUVELLE, "abc"), APPLIQUER, /mal formée/],
    ["clés identiques", () => sousCle(NOUVELLE, NOUVELLE), APPLIQUER, /identique/],
    [
      "clés identiques à la casse près, parmi d'autres",
      () => sousCle(NOUVELLE, `${ANCIENNE},${NOUVELLE.toUpperCase()}`),
      APPLIQUER,
      /identique/,
    ],
    ["cas non couverts non acceptés", () => undefined, ["--appliquer"], /non couvert/],
    [
      "faute de frappe sur --table",
      () => undefined,
      [...APPLIQUER, "--tabel", "apporteurReseau"],
      /inconnu/,
    ],
    ["contrôle et écriture", () => undefined, [...APPLIQUER, "--controle"], /incompatible/],
  ];

  it.each(cas)("%s", async (_nom, preparer, args, motif) => {
    const { ouvrir, traces } = fauxClient([]);
    preparer();
    const r = await lancer(args, ouvrir);
    expect(r.refus).toMatch(motif);
    expect(traces.ouvertures).toBe(0);
    for (const cle of [ANCIENNE, NOUVELLE]) expect(r.refus.toLowerCase()).not.toContain(cle);
  });

  it("un argument inconnu n'est pas répété (ce pourrait être une clé)", async () => {
    const { ouvrir } = fauxClient([]);
    expect((await lancer([ANCIENNE], ouvrir)).refus).not.toContain(ANCIENNE);
  });
});

describe("une valeur illisible rend un code non nul, sans rien montrer d'elle", () => {
  it.each([[[]], [["--controle"]], [APPLIQUER]])("%j", async (args) => {
    const etrangere = chiffre(AUTRE, "Zorglub Etranger");
    const { ouvrir } = fauxClient([{ id: "a9", prenom: etrangere }]);
    const r = await lancer(args, ouvrir);
    expect(r.code).toBe(1);
    for (const interdit of ["Zorglub", etrangere, ANCIENNE, NOUVELLE])
      expect(r.sortie).not.toContain(interdit);
  });
});

describe("arrêt en cours de route et reprise", () => {
  it("l'échec nomme la ligne seule ; relancer termine sans réécrire ce qui l'est déjà", async () => {
    const lignes = ["a1", "a2", "a3"].map((id) => ({
      id,
      prenom: chiffre(ANCIENNE, `Fictif ${id}`),
    }));
    const col = colonnesALire().filter(
      (c) => c.modele === "apporteurReseau" && c.champ === "prenom",
    );
    const journal: string[] = [];
    await expect(
      rotationPii({
        client: fauxClient(lignes, "a2").client,
        colonnes: col,
        mode: "appliquer",
        journal: (l) => journal.push(l),
      }),
    ).rejects.toThrow();
    expect(journal).toEqual(["ÉCHEC apporteurReseau.prenom (id) : a2"]);

    const reprise = fauxClient(lignes);
    const r = await rotationPii({ client: reprise.client, colonnes: col, mode: "appliquer" });
    expect(r.colonnes[0]).toMatchObject({ courante: 1, reecrites: 2 });
    expect(reprise.traces.ecritures).toBe(2);
    for (const l of lignes) expect(cleQuiDechiffre(l.prenom)).toBe("courante");
  });
});

describe("Dockerfile.worker porte le script et ce dont il dépend", () => {
  const lire = (f: string) => readFileSync(resolve(process.cwd(), f), "utf8");
  const runner = lire("Dockerfile.worker").split("AS runner")[1]!;
  const SCRIPT = "scripts/securite/rotation-cle-pii.ts";

  it.each(["node_modules", "src", "prisma", "package.json", "tsconfig.json", SCRIPT])(
    "%s est copié dans l'image",
    (chemin) => {
      expect(runner).toMatch(
        new RegExp(`^COPY [^\\n]* /app/${chemin.replace(/\./g, "\\.")} `, "m"),
      );
    },
  );

  it("chaque import du script vient d'un paquet Node, de `src/` ou du client Prisma généré", () => {
    const imports = [...lire(SCRIPT).matchAll(/(?:from |import\()"([^"]+)"/g)].map((m) => m[1]!);
    expect(imports.length).toBeGreaterThan(3);
    for (const i of imports) {
      expect(i).toMatch(/^(node:|@\/|\.\.\/\.\.\/prisma\/generated\/client$)/);
      if (i.startsWith("@/")) expect(existsSync(resolve(`src/${i.slice(2)}.ts`)), i).toBe(true);
    }
    expect(lire("package.json")).toMatch(/"tsx":/);
  });

  it("l'image du site ne le copie pas", () => {
    expect(lire("Dockerfile")).not.toContain("rotation-cle-pii");
  });
});
