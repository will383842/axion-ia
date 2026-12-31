// Sûreté d'usage du script de rotation et présence dans l'image du worker. Clés et valeurs FICTIVES ; aucune base.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { colonnesALire, type ColonneChiffree } from "@/lib/pii-colonnes-chiffrees";
import { chiffrerOctetsPii, cleQuiDechiffre, encryptPii } from "@/lib/pii-crypto";

import { controlePii, executer, rotationPii, type ClientRotation } from "../rotation-cle-pii";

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

type Options = {
  panneSur?: string;
  /** L'écriture conditionnelle ne trouve jamais la valeur lue : conflit. */
  conflit?: boolean;
  /** Documents de `submissions.details`, servis au SQL brut (les autres tables JSON sont vides). */
  json?: Array<{ cle: string; doc: unknown }>;
};

/** Toutes les tables sont vides, sauf `apporteurReseau.prenom` et, sur demande, `submissions.details`. */
function fauxClient(lignes: Ligne[], options: Options = {}) {
  const traces = { ecritures: 0, ouvertures: 0 };
  const delegat = (modele: string) => ({
    findMany: async (a: { where?: { id?: { gt: string } }; select: object }) =>
      modele === "apporteurReseau" && "prenom" in a.select
        ? lignes.filter((l) => !a.where?.id || l.id > a.where.id.gt)
        : [],
    findUnique: async (a: { where: { id: string } }) =>
      lignes.find((l) => l.id === a.where.id) ?? null,
    updateMany: async (a: { where: { id: string }; data: { prenom: string } }) => {
      if (options.conflit) return { count: 0 };
      if (a.where.id === options.panneSur) throw new Error(`détail SQL : ${a.data.prenom}`);
      const l = lignes.find((x) => x.id === a.where.id)!;
      l.prenom = a.data.prenom;
      traces.ecritures += 1;
      return { count: 1 };
    },
  });
  const brut: Record<string, unknown> = {
    $queryRawUnsafe: async (sql: string, ...valeurs: unknown[]) =>
      sql.includes('FROM "submissions"')
        ? (options.json ?? [])
            .filter((l) => valeurs[0] === undefined || l.cle > String(valeurs[0]))
            .map((l) => ({ cle: l.cle, doc: JSON.stringify(l.doc) }))
        : [],
    $executeRawUnsafe: async () => {
      traces.ecritures += 1;
      return 1;
    },
  };
  const client = new Proxy({} as Record<string, unknown>, {
    get: (_c, nom: string) => (nom === "then" ? undefined : (brut[nom] ?? delegat(nom))),
  }) as unknown as ClientRotation;
  const ouvrir = async () => {
    traces.ouvertures += 1;
    return client;
  };
  return { client, ouvrir, traces };
}

async function lancer(args: string[], ouvrir: () => Promise<ClientRotation>) {
  const sortie: string[] = [];
  const erreurs: string[] = [];
  const code = await executer(
    args,
    ouvrir,
    (l) => sortie.push(l),
    (l) => erreurs.push(l),
  );
  return { code, sortie: sortie.join("\n"), refus: erreurs.join("\n") };
}

const APPLIQUER = ["--appliquer", "--accepter-non-couverts"];

/** Une valeur sous l'ancienne clé, et une déjà sous la courante : la preuve qu'exige la garde de phase B. */
const enPhaseB = (): Ligne[] => [
  { id: "a0", prenom: chiffre(NOUVELLE, "Deja") },
  { id: "a1", prenom: chiffre(ANCIENNE, "Fictif") },
];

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
    const { ouvrir, traces } = fauxClient(enPhaseB());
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
    expect(r.code).toBe(2);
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
    const { ouvrir } = fauxClient([
      { id: "a0", prenom: chiffre(NOUVELLE, "Deja") },
      { id: "a9", prenom: etrangere },
    ]);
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
        client: fauxClient(lignes, { panneSur: "a2" }).client,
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

