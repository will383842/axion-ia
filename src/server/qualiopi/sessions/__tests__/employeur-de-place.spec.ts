// @vitest-environment node
/** L'employeur d'une place : l'entreprise de la session en intra, et figé par une convention émise. */
import { describe, expect, it } from "vitest";

import { refusEmployeurDePlace } from "../employeur-de-place";

type Tx = Parameters<typeof refusEmployeurDePlace>[0];
interface Decor {
  readonly actuel?: string | null;
  readonly inter?: boolean;
  readonly session?: string | null;
  readonly conventions?: readonly unknown[];
  /** absorbée → absorbante */
  readonly fusions?: Readonly<Record<string, string>>;
}

function fausseTx(p: Decor) {
  const journal: string[] = [];
  const tx = {
    $queryRaw: async (sql: TemplateStringsArray) => {
      journal.push(sql.join("?"));
      return [];
    },
    enrollment: {
      findUnique: async () => {
        journal.push("place");
        return { sessionId: "s", clientId: p.actuel ?? null };
      },
    },
    trainingSession: {
      findUnique: async () => {
        journal.push("session");
        return {
          interEntreprises: p.inter ?? false,
          clientId: p.session === undefined ? "a" : p.session,
        };
      },
    },
    documentGenere: { findMany: async () => p.conventions ?? [] },
    clientFusion: {
      findFirst: async ({ where }: { where: { absorbeId: string; defaiteLe: null } }) => {
        const absorbantId = p.fusions?.[where.absorbeId];
        return absorbantId === undefined ? null : { absorbantId };
      },
    },
  };
  return { tx: tx as unknown as Tx, journal };
}
const vers = (nouveau: string | null, p: Decor = {}) =>
  refusEmployeurDePlace(fausseTx(p).tx, "e", nouveau);

describe("session intra : l'employeur est l'entreprise de la session, ou vide", () => {
  it("un autre employeur est refusé, avec quoi faire", async () => {
    expect(await vers("b")).toMatch(/intra-entreprise.*Choisissez l'entreprise de la session/);
    expect(await vers("b", { actuel: "a" })).toMatch(/intra-entreprise/);
  });

  it("l'entreprise de la session, ou aucun employeur : permis", async () => {
    expect(await vers("a")).toBeNull();
    expect(await vers(null, { actuel: "a" })).toBeNull();
    // Sans entreprise de session, il n'y a rien à contredire.
    expect(await vers("b", { session: null })).toBeNull();
  });

  it("une donnée ancienne incohérente ne bloque ni les autres champs, ni sa correction", async () => {
    expect(await vers("b", { actuel: "b", conventions: [{ metadata: null }] })).toBeNull();
    expect(await vers("a", { actuel: "b" })).toBeNull();
    expect(await vers(null, { actuel: "b" })).toBeNull();
    expect(await vers("c", { actuel: "b" })).toMatch(/intra-entreprise/);
  });

  it("deux fiches fusionnées sont la même entreprise, une boucle ne bloque pas", async () => {
    expect(await vers("b", { fusions: { a: "b" } })).toBeNull();
    expect(await vers("c", { fusions: { a: "b", b: "c" } })).toBeNull();
    expect(await vers("b", { fusions: { a: "c" } })).toMatch(/intra-entreprise/);
    expect(await vers("d", { fusions: { a: "b", b: "a" } })).toMatch(/intra-entreprise/);
  });
});

describe("session inter", () => {
  it("n'importe quel employeur, tant qu'aucune convention n'est émise", async () => {
    expect(await vers("b", { inter: true })).toBeNull();
    expect(await vers("b", { inter: true, actuel: "a" })).toBeNull();
  });
});

describe("une convention émise nomme les inscrits", () => {
  const conventions = [{ metadata: {} }];

  it.each<[string | null, string | null]>([
    ["a", "b"],
    ["b", "a"],
    ["b", null],
    [null, "b"],
  ])("%s vers %s : refusé", async (actuel, nouveau) => {
    expect(await vers(nouveau, { inter: true, actuel, conventions })).toMatch(/convention/);
  });

  it("renseigner l'entreprise de la session ne retire rien à personne", async () => {
    expect(await vers("a", { conventions })).toBeNull();
    expect(await vers("b", { inter: true, session: null, conventions })).toBeNull();
  });

  it.each([{ specimen: true }, { renderData: { data: { estSpecimen: true } } }])(
    "un spécimen ne compte pas : %j",
    async (metadata) => {
      const p = { inter: true, actuel: "a", conventions: [{ metadata }] };
      expect(await vers("b", p)).toBeNull();
      expect(await vers("b", { ...p, conventions: [{ metadata }, { metadata: null }] })).toMatch(
        /convention/,
      );
    },
  );
});

it("la session est verrouillée avant la place, et chacune avant sa relecture", async () => {
  const { tx, journal } = fausseTx({});
  await refusEmployeurDePlace(tx, "e", "a");
  expect(journal).toEqual([
    "place",
    expect.stringMatching(/"training_sessions".*FOR SHARE$/),
    expect.stringMatching(/"enrollments".*FOR UPDATE$/),
    "session",
    "place",
  ]);
});
