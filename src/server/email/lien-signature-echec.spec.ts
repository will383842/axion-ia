/**
 * W1-S5 — un lien jamais parti ne redevient pas valable, et le lien précédent, rendu, reste
 * renouvelable. Faux Prisma en mémoire : les filtres sont réellement appliqués.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = {
  id: string;
  documentGenereId: string;
  partie: string;
  tokenHash: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  revokedMotif: string | null;
  revokedById: string | null;
  usedAt: Date | null;
};

const db = vi.hoisted(() => ({
  lignes: [] as unknown[],
  signees: 0,
  // Joué une fois, entre la lecture des candidats et l'échange (accès concurrent).
  avantEchange: null as null | (() => void),
}));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({ logQualiopiActivity: vi.fn() }));
vi.mock("@/server/journal/journaliser", () => ({ journaliser: vi.fn() }));
vi.mock("@/lib/prisma", () => {
  const egal = (a: unknown, b: unknown): boolean =>
    a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;
  const num = (v: unknown): number => (v instanceof Date ? v.getTime() : (v as number));
  const champ = (v: unknown, cond: unknown): boolean => {
    if (cond !== null && typeof cond === "object" && !(cond instanceof Date)) {
      const c = cond as Record<string, unknown>;
      if ("notIn" in c && (v === null || (c["notIn"] as unknown[]).includes(v))) return false;
      if ("not" in c && (c["not"] === null ? v === null : egal(v, c["not"]))) return false;
      if ("gt" in c && !(v !== null && num(v) > num(c["gt"]))) return false;
      if ("gte" in c && !(v !== null && num(v) >= num(c["gte"]))) return false;
      if ("lt" in c && !(v !== null && num(v) < num(c["lt"]))) return false;
      if ("lte" in c && !(v !== null && num(v) <= num(c["lte"]))) return false;
      return true;
    }
    return egal(v, cond);
  };
  const correspond = (l: Record<string, unknown>, where: Record<string, unknown>): boolean =>
    Object.entries(where).every(([k, cond]) =>
      k === "OR"
        ? (cond as Record<string, unknown>[]).some((c) => correspond(l, c))
        : champ(l[k], cond),
    );
  const api = (
    get: () => Record<string, unknown>[],
    set: (v: Record<string, unknown>[]) => void,
  ) => ({
    findUnique: async ({ where }: { where: Record<string, unknown> }) =>
      get().find((l) => correspond(l, where)) ?? null,
    findFirst: async ({ where }: { where: Record<string, unknown> }) =>
      [...get()]
        .sort((a, b) => num(b["createdAt"]) - num(a["createdAt"]))
        .find((l) => correspond(l, where)) ?? null,
    findMany: async ({ where, take }: { where: Record<string, unknown>; take?: number }) =>
      [...get()]
        .filter((l) => correspond(l, where))
        .sort((a, b) => num(b["createdAt"]) - num(a["createdAt"]))
        .slice(0, take),
    updateMany: async ({
      where,
      data,
    }: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => {
      const cibles = get().filter((l) => correspond(l, where));
      cibles.forEach((l) => Object.assign(l, data));
      return { count: cibles.length };
    },
    deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
      const cibles = get().filter((l) => correspond(l, where));
      set(get().filter((l) => !cibles.includes(l)));
      return { count: cibles.length };
    },
    update: async ({
      where,
      data,
    }: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => {
      const l = get().find((x) => correspond(x, where));
      if (!l) throw new Error("introuvable");
      Object.assign(l, data);
      return l;
    },
  });
  const lignes = () => db.lignes as Record<string, unknown>[];
  return {
    prisma: {
      documentSignatureToken: api(lignes, (v) => {
        db.lignes = v;
      }),
      documentSignature: {
        count: async () => {
          db.avantEchange?.();
          db.avantEchange = null;
          return db.signees;
        },
      },
      documentGenere: {
        findUnique: async () => ({
          id: "doc",
          type: "convention",
          numero: "C-1",
          hashSha256: "a".repeat(64),
          metadata: {},
          annuleeAt: null,
        }),
      },
      $transaction: async (f: (t: unknown) => Promise<unknown>) => {
        const copie = lignes().map((l) => ({ ...l }));
        let courant = copie;
        const tx = {
          documentSignatureToken: api(
            () => courant,
            (v) => {
              courant = v;
            },
          ),
        };
        const r = await f(tx);
        db.lignes = courant;
        return r;
      },
    },
  };
});

import {
  MOTIF_LIEN_NON_PARTI,
  MOTIF_REMPLACE,
  empreinteJeton,
} from "@/server/qualiopi/documents/signature/lien-precedent";
import { emettreLienSignatureSystem } from "@/server/qualiopi/documents/signature/emettre-lien-signature";
import { ecarterLiensRemplaces, revoquerLiensNonPartis } from "./lien-signature-echec";

const H = 3_600_000;
const t1 = new Date(Date.now() - 3 * H);
const t2 = new Date(t1.getTime() + H);
const lien = (j: string) => ({ lien: `https://axion-ia.test/fr/portail/signer/${j}` });
const get = (j: string) => (db.lignes as Ligne[]).find((l) => l.tokenHash === empreinteJeton(j))!;

function jeton(j: string, createdAt: Date, o: Partial<Ligne> = {}): Ligne {
  return {
    id: j,
    documentGenereId: "doc",
    partie: "client",
    tokenHash: empreinteJeton(j),
    createdAt,
    expiresAt: new Date(createdAt.getTime() + 30 * 24 * H),
    revokedAt: null,
    revokedMotif: null,
    revokedById: null,
    usedAt: null,
    ...o,
  };
}

beforeEach(() => {
  db.lignes = [jeton("L1", t1, { revokedAt: t2, revokedMotif: MOTIF_REMPLACE }), jeton("L2", t2)];
  db.signees = 0;
  db.avantEchange = null;
});

describe("un lien jamais parti ne redevient pas valable", () => {
  it.each([
    ["échec final de A", revoquerLiensNonPartis],
    ["refus au départ de A", ecarterLiensRemplaces],
  ])("%s puis échec de B : les deux liens restent révoqués", async (_nom, retraitDeA) => {
    await retraitDeA(lien("L1"));
    await revoquerLiensNonPartis(lien("L2"));
    expect(get("L1").revokedAt).not.toBeNull();
    expect(get("L1").revokedMotif).toBe(MOTIF_LIEN_NON_PARTI);
    expect(get("L2").revokedAt).not.toBeNull();
  });
});

describe("relance après un e-mail non parti", () => {
  // La base simulée s'arrête après la garde : seule la garde est jugée ici.
  const relancer = () =>
    emettreLienSignatureSystem("doc", "client").then(
      (r) => ("error" in r ? r.error : ""),
      () => "garde franchie",
    );

  it("L1 rendu, L2 retiré : la garde laisse émettre", async () => {
    await revoquerLiensNonPartis(lien("L2"));
    expect(get("L1").revokedAt).toBeNull();
    expect(await relancer()).toBe("garde franchie");
  });

  it("L2 retiré sans restitution (motif « non parti ») : L1 vivant compte toujours", async () => {
    db.lignes = [
      jeton("L1", t1),
      jeton("L2", t2, { revokedAt: t2, revokedMotif: MOTIF_LIEN_NON_PARTI }),
    ];
    expect(await relancer()).toBe("garde franchie");
  });

  it("dernier lien révoqué par l'administrateur : toujours refusé", async () => {
    get("L2").revokedAt = new Date();
    get("L2").revokedMotif = "Erreur de destinataire";
    get("L2").revokedById = "admin";
    expect(await relancer()).toBe("Lien révoqué par l'administrateur.");
  });
});

const t0 = new Date(t1.getTime() - H);
const vivants = () => (db.lignes as Ligne[]).filter((l) => l.revokedAt === null).map((l) => l.id);
// La base simulée s'arrête après la garde : seule la garde est jugée ici.
const relanceSuivante = () =>
  emettreLienSignatureSystem("doc", "client").then(
    (r) => ("error" in r ? r.error : ""),
    () => "garde franchie",
  );

describe("deux envois croisés : le lien déjà reçu (L0) est rendu", () => {
  beforeEach(() => {
    db.lignes = [
      jeton("L0", t0, { revokedAt: t1, revokedMotif: MOTIF_REMPLACE }),
      jeton("L1", t1, { revokedAt: t2, revokedMotif: MOTIF_REMPLACE }),
      jeton("L2", t2),
    ];
  });

  it.each([
    ["A puis B, échec final de A", [revoquerLiensNonPartis, "L1"], [revoquerLiensNonPartis, "L2"]],
    [
      "A puis B, refus au départ de A",
      [ecarterLiensRemplaces, "L1"],
      [revoquerLiensNonPartis, "L2"],
    ],
    ["B puis A, échec final de A", [revoquerLiensNonPartis, "L2"], [revoquerLiensNonPartis, "L1"]],
  ] as const)("%s : seul L0 est vivant, la relance suivante passe", async (_nom, un, deux) => {
    await un[0](lien(un[1]));
    await deux[0](lien(deux[1]));
    expect(vivants()).toEqual(["L0"]);
    expect(await relanceSuivante()).toBe("garde franchie");
  });

  it("L1 remplacé pendant son retrait : il n'est plus candidat, L0 est rendu ensuite", async () => {
    db.lignes = [jeton("L0", t0, { revokedAt: t1, revokedMotif: MOTIF_REMPLACE }), jeton("L1", t1)];
    db.avantEchange = () => {
      Object.assign(get("L1"), { revokedAt: t2, revokedMotif: MOTIF_REMPLACE });
      (db.lignes as Ligne[]).push(jeton("L2", t2));
    };
    await revoquerLiensNonPartis(lien("L1"));
    expect(get("L1").revokedMotif).toBe(MOTIF_LIEN_NON_PARTI);
    await revoquerLiensNonPartis(lien("L2"));
    expect(vivants()).toEqual(["L0"]);
  });
});
