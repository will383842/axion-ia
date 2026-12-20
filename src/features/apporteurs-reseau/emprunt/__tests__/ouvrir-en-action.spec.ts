/** IMP-25 : « Agir comme lui… » depuis la fiche : motif + case obligatoires, rôle vérifié, journal. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  jar: new Map<string, { value: string }>(),
  session: null as unknown,
  traces: [] as Array<Record<string, unknown>>,
}));

vi.mock("server-only", () => ({}));
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  cache: <T>(f: T) => f,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (h.jar.has(n) ? { name: n, value: h.jar.get(n)!.value } : undefined),
    set: (n: string, value: string) => h.jar.set(n, { value }),
  }),
  headers: async () => ({ get: () => null }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
vi.mock("@/auth", () => ({ auth: async () => h.session }));
vi.mock("@/lib/admin-path", () => ({
  adminPath: (_l: string, sub = "") => `/fr/console-secrete${sub ? `/${sub}` : ""}`,
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("../../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: async () => ({ id: "x" }) },
    activityLog: {
      create: async (a: { data: Record<string, unknown> }) => {
        h.traces.push(a.data);
        return a.data;
      },
    },
  },
}));

import { ouvrirEmpruntEnActionAction } from "../commandes";
import { COOKIE_EMPRUNT, lireEmprunt } from "../jeton-emprunt";

const ADMIN = "aaaaaaaa-1111-4111-8111-111111111111";
const A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
async function redirection(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const m = /^NEXT_REDIRECT (.*)$/.exec((e as Error).message);
    if (m) return m[1]!;
    throw e;
  }
  throw new Error("pas de redirection");
}

beforeEach(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-de-plus-de-trente-deux-caracteres";
  h.jar = new Map();
  h.session = { user: { id: ADMIN, role: "admin" } };
  h.traces = [];
});

describe("ouvrirEmpruntEnActionAction", () => {
  const ok = { apporteurId: A, motif: "Reproduire un problème", confirmation: "oui" };
  it("ouvre l'emprunt en mode action et journalise le motif", async () => {
    const url = await redirection(ouvrirEmpruntEnActionAction(fd(ok)));
    expect(url).toBe(`/apporteur/dossier/${A}/voir-en-tant-que`);
    expect(lireEmprunt(h.jar.get(COOKIE_EMPRUNT)!.value, A)).toMatchObject({
      mode: "action",
      adminId: ADMIN,
    });
    expect(h.traces[0]).toMatchObject({
      action: "apporteur_reseau.emprunt_ouvert",
      changes: { mode: "action", motif: "Reproduire un problème" },
    });
  });
  it.each([
    ["sans case", { ...ok, confirmation: "" }],
    ["sans motif", { ...ok, motif: "" }],
    ["motif libre", { ...ok, motif: "Parce que" }],
  ])("%s : rien n'est posé, retour à la fiche", async (_n, champs) => {
    expect(await redirection(ouvrirEmpruntEnActionAction(fd(champs)))).toBe(
      `/fr/console-secrete/apporteurs/${A}`,
    );
    expect(h.jar.size).toBe(0);
    expect(h.traces).toEqual([]);
  });
  it.each(["responsable_qualite", "editor", "reader"])("rôle %s : page neutre", async (role) => {
    h.session = { user: { id: ADMIN, role } };
    expect(await redirection(ouvrirEmpruntEnActionAction(fd(ok)))).toBe(
      "/apporteur/dossier/retrouver",
    );
    expect(h.jar.size).toBe(0);
  });
});
