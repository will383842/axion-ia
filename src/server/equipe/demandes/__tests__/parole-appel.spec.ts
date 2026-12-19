/**
 * @vitest-environment node
 * Les trois textes libres du journal d'appel : chiffrés par `chiffrerParole`, bornés, jamais en clair.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dechiffrerParole } from "@/lib/chiffrer-parole";
import {
  MAX_CONTROLE_MOTIF,
  MAX_NOTE_APPEL,
  MAX_PERSONNE_JOINTE,
  ParoleAppelTropLongue,
  preparerParoleAppel,
  preparerParolesAppel,
} from "../parole-appel";

const CLE = process.env["PII_ENCRYPTION_KEY"];
beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
});
afterEach(() => {
  if (CLE === undefined) delete process.env["PII_ENCRYPTION_KEY"];
  else process.env["PII_ENCRYPTION_KEY"] = CLE;
});

describe("parole-appel", () => {
  it("chiffre (jamais en clair) et se relit", () => {
    const v = preparerParoleAppel("note", "  a répondu, rappeler lundi  ");
    expect(v).not.toBeNull();
    expect(v).not.toContain("rappeler");
    expect(v!.startsWith("enc:v1:")).toBe(true);
    expect(dechiffrerParole(v!)).toBe("a répondu, rappeler lundi");
  });

  it("vide, blancs, null, undefined : null (colonne vide)", () => {
    for (const t of ["", "   ", null, undefined]) expect(preparerParoleAppel("note", t)).toBeNull();
  });

  it("borne chaque champ : à la borne passe, au-dessus est refusé (jamais coupé)", () => {
    const cas = [
      ["personneJointe", MAX_PERSONNE_JOINTE],
      ["note", MAX_NOTE_APPEL],
      ["controleMotif", MAX_CONTROLE_MOTIF],
    ] as const;
    for (const [champ, max] of cas) {
      expect(preparerParoleAppel(champ, "x".repeat(max))).not.toBeNull();
      expect(() => preparerParoleAppel(champ, "x".repeat(max + 1))).toThrow(ParoleAppelTropLongue);
    }
  });

  it("sans clé : lève, aucun repli en clair", () => {
    delete process.env["PII_ENCRYPTION_KEY"];
    expect(() => preparerParoleAppel("note", "texte")).toThrow(/PII_ENCRYPTION_KEY/);
    expect(preparerParoleAppel("note", "")).toBeNull();
  });

  it("les trois colonnes d'un coup", () => {
    const r = preparerParolesAppel({ personneJointe: "Mme X", note: null });
    expect(r.personneJointe?.startsWith("enc:v1:")).toBe(true);
    expect(r.note).toBeNull();
    expect(r.controleMotif).toBeNull();
  });
});
