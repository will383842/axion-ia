import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { hashEmailForLookup } from "@/lib/security/email-hash";
import { EmpreinteSecretManquantError, secretEmpreinte } from "@/lib/security/empreinte-secret";
import { empreinteTour, LIBELLE_CLE_PERSONNE } from "@/features/tour-de-france/chiffrement";
import { hmacCommentaireRef } from "@/server/guides-reseau/origines";

const CLE = "a".repeat(64);
const AUTRE = "b".repeat(64);
const NOMS = ["PII_ENCRYPTION_KEY", "PII_EMPREINTE_SECRET", "PII_ENCRYPTION_KEYS_LECTURE"] as const;
const sauve: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const n of NOMS) {
    sauve[n] = process.env[n];
    delete process.env[n];
  }
});
afterEach(() => {
  for (const n of NOMS) {
    if (sauve[n] === undefined) delete process.env[n];
    else process.env[n] = sauve[n];
  }
});

describe("secretEmpreinte", () => {
  it("repli : sans PII_EMPREINTE_SECRET, renvoie PII_ENCRYPTION_KEY", () => {
    process.env["PII_ENCRYPTION_KEY"] = CLE;
    expect(secretEmpreinte()).toBe(CLE);
  });

  it("le secret posé l'emporte", () => {
    process.env["PII_ENCRYPTION_KEY"] = AUTRE;
    process.env["PII_EMPREINTE_SECRET"] = CLE;
    expect(secretEmpreinte()).toBe(CLE);
  });

  it("garde-fou : clés de lecture remplies sans secret d'empreinte lève", () => {
    process.env["PII_ENCRYPTION_KEY"] = CLE;
    process.env["PII_ENCRYPTION_KEYS_LECTURE"] = AUTRE;
    expect(() => secretEmpreinte()).toThrow(EmpreinteSecretManquantError);
  });

  it("garde-fou levé quand le secret est posé", () => {
    process.env["PII_ENCRYPTION_KEY"] = AUTRE;
    process.env["PII_ENCRYPTION_KEYS_LECTURE"] = CLE;
    process.env["PII_EMPREINTE_SECRET"] = CLE;
    expect(secretEmpreinte()).toBe(CLE);
  });
});

describe("empreintes inchangées", () => {
  it("e-mail : repli = HMAC historique sur PII_ENCRYPTION_KEY", () => {
    process.env["PII_ENCRYPTION_KEY"] = CLE;
    const attendu = hashEmailForLookup("a@b.fr");
    expect(attendu).toMatch(/^[0-9a-f]{64}$/);
    process.env["PII_EMPREINTE_SECRET"] = CLE;
    process.env["PII_ENCRYPTION_KEY"] = AUTRE;
    expect(hashEmailForLookup("a@b.fr")).toBe(attendu);
  });

  it("Tour : repli = HMAC historique (clé telle quelle)", () => {
    process.env["PII_ENCRYPTION_KEY"] = CLE;
    const attendu = createHmac("sha256", CLE).update(`${LIBELLE_CLE_PERSONNE}:x`).digest("hex");
    expect(empreinteTour(LIBELLE_CLE_PERSONNE, "x")).toBe(attendu);
    process.env["PII_EMPREINTE_SECRET"] = CLE;
    process.env["PII_ENCRYPTION_KEY"] = AUTRE;
    expect(empreinteTour(LIBELLE_CLE_PERSONNE, "x")).toBe(attendu);
  });

  it("guides réseau : même empreinte avec secret identique, erreur pendant une rotation sans secret", () => {
    process.env["PII_ENCRYPTION_KEY"] = CLE;
    const attendu = hmacCommentaireRef("ref");
    process.env["PII_EMPREINTE_SECRET"] = CLE;
    process.env["PII_ENCRYPTION_KEY"] = AUTRE;
    expect(hmacCommentaireRef("ref")).toBe(attendu);
    delete process.env["PII_EMPREINTE_SECRET"];
    process.env["PII_ENCRYPTION_KEYS_LECTURE"] = CLE;
    expect(() => hmacCommentaireRef("ref")).toThrow(EmpreinteSecretManquantError);
  });
});
