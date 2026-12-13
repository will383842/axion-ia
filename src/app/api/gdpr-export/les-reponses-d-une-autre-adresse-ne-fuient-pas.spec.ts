// @vitest-environment node
// L7 — la route d'export rend le texte d'une réponse reçue seulement si elle
// vient de l'adresse de la personne ; une réponse rattachée à sa fiche mais
// venue d'une autre adresse n'est rendue que par sa date et une mention.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { encryptPii } from "@/lib/pii-crypto";

const date = new Date("2026-01-02T10:00:00.000Z");
const lectures: { reponsesRecuesWhere?: unknown; envoyeesSelect?: Record<string, boolean> } = {};

vi.mock("@/lib/redis", () => ({ redis: { set: async () => "OK" } }));
vi.mock("@/lib/gdpr-token", () => ({
  verifyGdprToken: async () => ({ ok: true, email: "a@b.fr", jti: "abcdef012345abcdef012345" }),
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/security/email-hash", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  hashEmailForLookup: (e: string | null | undefined) => (e ? `hash:${e}` : null),
}));

const lignesRecues = () => [
  {
    receivedAt: date,
    fromEmailHash: "hash:a@b.fr",
    subject: "Objet de la personne",
    excerpt: encryptPii("extrait de la personne"),
    corpsChiffre: encryptPii("texte de la personne"),
    auto: false,
    piecesJointes: 1,
  },
  {
    receivedAt: date,
    fromEmailHash: "hash:autre@b.fr",
    subject: "Objet de l'autre adresse",
    excerpt: encryptPii("extrait de l'autre adresse"),
    corpsChiffre: encryptPii("texte de l'autre adresse"),
    auto: false,
    piecesJointes: 3,
  },
];

const parModele: Record<string, Record<string, (a: never) => unknown>> = {
  submission: { findMany: async () => [{ id: "00000000-0000-4000-8000-000000000001" }] },
  submissionInboundReply: {
    findMany: async (a: never) => {
      lectures.reponsesRecuesWhere = (a as { where: unknown }).where;
      return lignesRecues();
    },
  },
  submissionReply: {
    findMany: async (a: never) => {
      lectures.envoyeesSelect = (a as { select: Record<string, boolean> }).select;
      return [];
    },
  },
};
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
            get: (_m, methode: string) => parModele[modele]?.[methode] ?? parDefaut(methode),
          },
        ),
    },
  ),
}));

import { POST } from "./route";

const CLE = "b".repeat(64);
const ORIGINE = process.env["PII_ENCRYPTION_KEY"];
beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = CLE;
});
afterEach(() => {
  if (ORIGINE === undefined) delete process.env["PII_ENCRYPTION_KEY"];
  else process.env["PII_ENCRYPTION_KEY"] = ORIGINE;
});

describe("export RGPD — réponses reçues d'une autre adresse", () => {
  it("ne rend le contenu que de la réponse venue de l'adresse de la personne", async () => {
    const res = await POST(
      new Request("http://x/api/gdpr-export", {
        method: "POST",
        body: JSON.stringify({ email: "a@b.fr", token: "t".repeat(30) }),
      }) as never,
    );
    const json = await res.json();
    const corps = JSON.stringify(json);
    expect(json.reponsesRecues).toHaveLength(2);
    expect(json.reponsesRecues[0]).toMatchObject({
      objet: "Objet de la personne",
      texte: "texte de la personne",
    });
    expect(json.reponsesRecues[1]).toMatchObject({
      objet: null,
      extrait: null,
      texte: null,
      mention: "réponse d'une autre adresse rattachée à votre demande",
    });
    expect(corps).not.toContain("l'autre adresse\"");
    expect(corps).not.toContain("texte de l'autre adresse");
    expect(corps).not.toContain("hash:autre@b.fr");
    expect(JSON.stringify(json.avertissements)).toContain("contact@axion-ia.com");
    // Les réponses sont bien lues par l'empreinte ET par la fiche.
    expect(JSON.stringify(lectures.reponsesRecuesWhere)).toContain("hash:a@b.fr");
  });

  it("lit les champs de livraison des réponses envoyées", () => {
    // Appelé par la requête ci-dessus : le select de la route est enregistré.
    expect(lectures.envoyeesSelect).toMatchObject({
      toEmail: true,
      livraisonEvenement: true,
      livraisonLe: true,
      livraisonMotif: true,
      failedAt: true,
    });
    expect(lectures.envoyeesSelect).not.toHaveProperty("bodyHtml");
  });
});
