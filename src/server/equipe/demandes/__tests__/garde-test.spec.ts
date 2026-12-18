/**
 * @vitest-environment node
 *
 * Décision B : `contactName` et `contactEmail` sont stockés CHIFFRÉS (`enc:v…`). Le repérage des demandes de test doit
 * les déchiffrer AVANT de les regarder ; sinon il ne reconnaît jamais rien en production.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { encryptPii } from "@/lib/pii-crypto";

import { CLE_DE_TEST } from "../../../../../tests/outils/fixtures-enregistreur";
import { estSoumissionDeTest, soumissionsDeTest } from "../garde-test";

beforeEach(() => {
  vi.stubEnv("PII_ENCRYPTION_KEY", CLE_DE_TEST);
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("estSoumissionDeTest : valeurs CHIFFRÉES comme en base", () => {
  it("une adresse de la maison, chiffrée, est reconnue comme un test", () => {
    const email = encryptPii("prenom.fictif@axion-ia.com");
    expect(email.startsWith("enc:")).toBe(true);
    expect(
      estSoumissionDeTest({ contactName: encryptPii("Prénom Fictif"), contactEmail: email }),
    ).toBe(true);
  });
  it("le mot « essai » dans le nom, chiffré, est reconnu", () => {
    expect(
      estSoumissionDeTest({
        contactName: encryptPii("Essai Démo"),
        contactEmail: encryptPii("camille@exemple.invalid"),
      }),
    ).toBe(true);
  });
  it("une vraie demande, chiffrée, n'est pas un test", () => {
    expect(
      estSoumissionDeTest({
        contactName: encryptPii("Marie Durand"),
        contactEmail: encryptPii("marie@client.invalid"),
      }),
    ).toBe(false);
  });
  it("valeur illisible (chiffré abîmé) : « pas un test », jamais d'exception", () => {
    expect(estSoumissionDeTest({ contactName: "enc:v1:zz:zz:zz", contactEmail: "enc:v1:00" })).toBe(
      false,
    );
  });
  it("soumissionsDeTest : lit la base chiffrée et rend les seuls essais ; rien n'est supprimé", async () => {
    const findMany = vi.fn(async () => [
      {
        id: "s1",
        contactName: encryptPii("Prénom Fictif"),
        contactEmail: encryptPii("prenom.fictif@axion-ia.com"),
      },
      {
        id: "s2",
        contactName: encryptPii("Marie Durand"),
        contactEmail: encryptPii("marie@client.invalid"),
      },
    ]);
    const r = await soumissionsDeTest({ submission: { findMany } } as never, ["s1", "s2"]);
    expect([...r]).toEqual(["s1"]);
  });
});
