/**
 * Accusé de candidature : la salutation ouvre le message, seule sur sa ligne, avec le PRÉNOM
 * (jamais le nom complet). Constat de la campagne d'essais du 2026-12-04 (défaut n° 9) :
 * « Bonjour Camille Essai, » arrivait après la première phrase.
 */
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env["DATABASE_URL"] ??= "postgresql://stub:stub@stub.invalid:5432/stub";
  process.env["REDIS_URL"] ??= "redis://stub.invalid:6379";
});

import { renderEmailTemplate } from "@/lib/email/templates";

const CAS: ReadonlyArray<[string, Record<string, unknown>]> = [
  ["offre", { contactName: "Camille Essai", offerTitle: "Monteur vidéo" }],
  ["offre + habillage apporteur", { contactName: "Camille Essai", apporteur: true }],
  ["mission", { contactName: "Camille Essai", mission: true }],
  ["intervenant", { contactName: "Camille Essai", intervenant: true }],
];

describe("candidature-recue — salutation en tête", () => {
  for (const [nom, payload] of CAS) {
    it(`${nom} : « Bonjour Camille, » en première ligne, sans le nom de famille`, async () => {
      const r = await renderEmailTemplate("candidature-recue", "fr", payload);
      const lignes = r.text
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const i = lignes.findIndex((l) => /^Bonjour/.test(l));
      expect(lignes[i]).toBe("Bonjour Camille,");
      // Aucune phrase du corps ne précède la salutation (le titre, lui, est en majuscules).
      const avant = lignes.slice(0, i).join(" ");
      expect(avant).not.toMatch(/Votre candidature (?:au poste|à nos missions|d'intervenant)/);
      expect(r.text.indexOf("Bonjour Camille,")).toBeLessThan(
        r.text.search(/Merci|Votre candidature (?:au|à|d)/),
      );
      expect(r.text).not.toContain("Essai");
    });
  }

  it("sans nom : « Bonjour, » seul", async () => {
    const r = await renderEmailTemplate("candidature-recue", "fr", {});
    expect(r.text).toMatch(/^\s*Bonjour,\s*$/m);
  });
});
