// @vitest-environment node
// Lot « e-mails non rangés », PR 1 : l'export rend les lignes de l'empreinte de la personne, déchiffrées ;
// une lecture impossible (table pas encore créée) est DITE et n'empêche pas l'export.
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
              modele === "emailNonRange" && methode === "findMany" ? lecture : parDefaut(methode),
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
  lecture.mockReset();
});

describe("export RGPD : e-mails non rangés", () => {
  it("cherche par l'empreinte seulement et rend l'objet déchiffré, même d'une ligne à l'écart", async () => {
    lecture.mockResolvedValue([
      {
        recuLe: new Date("2026-12-20T10:00:00Z"),
        dossier: "reception",
        adresseChiffree: encryptPii("a@b.fr"),
        nomChiffre: null,
        objetChiffre: encryptPii("Demande fictive"),
        extraitChiffre: null,
        categorie: "autre",
        destinataire: "boite@exemple-fictif.fr",
        aPieceJointe: false,
        traiteLe: null,
        ecarteLe: new Date("2026-12-21T10:00:00Z"),
      },
    ]);
    const json = await exporter();
    const appel = lecture.mock.calls[0]![0] as {
      where: unknown;
      select: Record<string, boolean>;
    };
    expect(appel.where).toEqual({ fromEmailHash: "hash:a@b.fr" });
    // Ni identifiant technique, ni membre de l'équipe : ils ne sont même pas lus.
    for (const c of ["zohoMessageId", "internetMessageId", "fromEmailHash", "traitePar"]) {
      expect(appel.select[c], c).toBeUndefined();
    }
    expect(json.emailsNonRanges).toHaveLength(1);
    expect(json.emailsNonRanges[0]).toMatchObject({
      adresse: "a@b.fr",
      objet: "Demande fictive",
      misALEcartLe: "2026-12-21T10:00:00.000Z",
    });
    expect(JSON.stringify(json)).not.toContain("enc:v1:");
  });

  it("table absente : l'export part quand même et le dit", async () => {
    lecture.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    const json = await exporter();
    expect(json.emailsNonRanges).toEqual([]);
    expect((json.avertissements as string[]).filter((a) => /emailsNonRanges/.test(a))).toHaveLength(
      1,
    );
  });
});
