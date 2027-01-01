// La sonde « liste du CRM » du contrôle de production recalcule la liste dans le conteneur, en JavaScript.
// Ici, le VRAI code (`reseau-abstention.ts`) envoie, puis la sonde relit SON état : même empreinte, même
// classement. Aucune donnée réelle : SIREN fictifs.
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  type Dossier = {
    id: string;
    siren: string | null;
    nom: string;
    email: string;
    noteInterne: string | null;
    effaceLe: string | null;
  };
  const etat = { apporteurs: [] as Dossier[], redis: new Map<string, string>() };
  return {
    etat,
    prisma: {
      apporteurReseau: {
        findMany: async (a: {
          take?: number;
          cursor?: { id: string };
          where?: { id?: { in: string[] } };
        }) => {
          const ids = a.where?.id?.in;
          if (ids) return etat.apporteurs.filter((d) => ids.includes(d.id));
          const debut = a.cursor ? etat.apporteurs.findIndex((d) => d.id === a.cursor!.id) + 1 : 0;
          return etat.apporteurs.slice(debut, debut + a.take!);
        },
      },
    },
    redis: {
      get: async (k: string) => etat.redis.get(k) ?? null,
      set: async (k: string, v: string) => (etat.redis.set(k, v), "OK"),
    },
  };
});
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/lib/redis", () => ({ redis: h.redis }));
vi.mock("@/server/crm-sync/alerts", () => ({ alertCrmSync: async () => undefined }));

import { encryptPii } from "@/lib/pii-crypto";
import { balayerAbstentionsReseau, CLE_ETAT_ABSTENTION } from "@/server/crm-sync/reseau-abstention";

const CLE = "ab".repeat(32);
const ENV = {
  CRM_SYNC_ENABLED: "true",
  CRM_SYNC_RESEAU_APPORTEURS_EXCLUS_ENABLED: "true",
  PII_ENCRYPTION_KEY: CLE,
};
const sonde = /^SONDE_LISTE='([^']*)'$/m.exec(
  readFileSync("scripts/vps/controle-production-lecture.sh", "utf8"),
)?.[1];

let bac = "";
beforeAll(() => {
  bac = mkdtempSync(join(tmpdir(), "sonde-liste-"));
  mkdirSync(join(bac, "prisma/generated/client"), { recursive: true });
  mkdirSync(join(bac, "node_modules/ioredis"), { recursive: true });
  writeFileSync(
    join(bac, "prisma/generated/client/index.js"),
    `const lire = () => JSON.parse(require("node:fs").readFileSync(process.env.BAC + "/base.json", "utf8"));
exports.PrismaClient = class {
  async $transaction(f) {
    return f({ $executeRawUnsafe: async () => 0, apporteurReseau: { findMany: async () => lire() } });
  }
};
`,
  );
  writeFileSync(
    join(bac, "node_modules/ioredis/index.js"),
    `module.exports = class {
  on() {}
  async get(cle) { return cle === ${JSON.stringify(CLE_ETAT_ABSTENTION)} ? process.env.ETAT || null : null; }
  disconnect() {}
};
`,
  );
});
afterAll(() => rmSync(bac, { recursive: true, force: true }));
beforeEach(() => {
  h.etat.apporteurs = [];
  h.etat.redis.clear();
  for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
  vi.stubEnv("CRM_SYNC_URL", "https://crm.invalid/api/internal/site-sync");
  vi.stubEnv("SITE_SYNC_HMAC_SECRET", "cd".repeat(32));
  vi.stubGlobal("fetch", async (_u: string, o: { body: string }) => {
    const n = (JSON.parse(o.body) as { entreprises: unknown[] }).entreprises.length;
    return new Response(JSON.stringify({ recues: n }), { status: 200 });
  });
});

let numero = 0;
function dossier(siren: string | null, extra: Partial<(typeof h.etat.apporteurs)[number]> = {}) {
  numero += 1;
  h.etat.apporteurs.push({
    id: `a${String(numero).padStart(5, "0")}`,
    siren,
    nom: encryptPii("Fictif"),
    email: encryptPii("fictif@exemple.invalid"),
    noteInterne: null,
    effaceLe: null,
    ...extra,
  });
}

