import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { egalesDureeConstante, hmacSha256, sha256 } from "../hmac";

const enc = (s: string) => new TextEncoder().encode(s);
const hex = (u: Uint8Array) => Buffer.from(u).toString("hex");

describe("HMAC-SHA256 sans node:crypto (routes edge)", () => {
  it.each(["", "abc", "a".repeat(55), "a".repeat(56), "a".repeat(64), "é".repeat(200)])(
    "sha256 identique à node:crypto (%#)",
    (m) => {
      expect(hex(sha256(enc(m)))).toBe(createHash("sha256").update(m).digest("hex"));
    },
  );

  it.each([
    ["cle-de-test-0123456789", "marque\neyJ0IjoxfQ\n1"],
    ["k".repeat(100), "message"],
    ["cle-de-test-0123456789", ""],
  ])("hmac identique à node:crypto (%#)", (cle, msg) => {
    expect(hex(hmacSha256(enc(cle), enc(msg)))).toBe(
      createHmac("sha256", cle).update(msg).digest("hex"),
    );
  });

  it("comparaison à durée constante", () => {
    expect(egalesDureeConstante("abc", "abc")).toBe(true);
    expect(egalesDureeConstante("abc", "abd")).toBe(false);
    expect(egalesDureeConstante("abc", "ab")).toBe(false);
  });
});
