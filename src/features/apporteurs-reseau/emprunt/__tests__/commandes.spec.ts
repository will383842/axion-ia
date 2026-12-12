/**
 * « Voir en tant que » : les commandes (Server Actions) qui ouvrent, prolongent, font agir,
 * ramènent en consultation et quittent la session d'emprunt. VRAIES commandes, VRAI cookie signé.
 *
 * Verrouille : rôle non admin → rien n'est posé et la redirection ne révèle pas le préfixe
 * console ; cookie httpOnly + SameSite=Strict + limité au chemin de l'apporteur ; ouverture
 * journalisée sans le cookie ; « Agir comme lui » exige la case cochée ; on ne prolonge pas
 * l'emprunt d'un autre admin ; aucune redirection ouverte.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  jar: new Map<string, { value: string; options: Record<string, unknown> }>(),
  session: null as unknown,
  existe: true,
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
    set: (n: string, value: string, options: Record<string, unknown>) =>
      h.jar.set(n, { value, options }),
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
    apporteurReseau: { findUnique: async () => (h.existe ? { id: "x" } : null) },
    activityLog: {
      create: async (a: { data: Record<string, unknown> }) => {
        h.traces.push(a.data);
        return a.data;
      },
    },
  },
}));

import {
  agirCommeLuiAction,
  ouvrirEmpruntAction,
  prolongerEmpruntAction,
  quitterEmpruntAction,
  revenirConsultationAction,
} from "../commandes";
import { COOKIE_EMPRUNT, lireEmprunt } from "../jeton-emprunt";

const ADMIN = "aaaaaaaa-1111-4111-8111-111111111111";
const AUTRE_ADMIN = "bbbbbbbb-2222-4222-8222-222222222222";
const A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const BASE = `/apporteur/dossier/${A}/voir-en-tant-que`;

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
const cookie = () => h.jar.get(COOKIE_EMPRUNT);

beforeEach(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-de-plus-de-trente-deux-caracteres";
  h.jar = new Map();
  h.session = { user: { id: ADMIN, role: "admin" } };
  h.existe = true;
  h.traces = [];
});

describe("ouvrir", () => {
  it("admin : cookie httpOnly, Strict, limité à l'apporteur, 30 min ; ouverture journalisée", async () => {
    expect(
      await redirection(
        ouvrirEmpruntAction(
          fd({ apporteurId: A.toUpperCase(), sousChemin: "supports/kit-reseaux" }),
        ),
      ),
    ).toBe(`${BASE}/supports/kit-reseaux`);
    const c = cookie()!;
    expect(c.options).toMatchObject({
      httpOnly: true,
      sameSite: "strict",
      path: BASE,
      maxAge: 1800,
    });
    expect(lireEmprunt(c.value, A)).toMatchObject({
      adminId: ADMIN,
      apporteurId: A,
      mode: "consultation",
    });
    expect(h.traces).toHaveLength(1);
    expect(h.traces[0]).toMatchObject({
      adminUserId: ADMIN,
      action: "apporteur_reseau.emprunt_ouvert",
      targetId: A,
    });
    expect(JSON.stringify(h.traces)).not.toContain(c.value);
  });
  it.each(["responsable_qualite", "secretaire", "editor", "reader"])(
    "rôle %s : rien n'est posé, page neutre (jamais le préfixe console)",
    async (role) => {
      h.session = { user: { id: ADMIN, role } };
      const url = await redirection(ouvrirEmpruntAction(fd({ apporteurId: A })));
      expect(url).toBe("/apporteur/dossier/retrouver");
      expect(cookie()).toBeUndefined();
      expect(h.traces).toEqual([]);
    },
  );
  it("sans session : page neutre", async () => {
    h.session = null;
    expect(await redirection(ouvrirEmpruntAction(fd({ apporteurId: A })))).toBe(
      "/apporteur/dossier/retrouver",
    );
  });
  it("apporteur inconnu : rien n'est posé", async () => {
    h.existe = false;
    await redirection(ouvrirEmpruntAction(fd({ apporteurId: A })));
    expect(cookie()).toBeUndefined();
  });
  it("sous-chemin libre (redirection ouverte) : ignoré, accueil de l'espace", async () => {
    for (const s of ["//evil.example", "../../x", "https://evil.example", "a/b/c/d"]) {
      expect(await redirection(ouvrirEmpruntAction(fd({ apporteurId: A, sousChemin: s })))).toBe(
        BASE,
      );
    }
  });
});

describe("le bandeau", () => {
  beforeEach(async () => {
    await redirection(ouvrirEmpruntAction(fd({ apporteurId: A })));
    h.traces = [];
  });

  it("« Agir comme lui » sans la case cochée : reste en consultation", async () => {
    await redirection(agirCommeLuiAction(fd({ apporteurId: A })));
    expect(lireEmprunt(cookie()!.value, A)?.mode).toBe("consultation");
    expect(h.traces).toEqual([]);
  });
  it("« Agir comme lui » confirmé : mode action, journalisé, retour à la page", async () => {
    const url = await redirection(
      agirCommeLuiAction(fd({ apporteurId: A, confirmation: "oui", retour: `${BASE}/ma-page` })),
    );
    expect(url).toBe(`${BASE}/ma-page`);
    expect(lireEmprunt(cookie()!.value, A)?.mode).toBe("action");
    expect(h.traces[0]).toMatchObject({ action: "apporteur_reseau.emprunt_agir_active" });
    await redirection(revenirConsultationAction(fd({ apporteurId: A })));
    expect(lireEmprunt(cookie()!.value, A)?.mode).toBe("consultation");
  });
  it("retour hors de l'espace emprunté : ignoré", async () => {
    expect(
      await redirection(
        prolongerEmpruntAction(fd({ apporteurId: A, retour: "https://evil.example/" })),
      ),
    ).toBe(BASE);
    expect(
      await redirection(
        prolongerEmpruntAction(fd({ apporteurId: A, retour: `/apporteur/dossier/${A}/autre` })),
      ),
    ).toBe(BASE);
  });
  it("un autre admin ne prolonge pas, ne fait pas agir l'emprunt d'un collègue", async () => {
    const avant = cookie()!.value;
    h.session = { user: { id: AUTRE_ADMIN, role: "super_admin" } };
    expect(await redirection(prolongerEmpruntAction(fd({ apporteurId: A })))).toBe(
      "/apporteur/dossier/retrouver",
    );
    expect(await redirection(agirCommeLuiAction(fd({ apporteurId: A, confirmation: "oui" })))).toBe(
      "/apporteur/dossier/retrouver",
    );
    expect(cookie()!.value).toBe(avant);
  });
  it("quitter : cookie effacé, sortie journalisée, retour à la fiche console", async () => {
    expect(await redirection(quitterEmpruntAction(fd({ apporteurId: A })))).toBe(
      `/fr/console-secrete/apporteurs/${A}`,
    );
    expect(cookie()).toMatchObject({ value: "", options: { maxAge: 0, path: BASE } });
    expect(h.traces[0]).toMatchObject({ action: "apporteur_reseau.emprunt_quitte" });
  });
  it("quitter sans être admin : page neutre (le préfixe console n'est pas révélé)", async () => {
    h.session = null;
    expect(await redirection(quitterEmpruntAction(fd({ apporteurId: A })))).toBe(
      "/apporteur/dossier/retrouver",
    );
  });
});
