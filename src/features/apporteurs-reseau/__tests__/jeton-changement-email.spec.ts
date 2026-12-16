/**
 * Liens signés du changement d'adresse e-mail (plan 2026-12-12, lot 2) : la signature dépend de TOUT ce que la charge
 * contient, l'échéance est signée, les deux actions ne se remplacent pas, et le lien ne porte jamais le jeton personnel.
 */
import { describe, expect, it } from "vitest";

import {
  lienConfirmerChangementEmail,
  lienOpposerChangementEmail,
  signatureConfirmerEmailValide,
  signatureOpposerEmailValide,
  type EmpreintesDemande,
} from "../jeton-changement-email";

// Posé AVANT les corps de `describe` (les signatures y sont calculées à la collecte, pas dans un `it`).
process.env["AUTH_SECRET"] = "secret-de-test-auth";

const D: EmpreintesDemande = {
  demandeId: "11111111-1111-4111-8111-111111111111",
  apporteurId: "33333333-3333-4333-8333-333333333333",
  ancienEmailHash: "a".repeat(64),
  nouvelEmailHash: "b".repeat(64),
};
const T0 = new Date("2026-12-12T10:00:00Z");
const sig = (lien: string | null) => (lien ?? "").split("/").pop() ?? "";

describe("forme du lien", () => {
  it("/apporteur/dossier/email/<idDemande>/<signature>, jamais le jeton personnel", () => {
    const l = lienConfirmerChangementEmail(D, T0)!;
    expect(l).toMatch(
      /^https?:\/\/[^/]+\/apporteur\/dossier\/email\/11111111-1111-4111-8111-111111111111\/[A-Za-z0-9_.-]+$/,
    );
    expect(l).not.toContain(D.apporteurId);
    expect(l).not.toContain(D.ancienEmailHash);
    expect(l).not.toContain("@");
    expect(lienOpposerChangementEmail(D)).toMatch(/\/apporteur\/dossier\/email\/11111111-/);
  });
});

describe("confirmer : signature à échéance (24 h)", () => {
  const s = sig(lienConfirmerChangementEmail(D, T0));
  const seconde = Math.floor(T0.getTime() / 1000);

  it("valide avant l'échéance, invalide à l'échéance et après", () => {
    expect(signatureConfirmerEmailValide(D, s, seconde + 3600)).toBe(true);
    expect(signatureConfirmerEmailValide(D, s, seconde + 86_400 - 1)).toBe(true);
    expect(signatureConfirmerEmailValide(D, s, seconde + 86_400)).toBe(false);
    expect(signatureConfirmerEmailValide(D, s, seconde + 90_000)).toBe(false);
  });

  it.each([
    ["l'identifiant de demande", { demandeId: "22222222-2222-4222-8222-222222222222" }],
    ["l'apporteur", { apporteurId: "44444444-4444-4444-8444-444444444444" }],
    ["l'empreinte de l'ancienne adresse", { ancienEmailHash: "c".repeat(64) }],
    ["l'empreinte de la nouvelle adresse", { nouvelEmailHash: "c".repeat(64) }],
  ])("changer %s invalide la signature", (_n, over) => {
    expect(signatureConfirmerEmailValide({ ...D, ...over }, s, seconde + 60)).toBe(false);
  });

  it("l'échéance est SIGNÉE : la modifier invalide", () => {
    const [exp, mac] = s.split(".");
    const rallongee = `${Number(exp) + 86_400}.${mac}`;
    expect(signatureConfirmerEmailValide(D, rallongee, seconde + 90_000)).toBe(false);
  });

  it("la signature de confirmation ne sert pas à s'opposer, et inversement", () => {
    expect(signatureOpposerEmailValide(D, s)).toBe(false);
    const o = sig(lienOpposerChangementEmail(D));
    expect(signatureConfirmerEmailValide(D, o, seconde + 60)).toBe(false);
  });
});

describe("opposer : sans échéance signée", () => {
  const o = sig(lienOpposerChangementEmail(D));
  it("valide, sans échéance dans la signature (la durée se lit en base)", () => {
    expect(o).not.toContain(".");
    expect(signatureOpposerEmailValide(D, o)).toBe(true);
  });
  it.each([
    ["l'identifiant de demande", { demandeId: "22222222-2222-4222-8222-222222222222" }],
    ["l'apporteur", { apporteurId: "44444444-4444-4444-8444-444444444444" }],
    ["l'ancienne empreinte", { ancienEmailHash: "c".repeat(64) }],
    ["la nouvelle empreinte", { nouvelEmailHash: "c".repeat(64) }],
  ])("changer %s invalide la signature", (_n, over) => {
    expect(signatureOpposerEmailValide({ ...D, ...over }, o)).toBe(false);
  });
  it("signature vide, tronquée ou fantaisiste : refusée", () => {
    for (const x of ["", o.slice(0, 20), "n-importe-quoi", `${o}x`]) {
      expect(signatureOpposerEmailValide(D, x)).toBe(false);
    }
  });
  it("la casse de l'identifiant ne change rien (la charge est normalisée en minuscules)", () => {
    expect(signatureOpposerEmailValide({ ...D, demandeId: D.demandeId.toUpperCase() }, o)).toBe(
      true,
    );
  });
});

describe("sans secret en production : rien n'est signé", () => {
  it("lien nul et signature jamais valide", () => {
    const avant = { secret: process.env["AUTH_SECRET"], env: process.env["NODE_ENV"] };
    delete process.env["AUTH_SECRET"];
    (process.env as Record<string, string>)["NODE_ENV"] = "production";
    try {
      expect(lienConfirmerChangementEmail(D, T0)).toBeNull();
      expect(lienOpposerChangementEmail(D)).toBeNull();
      expect(signatureOpposerEmailValide(D, "x".repeat(43))).toBe(false);
    } finally {
      process.env["AUTH_SECRET"] = avant.secret;
      (process.env as Record<string, string | undefined>)["NODE_ENV"] = avant.env;
    }
  });
});
