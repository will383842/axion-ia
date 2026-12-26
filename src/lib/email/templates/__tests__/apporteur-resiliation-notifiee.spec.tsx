import { describe, expect, it } from "vitest";

import {
  COPY_RESILIATION_NOTIFIEE,
  validerChargeResiliation,
} from "../apporteur-resiliation-notifiee";
import { renderEmailTemplate } from "../index";

const INTERDITS = ["reproche", "objectif", "relance", "n'oubliez pas"];
const base = { prenom: "Claire", notifieeLe: "25 novembre 2026", effetLe: "25 décembre 2026" };
const FONDEMENTS = ["11.1-societe", "11.1-apporteur", "11.2", "12.5"] as const;

async function rendu(extra: Record<string, unknown>) {
  const r = await renderEmailTemplate("apporteur-resiliation-notifiee" as never, "fr", {
    ...base,
    ...extra,
  });
  return { ...r, t: r.text.replace(/\s+/g, " ") };
}

describe("apporteur-resiliation-notifiee", () => {
  for (const fondement of FONDEMENTS) {
    it(`${fondement} : date d'effet présente, aucun mot interdit`, async () => {
      const r = await rendu({
        fondement,
        motif: "Motif de test.",
        miseEnDemeureLe: "1 novembre 2026",
      });
      expect(r.t).toContain("25 décembre 2026");
      for (const mot of INTERDITS) expect(r.t.toLowerCase()).not.toContain(mot.toLowerCase());
    });
  }

  it("11.1 à l'initiative de la Société : texte de l'audit, sans motif", async () => {
    const r = await rendu({ fondement: "11.1-societe", motif: "NE DOIT PAS APPARAÎTRE" });
    expect(r.t).toContain("article 11.1");
    expect(r.t).toContain("continuer à nous présenter");
    expect(r.t).toContain("article 12.3");
    expect(r.t).toContain("article 12.2");
    expect(r.t).not.toContain("NE DOIT PAS APPARAÎTRE");
    expect(r.t.toLowerCase()).not.toContain("motif");
  });

  it("11.2 : porte le motif et la date de la mise en demeure", async () => {
    const r = await rendu({
      fondement: "11.2",
      motif: "Inexécution de l'article 8.",
      miseEnDemeureLe: "1 novembre 2026",
    });
    expect(r.t).toContain("article 11.2");
    expect(r.t).toContain("Inexécution de l'article 8.");
    expect(r.t).toContain("1 novembre 2026");
  });

  it("12.5 : porte le motif", async () => {
    const r = await rendu({ fondement: "12.5", motif: "Radiation constatée le 3 novembre 2026." });
    expect(r.t).toContain("article 12.5");
    expect(r.t).toContain("Radiation constatée le 3 novembre 2026.");
  });

  it("11.1 à l'initiative de l'apporteur : accusé de réception", async () => {
    const r = await rendu({ fondement: "11.1-apporteur" });
    expect(r.t).toContain("accusons réception");
    expect(r.t).toContain("25 novembre 2026");
  });

  it("salue par le prénom seul", async () => {
    const r = await rendu({ fondement: "11.1-societe", prenom: "Claire" });
    expect(r.t).toContain("Bonjour Claire,");
  });
});

describe("charge incomplète ou 12.5", () => {
  it("fondement inconnu : jamais de préavis ni de date, phrase neutre", async () => {
    const r = await rendu({ fondement: "11.3" });
    expect(r.t).toContain("la fin de votre contrat");
    expect(r.t).not.toContain("préavis");
    expect(r.t).not.toContain("prendra effet");
  });

  it("validerChargeResiliation lève sur fondement inconnu ou date d'effet absente", () => {
    expect(() => validerChargeResiliation({ ...base, fondement: "11.3" })).toThrow();
    expect(() => validerChargeResiliation({ prenom: "Claire" })).toThrow();
    expect(() => validerChargeResiliation({ ...base, fondement: "12.5", effetLe: "" })).toThrow();
    expect(() => validerChargeResiliation({ ...base, fondement: "11.2" })).not.toThrow();
  });

  it("11.1 Société sans date d'effet : ne renvoie pas à « notre notification »", async () => {
    const r = await rendu({ fondement: "11.1-societe", effetLe: "" });
    expect(r.t).not.toContain("notre notification");
  });

  it("12.5 : « Cause constatée », pas « décision », versement selon l'article 12.5", async () => {
    const r = await rendu({ fondement: "12.5", motif: "Décès." });
    expect(r.t).toContain("Cause constatée : Décès.");
    expect(r.t).not.toContain("Motif de cette décision");
    expect(r.t).not.toContain("versées normalement");
    expect(r.t).toContain("ayants droit");
  });

  it("textes : « attribuées ou réservées » (article 12.3)", async () => {
    const r = await rendu({ fondement: "11.2", motif: "x" });
    expect(r.t).toContain("attribuées ou réservées");
  });
});

describe("textes du gabarit : mots exclus", () => {
  it("ne contient ni « Grenoble » ni « gain garanti »", () => {
    const s = JSON.stringify(Object.values(COPY_RESILIATION_NOTIFIEE).map(String)).toLowerCase();
    expect(s).not.toContain("grenoble");
    expect(s).not.toContain("gain garanti");
    expect(s).not.toContain("aucun gain");
  });
});

describe("phrase des réservations maintenues", () => {
  const extra = { prenom: "Claire", effetLe: "25 décembre 2026", fondement: "11.1-societe" };

  it("présente quand la charge le dit", async () => {
    const r = await rendu({ ...extra, reservationsMaintenues: true });
    expect(r.t).toContain(COPY_RESILIATION_NOTIFIEE.maintenues);
  });

  it("par engagement : même droit, sans citer un article absent du contrat", async () => {
    const r = await rendu({ ...extra, reservationsMaintenues: true, maintienParEngagement: true });
    expect(r.t).toContain(COPY_RESILIATION_NOTIFIEE.maintenuesParEngagement);
    expect(r.t).not.toContain("12.1 bis");
  });

  it("sinon : e-mail identique au caractère près", async () => {
    const sans = await rendu(extra);
    const faux = await rendu({ ...extra, reservationsMaintenues: false });
    expect(faux.html).toBe(sans.html);
    expect(faux.text).toBe(sans.text);
    expect(sans.t).not.toContain("12.1 bis");
  });

  it.each(["11.1-apporteur", "11.2", "12.5"])("%s : jamais la phrase", async (fondement) => {
    const sans = await rendu({ ...extra, fondement });
    const avec = await rendu({ ...extra, fondement, reservationsMaintenues: true });
    expect(avec.html).toBe(sans.html);
    expect(avec.text).toBe(sans.text);
  });
});
