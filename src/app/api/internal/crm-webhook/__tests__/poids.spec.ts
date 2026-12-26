// @vitest-environment node
/** Poids du corps accepté par les trois entrées du CRM. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/crm-sync/config", async (original) => ({
  ...(await original<typeof import("@/server/crm-sync/config")>()),
  isCrmInboundDossierEnabled: () => true,
  isCrmInboundReseauEnabled: () => true,
}));

import { POST as dossier } from "../../crm-dossier-webhook/route";
import { POST as reseau } from "../../crm-reseau-webhook/route";
import { signInboundBody } from "@/server/crm-sync/inbound";
import { POST as consentements } from "../route";

const SECRET = "secret-de-test-poids";
const PLAFOND = 64 * 1024;
const OLD_ENV = { ...process.env };

/** Corps JSON valide mais hors contrat, de `octets` octets exactement. */
const corps = (octets: number) => `{"x":"${"é".repeat((octets - 8) / 2)}"}`;

function requete(body: string, entetes: Record<string, string> = {}): Request {
  const ts = Math.floor(Date.now() / 1000).toString();
  return new Request("http://x.test/api/internal/crm", {
    method: "POST",
    headers: {
      "x-crm-timestamp": ts,
      "x-crm-signature": signInboundBody(SECRET, ts, body),
      ...entetes,
    },
    body,
  });
}

beforeEach(() => {
  process.env.SITE_SYNC_HMAC_SECRET = SECRET;
});

afterEach(() => {
  process.env = { ...OLD_ENV };
});

describe.each([
  ["crm-webhook", consentements],
  ["crm-dossier-webhook", dossier],
  ["crm-reseau-webhook", reseau],
])("%s", (_nom, POST) => {
  it("au plafond, le corps signé est lu et jugé sur le contrat", async () => {
    const reponse = await POST(requete(corps(PLAFOND)));
    expect(reponse.status).toBe(422);
  });

  it("au-delà du plafond : 413, avec ou sans taille annoncée", async () => {
    expect((await POST(requete(corps(PLAFOND + 2)))).status).toBe(413);
    const annonce = requete("{}", { "content-length": String(PLAFOND + 1) });
    expect((await POST(annonce)).status).toBe(413);
  });
});
