import { describe, expect, it } from "vitest";

import { memeSiren, recouperApporteur } from "../recoupement-apporteur";

const vide = { emailHash: null, telephone: null, siren: null };

describe("recoupement apporteur / entreprise présentée", () => {
  it("même e-mail (empreinte égale) : certain", () => {
    const r = recouperApporteur({
      apporteur: { ...vide, emailHash: "abc" },
      presentee: { ...vide, emailHash: "abc" },
    });
    expect(r).toEqual({ certain: ["meme-email"], aExaminer: [] });
  });

  it("même téléphone en 06 et en +33 : certain", () => {
    const r = recouperApporteur({
      apporteur: { ...vide, telephone: "06 12 34 56 78" },
      presentee: { ...vide, telephone: "+33612345678" },
    });
    expect(r.certain).toEqual(["meme-telephone"]);
  });

  it("même SIREN : certain", () => {
    const r = recouperApporteur({
      apporteur: { ...vide, siren: "111111111" },
      presentee: { ...vide, siren: "111111111" },
    });
    expect(r).toEqual({ certain: ["meme-siren"], aExaminer: [] });
  });

  it("SIREN d'un côté, SIRET d'un autre établissement de l'autre : certain", () => {
    const r = recouperApporteur({
      apporteur: { ...vide, siren: "111111111" },
      presentee: { ...vide, siren: "11111111100022" },
    });
    expect(r.certain).toEqual(["meme-siren"]);
  });

  it("SIREN invalide (trop court) de part et d'autre : jamais égal", () => {
    const r = recouperApporteur({
      apporteur: { ...vide, siren: "1234" },
      presentee: { ...vide, siren: "1234" },
    });
    expect(r).toEqual({ certain: [], aExaminer: [] });
  });

  it("valeurs vides : jamais égales", () => {
    expect(recouperApporteur({ apporteur: vide, presentee: vide })).toEqual({
      certain: [],
      aExaminer: [],
    });
    const r = recouperApporteur({
      apporteur: { ...vide, telephone: "  " },
      presentee: { ...vide, telephone: "" },
    });
    expect(r.certain).toEqual([]);
  });

  it("un SIREN manquant d'un côté : aucun faux positif", () => {
    const r = recouperApporteur({
      apporteur: { ...vide, siren: null },
      presentee: { ...vide, siren: "111111111" },
    });
    expect(r.certain).toEqual([]);
  });

  it("signal technique seul : à examiner, jamais certain", () => {
    const r = recouperApporteur({ apporteur: vide, presentee: vide, signalTechnique: true });
    expect(r).toEqual({ certain: [], aExaminer: ["signal-technique"] });
  });

  it("ne rend que des codes fermés, sans donnée personnelle", () => {
    const r = recouperApporteur({
      apporteur: { emailHash: "abc", telephone: "0612345678", siren: "111111111" },
      presentee: { emailHash: "abc", telephone: "0612345678", siren: "111111111" },
      signalTechnique: true,
    });
    const json = JSON.stringify(r);
    expect(json).not.toMatch(/abc|0612|111111111/);
  });
});

describe("memeSiren (fonction partagée par la console et le passage quotidien)", () => {
  it("SIREN, SIRET du même SIREN et espaces : même entreprise", () => {
    expect(memeSiren("732 829 320", "73282932000074")).toBe(true);
  });
  it("deux valeurs vides, nulles ou invalides ne sont jamais égales", () => {
    expect(memeSiren("", "")).toBe(false);
    expect(memeSiren(null, undefined)).toBe(false);
    expect(memeSiren("1234", "1234")).toBe(false);
  });
  it("SIREN différents : pas la même entreprise", () => {
    expect(memeSiren("732829320", "552100554")).toBe(false);
  });
});
