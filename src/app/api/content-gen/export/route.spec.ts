// @vitest-environment node
//
// `GET /api/content-gen/export?type=rattrapage` — lecture seule, admin obligatoire,
// forme exacte, plafond, type inconnu inchangé. Données factices uniquement.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const { etat } = vi.hoisted(() => ({
  etat: {
    erreurAuth: null as Error | null,
    lignes: [] as unknown[],
    publies: [] as unknown[],
    ecritures: 0,
    take: 0,
    where: undefined as unknown,
    orderBy: undefined as unknown,
  },
}));

vi.mock("@/server/actions/content-gen/_auth", () => ({
  requireAdmin: async () => {
    if (etat.erreurAuth) throw etat.erreurAuth;
    return { userId: "u", email: "a@b.c", role: "admin" };
  },
}));

vi.mock("@/lib/prisma", () => {
  const ecrire = () => {
    etat.ecritures++;
    throw new Error("écriture interdite");
  };
  return {
    prisma: {
      reviewQueue: {
        findMany: async (a: { take: number; where: unknown; orderBy: unknown }) => {
          etat.take = a.take;
          etat.where = a.where;
          etat.orderBy = a.orderBy;
          return etat.lignes;
        },
        create: ecrire,
        update: ecrire,
        updateMany: ecrire,
        delete: ecrire,
      },
      article: {
        findMany: async () => etat.publies,
        create: ecrire,
        update: ecrire,
      },
      contentGenJob: { findMany: async () => [], update: ecrire, create: ecrire },
    },
  };
});

vi.mock("@/server/content-gen/publication/enfiler-publication", () => ({
  enqueuePublish: vi.fn(),
  publicationEnVol: vi.fn(),
  estErreurRedisIndisponible: () => false,
}));

import { GET } from "./route";
import { enqueuePublish } from "@/server/content-gen/publication/enfiler-publication";
import { conditionFichesARattraper } from "@/server/content-gen/publication/rattrapage-publication";

const req = (q: string) => new NextRequest(`http://localhost/api/content-gen/export${q}`);
const ligne = (n: number) => ({
  id: `f${n}`,
  jobId: `j${n}`,
  extra: "à ne pas exposer",
  job: {
    contentType: "blog_post",
    createdAt: new Date("2026-01-02T03:04:05Z"),
    outputJsonRaw: {
      title: `Titre factice ${n}`,
      bodyHtml: `<p>Texte factice ${n}</p>`,
      secret: "x",
    },
  },
});

beforeEach(() => {
  etat.erreurAuth = null;
  etat.lignes = [];
  etat.publies = [];
  etat.ecritures = 0;
  etat.take = 0;
  etat.where = undefined;
  etat.orderBy = undefined;
});

describe("export type=rattrapage", () => {
  it("401 sans session", async () => {
    etat.erreurAuth = new Error("unauthorized");
    expect((await GET(req("?type=rattrapage"))).status).toBe(401);
  });

  it("403 sans rôle admin", async () => {
    etat.erreurAuth = new Error("forbidden");
    expect((await GET(req("?type=rattrapage"))).status).toBe(403);
  });

  it("ne renvoie que les champs listés, sans les contenus déjà publiés", async () => {
    etat.lignes = [ligne(1), ligne(2)];
    etat.publies = [{ generatedByJobId: "j2" }];
    const res = await GET(req("?type=rattrapage"));
    expect(res.status).toBe(200);
    const corps = (await res.json()) as Array<Record<string, unknown>>;
    expect(corps).toEqual([
      {
        id: "f1",
        titre: "Titre factice 1",
        type: "blog_post",
        date: "2026-01-02T03:04:05.000Z",
        texte: "<p>Texte factice 1</p>",
      },
    ]);
    expect(Object.keys(corps[0]!).sort()).toEqual(["date", "id", "texte", "titre", "type"]);
  });

  it("interroge avec la condition des fiches à rattraper, les plus anciennes d'abord", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-03-01T00:00:00Z"));
      await GET(req("?type=rattrapage"));
    } finally {
      vi.useRealTimers();
    }
    expect(etat.where).toEqual(conditionFichesARattraper(new Date("2026-03-01T00:00:00Z")));
    expect(etat.orderBy).toEqual({ reviewedAt: "asc" });
  });

  it("plafonne à 200 et n'écrit rien", async () => {
    etat.lignes = [ligne(1)];
    const res = await GET(req("?type=rattrapage"));
    expect(res.status).toBe(200);
    expect(etat.take).toBe(200);
    expect(etat.ecritures).toBe(0);
    expect(enqueuePublish).not.toHaveBeenCalled();
  });

  it("type inconnu : 400 inchangé", async () => {
    const res = await GET(req("?type=zzz"));
    expect(res.status).toBe(400);
    expect(await res.text()).toContain("invalid type");
  });
});
