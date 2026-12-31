// @vitest-environment node
// Les envois gardés par le champ de contrôle font partie de la copie demandée (art. 15).
import { beforeEach, describe, expect, it, vi } from "vitest";

import { encryptPii } from "@/lib/pii-crypto";

const { lecture } = vi.hoisted(() => ({ lecture: vi.fn() }));

vi.mock("@/lib/redis", () => ({ redis: { set: async () => "OK" } }));
vi.mock("@/lib/gdpr-token", () => ({
  verifyGdprToken: async () => ({ ok: true, email: "a@b.fr", jti: "abcdef012345abcdef012345" }),
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/security/email-hash", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  hashEmailForLookup: (e: string | null | undefined) => (e ? `hash:${e}` : null),
}));
const parDefaut = (methode: string) => async () =>
  methode === "findMany" || methode === "groupBy" ? [] : methode === "count" ? 0 : null;
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: (_c, modele: string) =>
        new Proxy(
          {},
          {
            get: (_m, methode: string) =>
              modele === "activityLog" && methode === "findMany" ? lecture : parDefaut(methode),
          },
        ),
    },
  ),
}));

import { POST } from "./route";

async function exporter() {
  const res = await POST(
    new Request("http://x/api/gdpr-export", {
      method: "POST",
      body: JSON.stringify({ email: "a@b.fr", token: "t".repeat(30) }),
    }) as never,
  );
  expect(res.status).toBe(200);
  return res.json();
}

beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = "b".repeat(64);
  lecture.mockReset().mockResolvedValue([]);
});

describe("export RGPD : envois gardés par le champ de contrôle", () => {
  it("rend le contenu déchiffré, cherché par l'empreinte, sans chemin de stockage", async () => {
    const contenu = {
      champs: { message: "Demande fictive" },
      fichiers: [{ champ: "cv", nom: "cv.pdf", taille: 1, chemin: "/stockage/secret/cv.pdf" }],
    };
    lecture.mockImplementation(async (a: { where?: { action?: string } }) =>
      a.where?.action === "securite.champ-piege.garde"
        ? [
            {
              createdAt: new Date("2026-12-20T10:00:00Z"),
              changes: { formulaire: "contact", contenu: encryptPii(JSON.stringify(contenu)) },
            },
          ]
        : [],
    );
    const json = await exporter();
    const appel = lecture.mock.calls
      .map((c) => c[0] as { where: { action?: string; changes?: unknown } })
      .find((c) => c.where.action === "securite.champ-piege.garde")!;
    expect(appel.where.changes).toEqual({ path: ["empreinte"], equals: "hash:a@b.fr" });
    expect(json.envoisRetenus).toMatchObject([
      { formulaire: "contact", champs: { message: "Demande fictive" } },
    ]);
    expect(JSON.stringify(json)).not.toContain("/stockage/secret");
  });
});
