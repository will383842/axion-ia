/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  actif: vi.fn(),
  signaler: vi.fn(),
  evenementCree: vi.fn(),
  evenements: vi.fn(),
  membres: vi.fn(),
  provisoires: vi.fn(),
  indexables: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findMany: h.membres },
    teamMemberEvent: { create: h.evenementCree, findMany: h.evenements },
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { signalementMoteurs: "equipe.signalement_moteurs" },
  interrupteurEquipeActif: h.actif,
}));
vi.mock("@/lib/indexnow", () => ({ signalerAuxMoteurs: h.signaler }));
vi.mock("@/lib/equipe/provisoire-lecture", () => ({
  listFichesProvisoires: h.provisoires,
  generiquesIndexables: h.indexables,
}));

import { SITE_URL } from "@/lib/site-url";
import { annoncerPages, rattraperAnnonces, type PageAAnnoncer } from "../annonce-moteurs";

const accepte = {
  indexnow: { accepted: "https://exemple.invalid", attempts: [] },
  bing: { configured: true, failed: 0, submitted: 3, echecs: [] },
};
const refuse = {
  indexnow: { accepted: null, attempts: [], echecs: [] },
  bing: { configured: true, failed: 3, submitted: 0, echecs: [] },
};
const page = (n: number): PageAAnnoncer => ({
  memberId: `m${n}`,
  slug: `page-${n}`,
  zone: ["/fr/equipe/region-commune"],
  page: "generique",
});
const details = () => h.evenementCree.mock.calls.map((c) => c[0].data);

beforeEach(() => {
  vi.clearAllMocks();
  h.actif.mockResolvedValue(true);
  h.signaler.mockResolvedValue(accepte);
  h.evenementCree.mockResolvedValue({});
  h.evenements.mockResolvedValue([]);
  h.membres.mockResolvedValue([]);
  h.provisoires.mockResolvedValue([]);
  h.indexables.mockResolvedValue(true);
});