function jouerSonde(etat: string | undefined): Promise<string> {
  writeFileSync(join(bac, "base.json"), JSON.stringify(h.etat.apporteurs));
  return new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      ["-e", sonde!.replaceAll("/app/", `${bac}/`)],
      {
        env: {
          ...ENV,
          BAC: bac,
          REDIS_URL: "redis://x",
          ...(etat ? { ETAT: etat } : {}),
        } as never,
      },
      (err, sortie) => (err ? reject(err) : resolve(sortie.trim())),
    );
  });
}

/** Le vrai passage, puis la sonde sur l'état qu'il a écrit. */
async function comparer() {
  const bilan = await balayerAbstentionsReseau(new Date());
  const c = bilan.apporteurs!;
  const vrai = `${c.envoyees ? "reçue en entier" : "aucun apporteur à transmettre"}|${
    c.sansSiren + c.sirenMalForme ? "au moins un" : "aucun"
  }`;
  expect(await jouerSonde(h.etat.redis.get(CLE_ETAT_ABSTENTION))).toBe(vrai);
  return c;
}

const essais: [string, () => Partial<(typeof h.etat.apporteurs)[number]> & { siren?: string }][] = [
  ["SIREN de la Société", () => ({ siren: "108018631" })],
  ["note d'essai", () => ({ noteInterne: "ESSAI recette 01/01 : fictif" })],
  [
    "nom et adresse d'essai",
    () => ({ nom: encryptPii("ESSAI"), email: encryptPii("x+Essai@exemple.invalid") }),
  ],
  ["nom et adresse d'essai en clair", () => ({ nom: "ESSAI", email: "x+essai@exemple.invalid" })],
  ["effacé", () => ({ effaceLe: "2026-01-01T00:00:00.000Z" })],
];
// Proches d'un essai, mais à transmettre.
const presque: [string, () => Partial<(typeof h.etat.apporteurs)[number]>][] = [
  ["nom ESSAI, adresse ordinaire", () => ({ nom: encryptPii("ESSAI") })],
  ["adresse d'essai, autre nom", () => ({ email: encryptPii("x+essai@exemple.invalid") })],
  ["note « ESSAI recette » sans suite", () => ({ noteInterne: "ESSAI recette" })],
  [
    "nom illisible (autre clé)",
    () => ({ nom: "enc:v1:" + "0".repeat(24) + ":00:" + "0".repeat(32), email: "x+essai@y.z" }),
  ],
];

describe("sonde « liste du CRM » contre le vrai code", () => {
  it.each(essais)("🔴 écarté comme le vrai code : %s", async (_n, champs) => {
    dossier("973100001");
    dossier("973100002", champs());
    expect((await comparer()).envoyees).toBe(1);
    // Seul, même sans SIREN : ni transmis, ni compté « sans SIREN ».
    h.etat.apporteurs = [];
    h.etat.redis.clear();
    dossier(null, { ...champs(), siren: null });
    if (_n !== "SIREN de la Société") expect((await comparer()).sansSiren).toBe(0);
  });

  it.each(presque)("🔴 transmis comme par le vrai code : %s", async (_n, champs) => {
    dossier("973100001");
    dossier("973100002", champs());
    expect((await comparer()).envoyees).toBe(2);
  });

  it("🔴 jeu varié de plus de 500 apporteurs : doublons, vides, mal formés, essais, effacés", async () => {
    for (let i = 0; i < 1200; i += 1) dossier(String(973_200_000 - (i % 1100)));
    for (const siren of [null, "", "12345678 ", "ABCDEFGHI", "973100009", "973100009"])
      dossier(siren);
    for (const [, champs] of [...essais, ...presque])
      dossier(champs().siren ?? "973300001", champs());
    const c = await comparer();
    expect(c.lus).toBeGreaterThan(500);
    expect([c.sansSiren, c.sirenMalForme, c.essais, c.effaces]).toEqual([2, 2, 4, 1]);
  });

  it("🔴 un apporteur de plus : « liste changée »", async () => {
    dossier("973100001");
    await balayerAbstentionsReseau(new Date());
    dossier("973100002");
    expect(await jouerSonde(h.etat.redis.get(CLE_ETAT_ABSTENTION))).toBe(
      "liste changée depuis le dernier envoi|aucun",
    );
  });
});