describe("codes de sortie : 2 > 1 > 3 > 0, rendus par executer()", () => {
  const illisible = () => [{ id: "a9", prenom: chiffre(AUTRE, "Etranger") }];
  const VERDICT = ["--verdict"];

  it("0 : essai sans anomalie, même s'il reste à réécrire", async () => {
    expect((await lancer([], fauxClient(enPhaseB()).ouvrir)).code).toBe(0);
  });

  it("3 : --verdict non concluant, sans anomalie", async () => {
    expect((await lancer(VERDICT, fauxClient(enPhaseB()).ouvrir)).code).toBe(3);
  });

  it("1 : illisible, qui l'emporte sur 3", async () => {
    expect((await lancer(VERDICT, fauxClient(illisible()).ouvrir)).code).toBe(1);
  });

  it("1 : conflit", async () => {
    const { ouvrir, traces } = fauxClient(enPhaseB(), { conflit: true });
    const r = await lancer([...APPLIQUER, ...VERDICT], ouvrir);
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("CONFLITS apporteurReseau.prenom (ids) : a1");
    expect(traces.ecritures).toBe(0);
  });

  it("1 : suspecte (JSON)", async () => {
    const json = [{ cle: "s1", doc: { message: "enc:v1:tapé par un visiteur" } }];
    const r = await lancer(VERDICT, fauxClient([], { json }).ouvrir);
    expect(r.code).toBe(1);
    expect(r.sortie).not.toContain("visiteur");
  });

  it("1 : non traitable (chiffré à la racine d'un JSON)", async () => {
    const json = [{ cle: "s1", doc: chiffre(ANCIENNE, "Racine") }];
    expect((await lancer(VERDICT, fauxClient([], { json }).ouvrir)).code).toBe(1);
  });

  it("1 : échec, sans le message de l'erreur", async () => {
    const r = await lancer([], () => Promise.reject(new Error("secret dans le message")));
    expect(r.code).toBe(1);
    expect(r.refus).toBe("rotation-cle-pii : échec : Error");
  });

  it("2 : --verdict avec --controle est refusé avant la base", async () => {
    const { ouvrir, traces } = fauxClient(illisible());
    const r = await lancer(["--controle", ...VERDICT], ouvrir);
    expect(r.code).toBe(2);
    expect(r.refus).toContain("--verdict ne s'applique pas à --controle");
    expect(traces.ouvertures).toBe(0);
  });

  it("2 : la garde de phase B est branchée ; rien n'est écrit, même avec une illisible", async () => {
    const { ouvrir, traces } = fauxClient([
      { id: "a1", prenom: chiffre(ANCIENNE, "Fictif") },
      ...illisible(),
    ]);
    const r = await lancer(APPLIQUER, ouvrir);
    expect(r.code).toBe(2);
    expect(r.refus).toContain("aucune valeur n'est déjà sous la clé courante");
    expect(traces.ouvertures).toBe(1);
    expect(traces.ecritures).toBe(0);
  });

  it("les JSON sont branchés : réécrits par --appliquer, hachés par --controle", async () => {
    const json = [{ cle: "s1", doc: { identite: { prenom: chiffre(ANCIENNE, "Fictif") } } }];
    const applique = fauxClient(enPhaseB(), { json });
    expect((await lancer(APPLIQUER, applique.ouvrir)).code).toBe(0);
    expect(applique.traces.ecritures).toBe(2);
    const controle = await lancer(["--controle"], fauxClient([], { json }).ouvrir);
    expect(controle.sortie).toContain("submission.details [json] : lues=1 valeurs=1");
  });
});

