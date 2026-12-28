// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";

import { decryptPii } from "@/lib/pii-crypto";

import { chiffrerTexteOuNull } from "../chiffrer-texte";

beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = "c".repeat(64);
});

describe("chiffrerTexteOuNull", () => {
  it.each([null, undefined, "", "   ", "\r\n\t", "\u00a0", "\u200b\ufeff "])(
    "texte vide (%j) : NULL, que la base accepte",
    (texte) => {
      expect(chiffrerTexteOuNull(texte)).toBeNull();
    },
  );

  it("texte présent : chiffré, et relu à l'identique", () => {
    const c = chiffrerTexteOuNull(" Objet fictif ");
    expect(c).toMatch(/^enc:v1:/);
    expect(decryptPii(c)).toBe(" Objet fictif ");
  });

  it("un objet reçu qui imite un texte chiffré est chiffré quand même, et reste lisible", () => {
    const imite = "enc:v1:00:11:22";
    const c = chiffrerTexteOuNull(imite);
    expect(c).not.toBe(imite);
    expect(decryptPii(c)?.trim()).toBe(imite);
  });
});
