/**
 * @vitest-environment node
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMember: { findFirst: m.findFirst }, siteSetting: { findMany: m.findMany } },
}));

const racine = mkdtempSync(join(tmpdir(), "equipe-photo-route-"));
process.env["TEAM_PHOTO_PUBLIC_PATH"] = racine;
const J = "1a2b3c4d" + "e".repeat(24);
writeFileSync(join(racine, `${J}-p1024.webp`), "octets-webp");
writeFileSync(join(racine, `${J}-p1024.avif`), "octets-avif");
writeFileSync(join(racine, `${J}-p1024-l.webp`), "octets-avec-logo");

import { GET } from "./route";
import { viderCacheInterrupteursEquipe } from "@/server/equipe/interrupteurs";

// Interrupteur `equipe.logo_photo` ÉTEINT par défaut : l'adresse servie est celle d'avant (sans `l2`).
const NOM = "camille-lyon-collaboratrice-axion-ia-1a2b3c4d-1024";
const NOM_L2 = "camille-lyon-collaboratrice-axion-ia-1a2b3c4d-l2-1024";
const NOM_ANCIEN = NOM;
const allumer = (actif: boolean) => {
  viderCacheInterrupteursEquipe();
  m.findMany.mockResolvedValue(
    actif
      ? [
          {
            key: "equipe.logo_photo",
            value: { actif: true, depuis: "2026-12-07T10:00:00.000Z" },
            updatedAt: null,
            updatedByAdminId: null,
          },
        ]
      : [],
  );
};
const appel = (fichier: string) =>
  GET(new Request("http://x"), { params: Promise.resolve({ fichier }) });

const ok = {
  slug: "camille-lyon",
  status: "publie",
  category: "apporteur",
  photoKind: "reelle",
  photoConsentAt: new Date(),
  erasureRequestedAt: null,
  photoUrl256: `/api/equipe/photo/${J}/256`,
  photoUrl1024: `/api/equipe/photo/${J}/1024`,
  apporteurReseauId: "app-1",
  photoValideeAt: new Date(),
  categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
};
const ancienSlugUniquement = () =>
  m.findFirst.mockImplementation(
    async (q: { where: { slug?: string; previousSlugs?: unknown } }) =>
      q.where.previousSlugs ? { ...ok, slug: "camille-nantes" } : null,
  );

beforeEach(() => {
  m.findFirst.mockReset();
  allumer(false);
  delete process.env["DATABASE_URL"];
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

describe("GET /equipe/photo/[fichier]", () => {
  it("(1) fiche publiée : 200, image/webp, octets du bon fichier, cache court", async () => {
    m.findFirst.mockResolvedValue(ok);
    const r = await appel(`${NOM}.webp`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/webp");
    expect(r.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await r.arrayBuffer()).toString()).toBe("octets-webp");
    // interrupteur du logo éteint (aucun réglage) : la variante avec logo n'est pas servie
  });

  it("(1b) ETag fort, 304 sur If-None-Match identique, 200 si l'ETag diffère", async () => {
    m.findFirst.mockResolvedValue(ok);
    const r = await appel(`${NOM}.webp`);
    const etag = r.headers.get("etag");
    expect(etag).toBe('"1a2b3c4d-1024-webp-n"');
    const get = (inm: string) =>
      GET(new Request("http://x", { headers: { "If-None-Match": inm } }), {
        params: Promise.resolve({ fichier: `${NOM}.webp` }),
      });
    const r304 = await get(etag as string);
    expect(r304.status).toBe(304);
    expect(r304.headers.get("etag")).toBe(etag);
    expect(r304.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300");
    expect(await r304.text()).toBe("");
    const r200 = await get('"autre"');
    expect(r200.status).toBe(200);
    expect(Buffer.from(await r200.arrayBuffer()).toString()).toBe("octets-webp");
  });

  it("(2) avif : image/avif", async () => {
    m.findFirst.mockResolvedValue(ok);
    const r = await appel(`${NOM}.avif`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/avif");
    expect(Buffer.from(await r.arrayBuffer()).toString()).toBe("octets-avif");
  });

  it.each([
    ["fiche retirée", { status: "retire" }],
    ["effacement demandé", { erasureRequestedAt: new Date() }],
    ["photo non validée", { photoValideeAt: null }],
    ["sans consentement", { photoConsentAt: null }],
    ["photo avatar", { photoKind: "avatar" }],
    ["sans jeton lisible", { photoUrl256: null }],
  ])("(3) 404 : %s", async (_n, over) => {
    m.findFirst.mockResolvedValue({ ...ok, ...over });
    expect((await appel(`${NOM}.webp`)).status).toBe(404);
  });

  it("(3 bis) fiche inconnue : 404", async () => {
    m.findFirst.mockResolvedValue(null);
    expect((await appel(`${NOM}.webp`)).status).toBe(404);
  });

  it("(4) version fausse : 404", async () => {
    m.findFirst.mockResolvedValue(ok);
    expect((await appel(`${NOM.replace("1a2b3c4d", "ffffffff")}.webp`)).status).toBe(404);
  });

  it("(5) mot faux : 301 vers le bon mot, et la cible est servie (aucune boucle)", async () => {
    m.findFirst.mockResolvedValue(ok);
    const r = await appel(`${NOM.replace("collaboratrice", "collaborateur")}.webp`);
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe(`/equipe/photo/${NOM}.webp`);
    expect(r.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300");
    const suite = await appel(`${NOM}.webp`);
    expect(suite.status).toBe(200);
    expect(suite.headers.get("location")).toBeNull();
  });

  it("(5b) sans réponse : le mot neutre est « collaborateur », l'autre redirige vers lui", async () => {
    m.findFirst.mockResolvedValue({ ...ok, categoryAnswers: {} });
    const r = await appel(`${NOM}.webp`);
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe(
      `/equipe/photo/${NOM.replace("collaboratrice", "collaborateur")}.webp`,
    );
  });

  it("(5c) mot faux et `l2` interrupteur éteint : une seule redirection vers la cible servie", async () => {
    m.findFirst.mockResolvedValue(ok);
    const r = await appel(`${NOM_L2.replace("collaboratrice", "collaborateur")}.webp`);
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe(`/equipe/photo/${NOM}.webp`);
  });

  it("(5d) mot faux et interrupteur allumé : cible `l2`, servie", async () => {
    allumer(true);
    m.findFirst.mockResolvedValue(ok);
    const r = await appel(`${NOM.replace("collaboratrice", "collaborateur")}.webp`);
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe(`/equipe/photo/${NOM_L2}.webp`);
    expect((await appel(`${NOM_L2}.webp`)).status).toBe(200);
  });

  it.each([
    ["version fausse", {}, "ffffffff"],
    ["photo non validée", { photoValideeAt: null }, "1a2b3c4d"],
    ["sans consentement", { photoConsentAt: null }, "1a2b3c4d"],
  ])("(5e) mot faux et %s : 404, pas de redirection", async (_n, over, version) => {
    m.findFirst.mockResolvedValue({ ...ok, ...over });
    const nom = NOM.replace("collaboratrice", "collaborateur").replace("1a2b3c4d", version);
    expect((await appel(`${nom}.webp`)).status).toBe(404);
  });

  it.each([
    ["../../etc/passwd"],
    [`${NOM}.webp/../x`],
    [`Camille-lyon-collaboratrice-axion-ia-1a2b3c4d-1024.webp`],
    [`${NOM}.png`],
    [""],
  ])("(6) 404 sans requête en base : %s", async (nom) => {
    expect((await appel(nom)).status).toBe(404);
    expect(m.findFirst).not.toHaveBeenCalled();
  });

  it("(7) base stub : 404 sans requête", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect((await appel(`${NOM}.webp`)).status).toBe(404);
    expect(m.findFirst).not.toHaveBeenCalled();
  });

  it("base en erreur : 404", async () => {
    m.findFirst.mockRejectedValue(new Error("P2021"));
    expect((await appel(`${NOM}.webp`)).status).toBe(404);
  });

  it("fichier absent du disque : 404", async () => {
    m.findFirst.mockResolvedValue(ok);
    expect((await appel(`${NOM.replace("-1024", "-640")}.webp`)).status).toBe(404);
  });

  it("la requête ne sélectionne que des fiches publiées sans effacement", async () => {
    m.findFirst.mockResolvedValue(ok);
    await appel(`${NOM}.webp`);
    expect(m.findFirst.mock.calls[0]?.[0].where).toEqual({
      slug: "camille-lyon",
      status: "publie",
      erasureRequestedAt: null,
    });
  });
});

describe("ancienne adresse après un changement de ville", () => {
  const ancien = "camille-lyon-collaboratrice-axion-ia-1a2b3c4d-1024.webp";

  it("même version, même mot : 301 vers la nouvelle adresse (éteint : sans `l2`)", async () => {
    ancienSlugUniquement();
    const r = await appel(ancien);
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe(
      "/equipe/photo/camille-nantes-collaboratrice-axion-ia-1a2b3c4d-1024.webp",
    );
    expect(r.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300");
    const q = m.findFirst.mock.calls[1]?.[0];
    expect(q.where).toEqual({
      previousSlugs: { has: "camille-lyon" },
      status: "publie",
      erasureRequestedAt: null,
    });
  });

  it("autre version (photo remplacée) : 404", async () => {
    ancienSlugUniquement();
    expect((await appel(ancien.replace("1a2b3c4d", "00000000"))).status).toBe(404);
  });

  it("mot faux : 301 vers la nouvelle adresse au bon mot", async () => {
    ancienSlugUniquement();
    const r = await appel(ancien.replace("collaboratrice", "collaborateur"));
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe(
      "/equipe/photo/camille-nantes-collaboratrice-axion-ia-1a2b3c4d-1024.webp",
    );
  });

  it("fiche retirée : 404", async () => {
    m.findFirst.mockResolvedValue(null);
    expect((await appel(ancien)).status).toBe(404);
  });

  it("photo non affichable : 404", async () => {
    m.findFirst.mockImplementation(async (q: { where: { previousSlugs?: unknown } }) =>
      q.where.previousSlugs ? { ...ok, slug: "camille-nantes", photoValideeAt: null } : null,
    );
    expect((await appel(ancien)).status).toBe(404);
  });
});

describe("ancien nom de ville, interrupteur allumé : la cible porte `l2`", () => {
  it("301 vers l'adresse `l2` de la nouvelle ville", async () => {
    allumer(true);
    ancienSlugUniquement();
    const r = await appel("camille-lyon-collaboratrice-axion-ia-1a2b3c4d-1024.webp");
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe(
      "/equipe/photo/camille-nantes-collaboratrice-axion-ia-1a2b3c4d-l2-1024.webp",
    );
  });
});

describe("interrupteur ALLUMÉ : l'ancienne adresse (sans `l2`) redirige en 301 vers `l2`", () => {
  beforeEach(() => allumer(true));

  it("fiche publiée : 301 vers la nouvelle adresse, mêmes largeur et format", async () => {
    m.findFirst.mockResolvedValue(ok);
    for (const [l, f] of [
      [1024, "webp"],
      [640, "avif"],
    ] as const) {
      const r = await appel(`${NOM_ANCIEN.replace("1024", String(l))}.${f}`);
      expect(r.status).toBe(301);
      expect(r.headers.get("location")).toBe(
        `/equipe/photo/camille-lyon-collaboratrice-axion-ia-1a2b3c4d-l2-${l}.${f}`,
      );
    }
  });

  it("vignette carrée 256 : jamais de logo, l'adresse `l2` redirige en 301 vers l'adresse sans logo", async () => {
    m.findFirst.mockResolvedValue(ok);
    const r = await appel(`${NOM_L2.replace("1024", "256")}.webp`);
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe(
      "/equipe/photo/camille-lyon-collaboratrice-axion-ia-1a2b3c4d-256.webp",
    );
    // La cible ne redirige pas : elle répond (304 sur son ETag « sans logo »), jamais par une redirection.
    const suite = await GET(
      new Request("http://x", { headers: { "if-none-match": '"1a2b3c4d-256-webp-n"' } }),
      { params: Promise.resolve({ fichier: `${NOM_ANCIEN.replace("1024", "256")}.webp` }) },
    );
    expect(suite.status).toBe(304);
  });

  it("la cible est servie (200) et ne redirige pas : aucune boucle", async () => {
    m.findFirst.mockResolvedValue(ok);
    const r = await appel(`${NOM_ANCIEN}.webp`);
    const cible = (r.headers.get("location") ?? "").replace("/equipe/photo/", "");
    expect(cible).toContain("-l2-");
    const suite = await appel(cible);
    expect(suite.status).toBe(200);
    expect(suite.headers.get("location")).toBeNull();
  });

  it("l'adresse `l2` est servie en 200", async () => {
    m.findFirst.mockResolvedValue(ok);
    expect((await appel(`${NOM_L2}.webp`)).status).toBe(200);
  });

  it("fiche non publiée ou inconnue : 404, ancienne comme nouvelle adresse", async () => {
    for (const nom of [NOM_ANCIEN, NOM_L2]) {
      m.findFirst.mockResolvedValue(null);
      expect((await appel(`${nom}.webp`)).status).toBe(404);
      m.findFirst.mockResolvedValue({ ...ok, photoValideeAt: null });
      expect((await appel(`${nom}.webp`)).status).toBe(404);
    }
  });

  it("version fausse : 404, pas de redirection", async () => {
    m.findFirst.mockResolvedValue(ok);
    expect((await appel(`${NOM_ANCIEN.replace("1a2b3c4d", "ffffffff")}.webp`)).status).toBe(404);
  });
});

describe("interrupteur ÉTEINT : comportement d'avant, l'adresse `l2` redirige en 302", () => {
  beforeEach(() => allumer(false));

  it("l'ancienne adresse est servie comme avant (200, octets sans logo, ETag `n`)", async () => {
    m.findFirst.mockResolvedValue(ok);
    const r = await appel(`${NOM_ANCIEN}.webp`);
    expect(r.status).toBe(200);
    expect(r.headers.get("location")).toBeNull();
    expect(r.headers.get("etag")).toBe('"1a2b3c4d-1024-webp-n"');
    expect(Buffer.from(await r.arrayBuffer()).toString()).toBe("octets-webp");
  });

  it("une adresse `l2` : 302 vers l'ancienne (sauf la vignette 256 : 301, sans logo), mêmes largeur et format", async () => {
    m.findFirst.mockResolvedValue(ok);
    for (const [l, f] of [
      [1024, "webp"],
      [640, "avif"],
      [256, "webp"],
    ] as const) {
      const r = await appel(`${NOM_L2.replace("1024", String(l))}.${f}`);
      expect(r.status).toBe(l === 256 ? 301 : 302);
      expect(r.headers.get("location")).toBe(
        `/equipe/photo/camille-lyon-collaboratrice-axion-ia-1a2b3c4d-${l}.${f}`,
      );
    }
  });

  it("la cible de la redirection est servie (200) et ne redirige pas : aucune boucle", async () => {
    m.findFirst.mockResolvedValue(ok);
    const r = await appel(`${NOM_L2}.webp`);
    const cible = (r.headers.get("location") ?? "").replace("/equipe/photo/", "");
    expect(cible).not.toContain("-l2-");
    const suite = await appel(cible);
    expect(suite.status).toBe(200);
    expect(suite.headers.get("location")).toBeNull();
  });

  it("fiche non publiée ou inconnue : 404 (pas de 302 vers une photo retirée)", async () => {
    m.findFirst.mockResolvedValue(null);
    expect((await appel(`${NOM_L2}.webp`)).status).toBe(404);
    m.findFirst.mockResolvedValue({ ...ok, photoValideeAt: null });
    expect((await appel(`${NOM_L2}.webp`)).status).toBe(404);
    m.findFirst.mockResolvedValue({ ...ok, status: "retire" });
    expect((await appel(`${NOM_L2}.webp`)).status).toBe(404);
  });

  it("réglages en panne : traité comme éteint (302 puis 200)", async () => {
    viderCacheInterrupteursEquipe();
    m.findMany.mockRejectedValue(new Error("P1001"));
    m.findFirst.mockResolvedValue(ok);
    expect((await appel(`${NOM_L2}.webp`)).status).toBe(302);
    expect((await appel(`${NOM_ANCIEN}.webp`)).status).toBe(200);
  });
});