describe("annoncerPages", () => {
  it("interrupteur éteint : rien n'est envoyé ni écrit", async () => {
    h.actif.mockResolvedValue(false);
    await annoncerPages([page(1)]);
    expect(h.signaler).not.toHaveBeenCalled();
    expect(h.evenementCree).not.toHaveBeenCalled();
  });

  it("accepté : un seul appel pour N pages, URL dédoublonnées, un événement par fiche", async () => {
    await annoncerPages([page(1), page(2)]);
    expect(h.signaler).toHaveBeenCalledTimes(1);
    const [host, , urls, label] = h.signaler.mock.calls[0]!;
    expect(host).toBe(SITE_URL.replace(/^https?:\/\//, ""));
    expect(label).toBe("equipe");
    expect(urls).toEqual([
      `${SITE_URL}/fr/equipe/page-1`,
      `${SITE_URL}/fr/equipe`,
      `${SITE_URL}/sitemaps/images-equipe.xml`,
      `${SITE_URL}/fr/equipe/region-commune`,
      `${SITE_URL}/fr/equipe/page-2`,
    ]);
    expect(details()).toHaveLength(2);
    expect(details()[0]).toEqual({
      memberId: "m1",
      action: "mise_en_ligne_signalee",
      actor: "systeme",
      details: { page: "generique", moteurs: true, indexnow: "accepte", bing: "accepte" },
    });
  });

  it("refusé : statut « refuse »", async () => {
    h.signaler.mockResolvedValue(refuse);
    await annoncerPages([page(1)]);
    expect(details()[0]!.details).toMatchObject({ indexnow: "refuse", bing: "refuse" });
  });

  it("exception : statut « inconnu », rien ne remonte", async () => {
    h.signaler.mockRejectedValue(new Error("réseau"));
    h.evenementCree.mockRejectedValue(new Error("base"));
    await expect(annoncerPages([page(1)])).resolves.toBeDefined();
    expect(details()[0]!.details).toMatchObject({ indexnow: "inconnu", bing: "inconnu" });
  });

  it("aucune page : aucun envoi", async () => {
    await annoncerPages([]);
    expect(h.signaler).not.toHaveBeenCalled();
  });
});

const J = (n: number) => new Date(Date.UTC(2026, 10, n));
const publiee = (id: string, p: Record<string, unknown> = {}) => ({
  id,
  slug: `def-${id}`,
  category: "developpeur",
  firstName: "Camille",
  jobTitle: "Développeuse",
  skills: [],
  languages: [],
  photoKind: "avatar",
  updatedAt: J(1),
  departmentCode: null,
  citySlug: null,
  afficherVille: false,
  validatedAt: J(10),
  publishedAt: J(1),
  ...p,
});
const evt = (memberId: string, createdAt: Date, d: Record<string, unknown>) => ({
  memberId,
  createdAt,
  details: d,
});
/** La même lecture de fiches sert aux définitives (par statut) et aux génériques (par adresse). */
function base(
  definitives: unknown[],
  generiques: Array<{ id: string; slug: string; le: Date }> = [],
) {
  h.membres.mockImplementation(async (a: { where: { status?: string } }) =>
    a.where.status === "publie"
      ? definitives
      : generiques.map((g) => ({
          id: g.id,
          slug: g.slug,
          departmentCode: "38",
          citySlug: null,
          afficherVille: false,
        })),
  );
  h.provisoires.mockResolvedValue(
    generiques.map((g) => ({
      slug: g.slug,
      departementCode: "38",
      ville: null,
      provisoireEnLigneAt: g.le,
    })),
  );
}
const envoyees = () => details().map((d) => d.memberId);

describe("rattraperAnnonces", () => {
  it("interrupteur éteint : aucune lecture", async () => {
    h.actif.mockResolvedValue(false);
    await rattraperAnnonces();
    expect(h.membres).not.toHaveBeenCalled();
    expect(h.provisoires).not.toHaveBeenCalled();
    expect(h.signaler).not.toHaveBeenCalled();
  });

  it("génériques et définitives en un seul envoi ; les définitives sans effacement demandé", async () => {
    base([publiee("d1")], [{ id: "g1", slug: "gen-g1", le: J(5) }]);
    await rattraperAnnonces();
    expect(h.signaler).toHaveBeenCalledTimes(1);
    expect(envoyees()).toEqual(["g1", "d1"]);
    expect(details().map((d) => d.details.page)).toEqual(["generique", "definitive"]);
    const where = h.membres.mock.calls.find((c) => c[0].where.status === "publie")![0].where;
    expect(where).toEqual({ status: "publie", erasureRequestedAt: null });
  });

  it("coupe-circuit des génériques : seules les définitives partent", async () => {
    h.indexables.mockResolvedValue(false);
    base([publiee("d1")], [{ id: "g1", slug: "gen-g1", le: J(5) }]);
    await rattraperAnnonces();
    expect(h.provisoires).not.toHaveBeenCalled();
    expect(envoyees()).toEqual(["d1"]);
  });

  it.each([
    ["accepté", { moteurs: true, indexnow: "accepte", bing: "refuse" }],
    ["inconnu", { moteurs: true, indexnow: "inconnu", bing: "inconnu" }],
    ["ancien format", { moteurs: true }],
  ])("déjà annoncée (%s) : rien", async (_n, d) => {
    base([publiee("d1")]);
    h.evenements.mockResolvedValue([evt("d1", J(11), d)]);
    await rattraperAnnonces();
    expect(h.signaler).not.toHaveBeenCalled();
  });

  it.each([
    ["non_tente", { moteurs: false, indexnow: "non_tente", bing: "non_tente" }],
    ["ancien format sans envoi", { moteurs: false }],
  ])("%s ne compte pas", async (_n, d) => {
    base([publiee("d1")]);
    h.evenements.mockResolvedValue([evt("d1", J(11), d), evt("d1", J(12), d), evt("d1", J(13), d)]);
    await rattraperAnnonces();
    expect(envoyees()).toEqual(["d1"]);
  });

  it("événement antérieur à la date de départ : ignoré (validatedAt, sinon publishedAt)", async () => {
    base([publiee("d1"), publiee("d2", { validatedAt: null, publishedAt: J(20) })]);
    h.evenements.mockResolvedValue([
      evt("d1", J(9), { moteurs: true, indexnow: "accepte" }),
      evt("d2", J(19), { moteurs: true, indexnow: "accepte" }),
    ]);
    await rattraperAnnonces();
    expect(envoyees()).toEqual(["d1", "d2"]);
  });

  it("uniquement des refus : on réessaie, trois refus au plus", async () => {
    const r = { moteurs: true, indexnow: "refuse", bing: "refuse" };
    base([publiee("d1"), publiee("d2")]);
    h.evenements.mockResolvedValue([
      evt("d1", J(11), r),
      evt("d1", J(12), r),
      evt("d2", J(11), r),
      evt("d2", J(12), r),
      evt("d2", J(13), r),
    ]);
    await rattraperAnnonces();
    expect(envoyees()).toEqual(["d1"]);
  });

  it("100 pages au plus, les plus anciennes d'abord", async () => {
    base(
      Array.from({ length: 105 }, (_, i) =>
        publiee(`d${i}`, { validatedAt: new Date(Date.UTC(2026, 10, 30) - i * 3_600_000) }),
      ),
    );
    await rattraperAnnonces();
    expect(h.signaler).toHaveBeenCalledTimes(1);
    expect(envoyees()).toHaveLength(100);
    expect(envoyees()[0]).toBe("d104");
    expect(envoyees()).not.toContain("d0");
  });

  it("second passage : zéro envoi", async () => {
    base([publiee("d1")], [{ id: "g1", slug: "gen-g1", le: J(5) }]);
    const journal: unknown[] = [];
    h.evenementCree.mockImplementation(async (a: { data: Record<string, unknown> }) => {
      journal.push({ ...a.data, createdAt: J(25) });
    });
    h.evenements.mockImplementation(async () => journal);
    await rattraperAnnonces();
    await rattraperAnnonces();
    expect(h.signaler).toHaveBeenCalledTimes(1);
  });
});

describe("défauts de relecture", () => {
  it("D1 : réaffichée après l'annonce, la page est annoncée de nouveau", async () => {
    base([], [{ id: "g1", slug: "gen-g1", le: J(5) }]);
    const annonce = evt("g1", J(6), { moteurs: true, indexnow: "accepte" });
    const revenue = { memberId: "g1", createdAt: J(9), action: "provisoire.reaffichee" };
    h.evenements.mockResolvedValue([annonce, revenue]);
    await rattraperAnnonces();
    expect(envoyees()).toEqual(["g1"]);
  });

  it("D2 : envoi non tenté des deux côtés : aucune trace, rien d'annoncé", async () => {
    h.signaler.mockResolvedValue({ indexnow: null, bing: { configured: false } });
    await expect(annoncerPages([page(1)])).resolves.toEqual({ annoncees: 0 });
    expect(h.evenementCree).not.toHaveBeenCalled();
  });

  describe("D3 : attente du résultat", () => {
    afterEach(() => vi.useRealTimers());
    const lent = (ms: number) =>
      h.signaler.mockImplementation(() => new Promise((r) => setTimeout(() => r(accepte), ms)));
    const statut = () => (details()[0]!.details as { indexnow: string }).indexnow;

    it("contresignature : 8 s", async () => {
      vi.useFakeTimers();
      lent(30_000);
      const p = annoncerPages([page(1)]);
      await vi.advanceTimersByTimeAsync(30_000);
      await p;
      expect(statut()).toBe("inconnu");
    });

    it("rattrapage : 90 s", async () => {
      vi.useFakeTimers();
      lent(60_000);
      base([publiee("d1")]);
      const p = rattraperAnnonces();
      await vi.advanceTimersByTimeAsync(90_000);
      await p;
      expect(statut()).toBe("accepte");
    });
  });

  it("D4 : revalidation encore à faire : écartée, puis reprise une fois faite", async () => {
    base([], [{ id: "g1", slug: "gen-g1", le: J(5) }]);
    const aFaire = { memberId: "g1", createdAt: J(5), action: "provisoire.revalidation_a_faire" };
    const faite = { memberId: "g1", createdAt: J(6), action: "provisoire.revalidation_faite" };
    h.evenements.mockResolvedValue([aFaire]);
    await rattraperAnnonces();
    expect(h.signaler).not.toHaveBeenCalled();
    h.evenements.mockResolvedValue([aFaire, faite]);
    await rattraperAnnonces();
    expect(envoyees()).toEqual(["g1"]);
  });

  it("D5 : définitive au slug non indexable : écartée", async () => {
    base([publiee("d1"), publiee("x", { slug: "questionnaire" }), publiee("m", { slug: "manon" })]);
    await rattraperAnnonces();
    expect(envoyees()).toEqual(["d1"]);
  });
});

describe("passage quotidien et worker", () => {
  const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf-8");

  it("l'étape « annonce-moteurs » suit « pages-provisoires-masquees »", () => {
    const src = lire("src/features/apporteurs-reseau/passage-quotidien.ts");
    const etape = (nom: string) => src.search(new RegExp(`\\[\\s*"${nom}",\\s*async`));
    expect(etape("annonce-moteurs")).toBeGreaterThan(etape("pages-provisoires-masquees"));
    expect(etape("pages-provisoires-masquees")).toBeGreaterThan(-1);
    expect(etape("pages-equipe-invitations")).toBeGreaterThan(etape("annonce-moteurs"));
  });

  it("le module n'importe ni server-only ni next/*", () => {
    const src = lire("src/server/equipe/annonce-moteurs.ts");
    expect(src).not.toMatch(/^\s*import\s+["']server-only["']/m);
    expect(src).not.toMatch(/from ["']next\//);
  });
});
