import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findMany: vi.fn(async () => []),
  upsert: vi.fn(async (_a: { where: { key: string } }) => ({})),
  writeFileSync: vi.fn(),
  // Deux formes : `all: true` (lecture des extraits) ou une seule adresse (contrôle des liens).
  lookup: vi.fn(async (_hote: string, o?: { all?: boolean }) =>
    o?.all ? [{ address: "93.184.216.34" }] : { address: "93.184.216.34", family: 4 },
  ),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { contentGenConfig: { findMany: m.findMany, upsert: m.upsert } },
}));
vi.mock("node:fs", async (original) => ({
  ...(await original<typeof import("node:fs")>()),
  writeFileSync: m.writeFileSync,
}));
vi.mock("node:dns/promises", async (original) => ({
  ...(await original<typeof import("node:dns/promises")>()),
  lookup: m.lookup,
}));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/data/external-links/master", () => ({
  ALL_EXTERNAL_LINKS: [
    { id: "a", url: "https://www.insee.fr/a", paywall: false, indexable: true },
    { id: "b", url: "https://www.insee.fr/b", paywall: false, indexable: true },
  ],
}));

import { viderCacheExtraits } from "@/server/content-gen/links/extraits-sources";
import { runExternalLinksMonitor } from "../external-links-monitor-worker";

const PHRASE = "En 2025, 33 % des entreprises de dix salariés utilisent un outil de ce type.";
const requetes = vi.fn(async (_url: string, _init?: RequestInit) => {
  return new Response(`<p>${PHRASE}</p>`, { headers: { "content-type": "text/html" } });
});
const lectures = () =>
  requetes.mock.calls.filter(([, init]) =>
    JSON.stringify(init?.headers ?? {}).includes("Axion-IA-lecture-sources"),
  );
const extraitsEcrits = () =>
  m.upsert.mock.calls.filter(([a]) => a.where.key.startsWith("extrait_source_"));

beforeEach(() => {
  vi.clearAllMocks();
  viderCacheExtraits();
  vi.stubGlobal("fetch", requetes);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("external-links-monitor : bloc des extraits", () => {
  it.each(["", "1", "TRUE"])("réglage « %s » : aucune lecture de source", async (valeur) => {
    vi.stubEnv("CONTENU_SOURCES_AVEC_EXTRAIT", valeur);
    await runExternalLinksMonitor();
    expect(lectures()).toHaveLength(0);
    // Aucune résolution propre aux extraits (le contrôle des liens résout les siennes).
    expect(m.lookup.mock.calls.filter(([, o]) => o?.all)).toEqual([]);
    expect(m.findMany).not.toHaveBeenCalled();
    expect(extraitsEcrits()).toHaveLength(0);
  });

  it("allumé : un seul passage, une lecture par source", async () => {
    vi.stubEnv("CONTENU_SOURCES_AVEC_EXTRAIT", "true");
    await runExternalLinksMonitor();
    expect(lectures()).toHaveLength(2);
    expect(extraitsEcrits()).toHaveLength(2);
  });

  it("écriture du fichier en échec : les extraits sont quand même lus", async () => {
    vi.stubEnv("CONTENU_SOURCES_AVEC_EXTRAIT", "true");
    m.writeFileSync.mockImplementationOnce(() => {
      throw new Error("EROFS");
    });
    await expect(runExternalLinksMonitor()).resolves.toMatchObject({ totalLinks: 2 });
    expect(extraitsEcrits()).toHaveLength(2);
  });
});
