/** F2 (lot L4) : actions de la console « Types de collaborateur ». */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  role: "super_admin" as string | null,
  types: new Map<string, Record<string, unknown>>(),
  publiees: 0,
  setting: null as unknown,
  motif: null as string | null,
  purge: vi.fn(async (_c: string[], _r?: unknown, _x?: string) => ({})),
  journal: vi.fn(async (_a: unknown) => ({})),
  fiches: vi.fn(async (_t: string) => [] as string[]),
  revaliderFiches: vi.fn(async (_c: ReadonlyArray<string>, _x?: string) => undefined),
}));

vi.mock("@/auth", () => ({
  auth: async () => (m.role ? { user: { id: "admin-1", role: m.role } } : null),
}));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECT ${decodeURIComponent(u)}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({ revalidateAndPurge: m.purge }));
vi.mock("@/lib/equipe/hubs-type-lecture", async (orig) => ({
  ...(await orig<typeof import("@/lib/equipe/hubs-type-lecture")>()),
  cheminsFichesDeCategorie: m.fiches,
}));
vi.mock("@/lib/equipe/revalider", () => ({ revaliderFichesEquipe: m.revaliderFiches }));
vi.mock("@/server/equipe/types/slugs-hubs", () => ({
  motifAdresseHubPrise: async () => m.motif,
}));
const tx = {
  teamMemberType: {
    update: vi.fn(async ({ where, data }: { where: { slug: string }; data: object }) => {
      m.types.set(where.slug, { ...m.types.get(where.slug), ...data });
    }),
  },
  siteSetting: {
    findUnique: vi.fn(async () => m.setting),
    upsert: vi.fn(async ({ update }: { update: { value: unknown } }) => {
      m.setting = { value: update.value };
    }),
  },
};
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberType: {
      findUnique: vi.fn(
        async ({ where }: { where: { slug: string } }) => m.types.get(where.slug) ?? null,
      ),
      create: vi.fn(async ({ data }: { data: { slug: string } }) => {
        m.types.set(data.slug, data);
      }),
    },
    teamMember: { count: vi.fn(async () => m.publiees) },
    activityLog: { create: m.journal },
    $transaction: async (f: (t: typeof tx) => Promise<unknown>) => f(tx),
  },
}));

import { creerTypeAction, modifierTypeAction } from "../types";

const RETOUR = "/fr/admin-x/collaborateurs/types";

function form(o: Record<string, string>): FormData {
  const fd = new FormData();
  fd.set("retour", RETOUR);
  fd.set("hubSlug", "comptabilite");
  fd.set("libelleInterne", "Comptable");
  fd.set("libellePublic", "Comptabilité");
  fd.set("titreHub", "Les collaborateurs d’Axion-IA.com qui tiennent vos comptes");
  fd.set("jetonCouleur", "sage");
  fd.set("forme", "carre");
  fd.set("ordre", "70");
  fd.set("actif", "on");
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  m.role = "super_admin";
  m.types = new Map([
    ["apporteur", { slug: "apporteur", hubSlug: "mise-en-relation", actif: true }],
  ]);
  m.publiees = 0;
  m.setting = null;
  m.motif = null;
});

describe("créer un type", () => {
  it("super administrateur : créé, journalisé, hub purgé", async () => {
    await expect(creerTypeAction(form({ slug: "comptable" }))).rejects.toThrow(
      `REDIRECT ${RETOUR}?ok=comptable`,
    );
    expect(m.types.get("comptable")).toMatchObject({
      hubSlug: "comptabilite",
      updatedByAdminId: "admin-1",
    });
    expect(m.journal).toHaveBeenCalledOnce();
    expect(m.purge.mock.calls[0]![0]).toContain("/fr/equipe/comptabilite");
  });

  it("créer un type revalide les fiches de ce type (niveau 3 du fil), après la purge des hubs", async () => {
    m.fiches.mockResolvedValueOnce(["/fr/equipe/camille", "/fr/equipe/lea"]);
    await expect(creerTypeAction(form({ slug: "comptable" }))).rejects.toThrow("?ok=comptable");
    expect(m.fiches).toHaveBeenCalledWith("comptable");
    expect(m.revaliderFiches).toHaveBeenCalledWith(
      ["/fr/equipe/camille", "/fr/equipe/lea"],
      "equipe-fiches-du-type",
    );
  });

  it("la revalidation des fiches ne bloque jamais la création", async () => {
    m.fiches.mockRejectedValueOnce(new Error("base indisponible"));
    await expect(creerTypeAction(form({ slug: "comptable" }))).rejects.toThrow("?ok=comptable");
  });

  it("administrateur simple : refusé, rien n'est écrit", async () => {
    m.role = "admin";
    await expect(creerTypeAction(form({ slug: "comptable" }))).rejects.toThrow(
      "super administrateur",
    );
    expect(m.types.has("comptable")).toBe(false);
  });

  it("adresse en collision (fiche, auteur, autre type…) : refusée", async () => {
    m.motif = "Adresse déjà prise par la page d'une personne.";
    await expect(
      creerTypeAction(form({ slug: "comptable", hubSlug: "camille-lyon" })),
    ).rejects.toThrow("page d'une personne");
    expect(m.types.has("comptable")).toBe(false);
  });

  it("type existant ou texte public interdit : refusé", async () => {
    await expect(creerTypeAction(form({ slug: "apporteur" }))).rejects.toThrow("existe déjà");
    await expect(
      creerTypeAction(form({ slug: "comptable", titreHub: "Notre réseau de comptables" })),
    ).rejects.toThrow("réseau");
  });
});

describe("modifier un type", () => {
  beforeEach(() => {
    m.types.set("comptable", { slug: "comptable", hubSlug: "comptabilite", actif: true });
  });

  it("renommer le libellé public : le hub suit, sans travail à la main", async () => {
    await expect(
      modifierTypeAction(form({ typeSlug: "comptable", libellePublic: "Comptes et gestion" })),
    ).rejects.toThrow("?ok=comptable");
    expect(m.types.get("comptable")).toMatchObject({ libellePublic: "Comptes et gestion" });
  });

  it("adresse figée quand le hub a une fiche publiée, sauf « forcer »", async () => {
    m.publiees = 1;
    await expect(
      modifierTypeAction(form({ typeSlug: "comptable", hubSlug: "gestion" })),
    ).rejects.toThrow("Adresse figée");
    expect(m.types.get("comptable")).toMatchObject({ hubSlug: "comptabilite" });
  });

  it("changement forcé : l'ancienne adresse est notée pour la 301, les deux sont purgées", async () => {
    m.publiees = 1;
    await expect(
      modifierTypeAction(form({ typeSlug: "comptable", hubSlug: "gestion", forcer: "on" })),
    ).rejects.toThrow("?ok=comptable");
    expect(m.types.get("comptable")).toMatchObject({ hubSlug: "gestion" });
    expect(m.setting).toEqual({ value: { adresses: { comptabilite: "comptable" } } });
    const chemins = m.purge.mock.calls[0]![0] as string[];
    expect(chemins).toEqual(
      expect.arrayContaining(["/fr/equipe/gestion", "/fr/equipe/comptabilite"]),
    );
  });

  it("désactiver : actif = false", async () => {
    const fd = form({ typeSlug: "comptable" });
    fd.delete("actif");
    await expect(modifierTypeAction(fd)).rejects.toThrow("?ok=comptable");
    expect(m.types.get("comptable")).toMatchObject({ actif: false });
  });
});
