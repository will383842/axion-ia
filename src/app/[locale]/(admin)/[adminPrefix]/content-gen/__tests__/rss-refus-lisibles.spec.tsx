/**
 * Sources RSS : un refus de saisie est RENVOYÉ (`{ ok:false, message }`), jamais levé — en production
 * Next masque le texte d'une erreur levée par une action serveur. Parcours : ajout (désactivée, sans
 * publication automatique) puis retrait, prisma simulé.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

const { findUnique, create, del, redirectMock } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  create: vi.fn(),
  del: vi.fn(),
  redirectMock: vi.fn((u: string) => {
    throw new Error(`NEXT_REDIRECT:${u}`);
  }),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { rssSource: { findUnique, create, delete: del } },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/actions/content-gen/_auth", () => ({
  requireAdmin: async () => ({ userId: "u1", role: "admin" }),
  requireAdminWriteRateLimited: async () => ({ userId: "u1", role: "admin" }),
}));

import { RssNewV2 } from "../rss/new/_v2/RssNewV2";
import { motifRefusUrlFluxRss } from "@/server/content-gen/shared/url-flux-rss";
import { removeRssSourceFromDb } from "@/server/actions/content-gen/rss-sources";

type Action = (fd: FormData) => Promise<{ ok: boolean; message?: string }>;

function trouverAction(el: unknown): Action | null {
  if (!el || typeof el !== "object") return null;
  const e = el as ReactElement<{ action?: Action; children?: unknown }>;
  if (typeof e.props?.action === "function") return e.props.action;
  const kids = ([] as unknown[]).concat(e.props?.children ?? []);
  for (const k of kids) {
    const r = trouverAction(k);
    if (r) return r;
  }
  return null;
}

function saisie(over: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const base: Record<string, string> = {
    url: "https://exemple.org/flux.xml",
    name: "Flux test",
    pollIntervalMin: "60",
    language: "fr",
    ...over,
  };
  for (const [k, v] of Object.entries(base)) fd.set(k, v);
  return fd; // ni « enabled » ni « autoPublish » : cases décochées
}

const add = (): Action => trouverAction(RssNewV2({ adminPrefix: "a" }))!;

beforeEach(() => {
  vi.clearAllMocks();
  findUnique.mockResolvedValue(null);
});

describe("ajout d'une source RSS : refus renvoyés", () => {
  it("adresse privée : le motif du schéma, sans écriture", async () => {
    const r = await add()(saisie({ url: "http://192.168.1.10/flux" }));
    expect(r.ok).toBe(false);
    expect(r.message).toBe(motifRefusUrlFluxRss("http://192.168.1.10/flux"));
    expect(create).not.toHaveBeenCalled();
  });

  it("adresse déjà présente : phrase française", async () => {
    findUnique.mockResolvedValue({ id: "x", url: "https://exemple.org/flux.xml" });
    const r = await add()(saisie());
    expect(r).toEqual({ ok: false, message: "Cette adresse de flux est déjà dans la liste." });
  });

  it("champ hors bornes : phrase du champ", async () => {
    const r = await add()(saisie({ pollIntervalMin: "2" }));
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/intervalle/i);
  });
});

describe("parcours ajout puis retrait", () => {
  it("ajoute désactivée et sans publication auto, redirige vers la liste, puis retire", async () => {
    create.mockResolvedValue({ id: "s1" });
    await expect(add()(saisie())).rejects.toThrow("NEXT_REDIRECT:/fr/a/content-gen/rss");
    expect(create).toHaveBeenCalledTimes(1);
    const data = create.mock.calls[0]![0].data;
    expect(data.enabled).toBe(false);
    expect(data.autoPublish).toBe(false);

    findUnique.mockResolvedValue({ id: "s1" });
    del.mockResolvedValue({});
    expect(await removeRssSourceFromDb("s1")).toEqual({ ok: true });
    expect(del).toHaveBeenCalledWith({ where: { id: "s1" } });
  });
});
