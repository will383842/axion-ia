// @vitest-environment node

/**
 * C7a — la page et le canal d'arrivée voyagent dans le cookie `axion_utm`, POSÉS APRÈS « Accepter »
 * SEULEMENT, derrière `PROSPECTS_ARRIVEE_ENABLED` (éteint par défaut) :
 *   · interrupteur éteint → ni `pa` ni `rh` ne laissent de trace (comportement d'avant) ;
 *   · refus (DELETE) → le cookie, arrivée comprise, est effacé ;
 *   · `pa` hors forme → pas d'arrivée ; `rh` réduit à l'hôte puis à un canal, jamais gardé ;
 *   · PREMIER contact : une arrivée déjà posée n'est jamais écrasée.
 */
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: vi.fn(async () => "203.0.113.7") }));

import { DELETE, POST } from "../route";
import { deserializeArrivee, readUtmCookie, serializeUtmCookie } from "@/lib/utm";

const HOTE = "axion-ia.com";

function requete(corps: unknown, cookie?: string): NextRequest {
  return new NextRequest(`https://${HOTE}/api/utm-consent`, {
    method: "POST",
    headers: {
      host: HOTE,
      origin: `https://${HOTE}`,
      "content-type": "application/json",
      ...(cookie ? { cookie: `axion_utm=${cookie}` } : {}),
    },
    body: JSON.stringify(corps),
  });
}
const valeur = (res: Response) =>
  res.headers.get("set-cookie")?.match(/^axion_utm=([^;]*)/)?.[1] ?? null;

beforeEach(() => vi.stubEnv("PROSPECTS_ARRIVEE_ENABLED", "true"));
afterEach(() => vi.unstubAllEnvs());

describe("interrupteur éteint : rien de nouveau", () => {
  beforeEach(() => vi.stubEnv("PROSPECTS_ARRIVEE_ENABLED", ""));
  it("utm + pa + rh : le cookie ne porte aucun champ d'arrivée", async () => {
    const res = await POST(
      requete({ utm_source: "linkedin", pa: "/fr/appel", rh: "https://www.google.com/x" }),
    );
    expect(res.status).toBe(204);
    expect(deserializeArrivee(valeur(res) ?? "")).toBeNull();
    expect(Buffer.from(valeur(res) ?? "", "base64url").toString()).not.toMatch(/arrivee|pa|ca/);
  });
  it("pa seul : 204 SANS cookie (la bannière l'envoie toujours ; rien à déposer n'est pas une erreur)", async () => {
    const res = await POST(requete({ pa: "/fr/appel" }));
    expect(res.status).toBe(204);
    expect(res.headers.get("set-cookie")).toBeNull();
  });
});

describe("interrupteur allumé", () => {
  it("pose {pa, ca, le} avec le canal calculé, même sans utm", async () => {
    const res = await POST(requete({ pa: "/fr/blog/un-article", rh: "www.google.com" }));
    expect(res.status).toBe(204);
    const a = deserializeArrivee(valeur(res) ?? "");
    expect(a).toMatchObject({ pa: "/fr/blog/un-article", ca: "google" });
    expect(a?.le).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("rh est réduit à l'hôte : l'adresse du référent n'est nulle part dans le cookie", async () => {
    const res = await POST(
      requete({ pa: "/fr", rh: "https://www.google.com/search?q=nom-secret#x", utm_source: "a" }),
    );
    const brut = Buffer.from(valeur(res) ?? "", "base64url").toString();
    expect(brut).not.toMatch(/secret|search|www\./);
    expect(deserializeArrivee(valeur(res) ?? "")?.ca).toBe("google");
  });

  it("pa hors forme : rejeté — pas d'arrivée ; avec des utm le reste est posé", async () => {
    const res = await POST(requete({ pa: "/fr/appel?email=a@b.fr", utm_source: "linkedin" }));
    expect(res.status).toBe(204);
    expect(deserializeArrivee(valeur(res) ?? "")).toBeNull();
    expect(readUtmCookie(valeur(res) ?? "")).toEqual({ utm_source: "linkedin" });
  });

  it("pa hors forme et rien d'autre : 400, aucun cookie", async () => {
    const res = await POST(requete({ pa: "https://evil.com/x" }));
    expect(res.status).toBe(400);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("PREMIER contact : une arrivée existante n'est jamais écrasée", async () => {
    const ancien = serializeUtmCookie(
      { utm_source: "ancien" },
      { pa: "/fr/premiere-page", ca: "ia", le: new Date().toISOString().slice(0, 10) },
    );
    const res = await POST(
      requete({ pa: "/fr/autre-page", rh: "bing.com", utm_source: "nouveau" }, ancien),
    );
    const a = deserializeArrivee(valeur(res) ?? "");
    expect(a).toMatchObject({ pa: "/fr/premiere-page", ca: "ia" });
    expect(readUtmCookie(valeur(res) ?? "")).toEqual({ utm_source: "nouveau" });
  });

  it("une arrivée de plus de 30 jours ne compte plus : la nouvelle devient le premier contact", async () => {
    const ancien = serializeUtmCookie({}, { pa: "/fr/vieille", ca: "ia", le: "2020-01-01" });
    const res = await POST(requete({ pa: "/fr/neuve", rh: "bing.com" }, ancien));
    expect(deserializeArrivee(valeur(res) ?? "")).toMatchObject({ pa: "/fr/neuve", ca: "bing" });
  });

  it("des utm absents ne font pas perdre les utm déjà posés", async () => {
    const ancien = serializeUtmCookie({ utm_source: "ancien" });
    const res = await POST(requete({ pa: "/fr" }, ancien));
    expect(readUtmCookie(valeur(res) ?? "")).toEqual({ utm_source: "ancien" });
  });
});

describe("refus : aucun champ", () => {
  it("DELETE efface le cookie (arrivée comprise)", async () => {
    const res = await DELETE(
      new NextRequest(`https://${HOTE}/api/utm-consent`, {
        method: "DELETE",
        headers: { host: HOTE, origin: `https://${HOTE}` },
      }),
    );
    expect(res.headers.get("set-cookie")).toMatch(/^axion_utm=; Max-Age=0/);
  });
});
