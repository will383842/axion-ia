// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { verifyTurnstile } from "../turnstile";

const journal = vi.spyOn(console, "warn").mockImplementation(() => {});
const JETON = "jeton-tres-secret";
const IP = "203.0.113.7";

beforeEach(() => {
  journal.mockClear();
  vi.stubEnv("TURNSTILE_SECRET_KEY", "cle-de-test-non-publique");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const reponse = (corps: unknown, status = 200) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(corps), { status })),
  );
const ecrit = () => journal.mock.calls.flat().map(String).join(" ");

describe("verifyTurnstile : la raison d'un refus est au journal, sans donnée personnelle", () => {
  it("écrit les codes rendus par Cloudflare, ni jeton, ni IP, ni clé", async () => {
    reponse({ success: false, "error-codes": ["timeout-or-duplicate"], hostname: "x" });
    expect(await verifyTurnstile(JETON, IP)).toBe(false);
    expect(ecrit()).toContain("timeout-or-duplicate");
    for (const interdit of [JETON, IP, "cle-de-test-non-publique"]) {
      expect(ecrit()).not.toContain(interdit);
    }
  });

  it("n'écrit jamais une valeur qui n'a pas la forme d'un code", async () => {
    reponse({ success: false, "error-codes": [`adresse ${IP}`, 12, "bad-request"] });
    expect(await verifyTurnstile(JETON, IP)).toBe(false);
    expect(ecrit()).toContain("bad-request");
    expect(ecrit()).not.toContain(IP);
  });

  it("jeton absent, HTTP en erreur, réseau coupé : refus, et raison écrite", async () => {
    expect(await verifyTurnstile(null, IP)).toBe(false);
    expect(ecrit()).toContain("jeton-absent");
    reponse({}, 503);
    expect(await verifyTurnstile(JETON, IP)).toBe(false);
    expect(ecrit()).toContain("http-503");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error(`échec vers ${IP}`)));
    expect(await verifyTurnstile(JETON, IP)).toBe(false);
    expect(ecrit()).toContain("injoignable");
    expect(ecrit()).not.toContain(IP);
  });

  it("un jeton accepté n'écrit rien", async () => {
    reponse({ success: true });
    expect(await verifyTurnstile(JETON, IP)).toBe(true);
    expect(journal).not.toHaveBeenCalled();
  });
});
