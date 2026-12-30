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
const journaliser = vi.hoisted(() => vi.fn());
const chercher = vi.hoisted(() => vi.fn());
const limite = vi.hoisted(() => ({ allowed: true, remaining: 9, resetAt: 0 }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: {
      findFirst: chercher,
    },
    imageDownloadLog: { create: journaliser },
    $executeRaw: executeRaw,
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ...limite }),
}));
vi.mock("@/server/image-bank/utils/ip-hash", () => ({ hashImageBankIp: () => "empreinte-ip" }));
vi.mock("node:fs/promises", () => ({ default: { readFile: async () => Buffer.from("image") } }));

const IMAGE = {
  id: "11111111-1111-4111-8111-111111111111",
  filePath: "/image-bank/x",
  watermarkEnabled: false,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  translations: [{ slug: "photo" }],
};

async function telecharger(methode: "GET" | "HEAD" = "GET", requete = "", locale = "fr") {
  const route = await import("../../../src/app/[locale]/galerie/[slug]/telecharger/route");
  return route[methode](
    new NextRequest(`http://localhost/fr/galerie/photo/telecharger${requete}`, { method: methode }),
    { params: Promise.resolve({ locale, slug: "photo" }) },
  );
}

describe("compteur de téléchargements", () => {
  beforeEach(() => {
    chercher.mockReset().mockResolvedValue(IMAGE);
    executeRaw.mockReset().mockResolvedValue(1);
    journaliser.mockReset().mockResolvedValue({});
    limite.allowed = true;
  });

  it("une langue inconnue est cherchée telle quelle et rend 404, sans rien compter", async () => {
    chercher.mockResolvedValue(null);
    const reponse = await telecharger("GET", "", "de");
    expect(reponse.status).toBe(404);
    expect(await reponse.json()).toEqual({ error: "Image not found" });
    expect(chercher.mock.calls[0]?.[0].where.translations.some.languageCode).toBe("de");
    expect(executeRaw).not.toHaveBeenCalled();
    expect(journaliser).not.toHaveBeenCalled();
  });

  it("compare l'identifiant comme un UUID", async () => {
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

  it("HEAD ne compte ni ne journalise ; GET fait les deux, une fois", async () => {
    await telecharger("HEAD");
    expect(executeRaw).not.toHaveBeenCalled();
    expect(journaliser).not.toHaveBeenCalled();
    await telecharger("GET");
    expect(executeRaw).toHaveBeenCalledTimes(1);
    expect(journaliser).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["200", "", true, 200],
    ["400", "?variant=inconnue", true, 400],
    ["429", "", false, 429],
  ])(
    "HEAD rend le statut et les en-têtes de GET, sans corps (%s)",
    async (_n, q, permis, statut) => {
      limite.allowed = permis;
      // `Retry-After` dépend de l'heure : horloge figée pour comparer.
      const heure = vi.spyOn(Date, "now").mockReturnValue(0);
      const get = await telecharger("GET", q);
      const head = await telecharger("HEAD", q);
      heure.mockRestore();
      expect(head.status).toBe(statut);
      expect(get.status).toBe(statut);
      expect([...head.headers]).toEqual([...get.headers]);
      expect(head.body).toBeNull();
    },
  );

  it.each([
    ["requête refusée", { code: "P2003" }, "P2003"],
    ["base injoignable", { errorCode: "P1001" }, "P1001"],
    ["erreur sans code", {}, "inconnu"],
  ])("journal en échec (%s) : seul le code est écrit", async (_n, champs, code) => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
    journaliser.mockRejectedValue(
      Object.assign(new Error("Failing row contains (empreinte-ip, Mozilla/5.0)"), champs),
    );
    expect((await telecharger()).status).toBe(200);
    await vi.waitFor(() => expect(journal).toHaveBeenCalledTimes(1));
    expect(journal.mock.calls[0]).toEqual(["[telecharger] téléchargement non journalisé", code]);
    journal.mockRestore();
  });
});