describe("colonnes de fichiers (`octets`) : petits lots, rien n'est sauté", () => {
  const COL: ColonneChiffree = {
    modele: "pieceApporteurContenu",
    cle: "pieceId",
    champ: "octets",
    format: "octets",
  };

  function fichiers() {
    sousCle(ANCIENNE);
    const lignes = Array.from({ length: 12 }, (_, i) => ({
      pieceId: `p${String(i).padStart(2, "0")}`,
      octets: chiffrerOctetsPii(Buffer.from(`fichier ${i}`)),
    }));
    sousCle(NOUVELLE, ANCIENNE);
    const lots: number[] = [];
    const client = {
      pieceApporteurContenu: {
        findMany: async (a: { where?: { pieceId: { gt: string } }; take: number }) => {
          lots.push(a.take);
          const apres = a.where?.pieceId.gt;
          return lignes.filter((l) => !apres || l.pieceId > apres).slice(0, a.take);
        },
        updateMany: async (a: { where: { pieceId: string }; data: { octets: Buffer } }) => {
          lignes.find((l) => l.pieceId === a.where.pieceId)!.octets = a.data.octets;
          return { count: 1 };
        },
      },
    } as unknown as ClientRotation;
    return { client, lots };
  }

  it("rotation : 12 lignes en lots de 5", async () => {
    const { client, lots } = fichiers();
    const r = await rotationPii({ client, colonnes: [COL], mode: "appliquer" });
    expect(r.colonnes[0]).toMatchObject({ lues: 12, reecrites: 12 });
    expect(lots).toEqual([5, 5, 5]);
  });

  it("contrôle : 12 lignes en lots de 5", async () => {
    const { client, lots } = fichiers();
    const r = await controlePii({ client, colonnes: [COL] });
    expect(r.colonnes[0]).toMatchObject({ lues: 12, valeurs: 12 });
    expect(lots).toEqual([5, 5, 5]);
  });
});

describe("le client Prisma du script ne journalise rien", () => {
  it("`log: []` : une erreur SQL ne cite jamais le contenu d'une ligne", () => {
    const script = readFileSync(resolve("scripts/securite/rotation-cle-pii.ts"), "utf8");
    expect(script).toContain('new PrismaClient({ log: [], errorFormat: "minimal" })');
    expect(script.match(/new PrismaClient\(/g)).toHaveLength(1);
    expect(script).not.toContain("@/lib/prisma");
  });
});

describe("Dockerfile.worker porte le script et ce dont il dépend", () => {
  const lire = (f: string) => readFileSync(resolve(process.cwd(), f), "utf8");
  const runner = lire("Dockerfile.worker").split("AS runner")[1]!;
  const SCRIPTS = [
    "scripts/securite/rotation-cle-pii.ts",
    "scripts/securite/rotation-cle-json.ts",
    "scripts/securite/rotation-cle-r2.ts",
  ];

  it.each(["node_modules", "src", "prisma", "package.json", "tsconfig.json", ...SCRIPTS])(
    "%s est copié dans l'image",
    (chemin) => {
      expect(runner).toMatch(
        new RegExp(`^COPY [^\\n]* /app/${chemin.replace(/\./g, "\\.")} `, "m"),
      );
    },
  );

  it.each(SCRIPTS)(
    "%s n'importe que Node, `src/`, le client Prisma généré ou un script copié",
    (script) => {
      const imports = [...lire(script).matchAll(/(?:from |import\(|import )"([^"]+)"/g)].map(
        (m) => m[1]!,
      );
      expect(imports.length).toBeGreaterThan(3);
      for (const i of imports) {
        // Un voisin n'est admis que s'il est lui-même copié dans l'image.
        if (i.startsWith("./")) {
          expect(SCRIPTS, i).toContain(`scripts/securite/${i.slice(2)}.ts`);
          continue;
        }
        expect(i).toMatch(/^(node:|@\/|\.\.\/\.\.\/prisma\/generated\/client$)/);
        if (i.startsWith("@/")) expect(existsSync(resolve(`src/${i.slice(2)}.ts`)), i).toBe(true);
      }
      expect(lire("package.json")).toMatch(/"tsx":/);
    },
  );

  it("l'image du site ne le copie pas", () => {
    expect(lire("Dockerfile")).not.toContain("rotation-cle-pii");
    expect(lire("Dockerfile")).not.toContain("rotation-cle-json");
    expect(lire("Dockerfile")).not.toContain("rotation-cle-r2");
  });
});
