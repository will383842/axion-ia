/**
 * Un jeton n'ouvre `/api/gdpr-erase` et `/api/gdpr-export` que s'il a été émis pour le RGPD.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// La limite de débit refuse : un 429 prouve que le jeton a été accepté, sans rien lire en base.
const limite = vi.hoisted(() => ({ allowed: false }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => limite }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/rgpd/ecarter-au-lieu-d-effacer", () => ({
  ecarterPourDemandeEffacement: vi.fn(),
}));

import { POST as effacer } from "@/app/api/gdpr-erase/route";
import { POST as exporter } from "@/app/api/gdpr-export/route";
import { ecarterPourDemandeEffacement } from "@/server/rgpd/ecarter-au-lieu-d-effacer";
import { FIN_TRANSITION_SANS_USAGE_MS, signGdprToken, verifyGdprToken } from "@/lib/gdpr-token";
import { signMagicToken } from "@/lib/magic-token";

const EMAIL = "personne@example.org";

/** Signe une charge quelconque avec la clé du site (forme des anciens jetons). */
async function signerCharge(charge: Record<string, unknown>): Promise<string> {
  const octets = new TextEncoder().encode(JSON.stringify(charge));
  const cle = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(process.env["AUTH_SECRET"]),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", cle, octets));
  return `${Buffer.from(octets).toString("base64url")}.${Buffer.from(sig).toString("base64url")}`;
}

async function appeler(route: typeof effacer, token: string) {
  const reponse = await route(
    new NextRequest("http://localhost/api/x", {
      method: "POST",
      body: JSON.stringify({ email: EMAIL, token, confirm: "ERASE_MY_DATA" }),
    }),
  );
  return { statut: reponse.status, corps: (await reponse.json()) as { error?: string } };
}

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "secret-de-test-assez-long-pour-hmac");
  limite.allowed = false;
  vi.mocked(ecarterPourDemandeEffacement).mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe.each([
  ["/api/gdpr-erase", effacer],
  ["/api/gdpr-export", exporter],
])("%s : usage du jeton", (_nom, route) => {
  it.each(["document_signature", "emargement"] as const)("refuse un jeton %s", async (scope) => {
    const token = await signMagicToken({ scope, resourceId: "r1", email: EMAIL });
    // Limite ouverte : un jeton accepté par erreur irait jusqu'à l'écartement.
    limite.allowed = true;
    expect(await appeler(route, token)).toEqual({
      statut: 401,
      corps: { ok: false, error: "scope_mismatch" },
    });
    expect(ecarterPourDemandeEffacement).not.toHaveBeenCalled();
  });

  it("accepte un vrai jeton RGPD", async () => {
    expect((await appeler(route, await signGdprToken(EMAIL))).statut).toBe(429);
  });
});

describe("transition des liens déjà envoyés", () => {
  const ancien = (extra: Record<string, unknown> = {}) =>
    signerCharge({ email: EMAIL, exp: Date.now() + 3_600_000, jti: "abc", ...extra });

  it("accepte un ancien jeton RGPD jusqu'à la date de fin, plus après", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(FIN_TRANSITION_SANS_USAGE_MS - 1);
    expect((await verifyGdprToken(await ancien())).ok).toBe(true);
    vi.setSystemTime(FIN_TRANSITION_SANS_USAGE_MS);
    expect(await verifyGdprToken(await ancien())).toEqual({ ok: false, reason: "scope_mismatch" });
  });

  it("refuse pendant la transition toute charge d'une autre forme", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(FIN_TRANSITION_SANS_USAGE_MS - 1);
    for (const extra of [{ resourceId: "r1" }, { scope: "portal" }, { aud: "autre" }]) {
      expect((await verifyGdprToken(await ancien(extra))).ok).toBe(false);
    }
    const tropLong = await ancien({ exp: Date.now() + 48 * 3_600_000 });
    expect((await verifyGdprToken(tropLong)).ok).toBe(false);
  });
});
