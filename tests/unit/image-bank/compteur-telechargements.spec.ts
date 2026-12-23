/**
 * @vitest-environment node
 * Compteur de téléchargements de la galerie, sans base (le vrai Postgres est dans
 * `tests/integration/image-bank/compteur-telechargements.spec.ts`).
 * La requête convertit l'identifiant en UUID ; un échec ne bloque pas le téléchargement et
 * laisse une ligne courte au journal, sans donnée personnelle.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const executeRaw = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: {
      findFirst: async () => ({
        id: "11111111-1111-4111-8111-111111111111",
        filePath: "/image-bank/x",
        watermarkEnabled: false,
        translations: [{ slug: "photo" }],
      }),
    },
    imageDownloadLog: { create: async () => ({}) },
    $executeRaw: executeRaw,
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, remaining: 9, resetAt: 0 }),
}));
vi.mock("@/server/image-bank/utils/ip-hash", () => ({ hashImageBankIp: () => "empreinte-ip" }));
vi.mock("node:fs/promises", () => ({ default: { readFile: async () => Buffer.from("image") } }));

async function telecharger() {
  const { GET } = await import("../../../src/app/[locale]/galerie/[slug]/telecharger/route");
  return GET(new NextRequest("http://localhost/fr/galerie/photo/telecharger"), {
    params: Promise.resolve({ locale: "fr", slug: "photo" }),
  });
}

describe("compteur de téléchargements", () => {
  beforeEach(() => {
    executeRaw.mockReset();
  });

  it("compare l'identifiant comme un UUID", async () => {
    executeRaw.mockResolvedValue(1);
    await telecharger();
    const [morceaux, id] = executeRaw.mock.calls[0] as [string[], string];
    expect(id).toBe("11111111-1111-4111-8111-111111111111");
    expect(morceaux.join("$1")).toContain("WHERE id = $1::uuid");
  });

  it("un échec laisse le téléchargement passer et journalise le seul code d'erreur", async () => {
    const journal = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    executeRaw.mockRejectedValue(
      Object.assign(new Error("Raw query failed avec empreinte-ip"), {
        code: "P2010",
        meta: { code: "42883" },
      }),
    );
    const reponse = await telecharger();
    expect(reponse.status).toBe(200);
    await vi.waitFor(() => expect(journal).toHaveBeenCalledTimes(1));
    expect(journal.mock.calls[0]).toEqual(["[telecharger] compteur non incrémenté", "42883"]);
    journal.mockRestore();
  });
});
