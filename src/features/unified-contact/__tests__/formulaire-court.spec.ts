/**
 * Formulaire court de /contact (3 champs) : même contrat serveur, rien de perdu.
 * Le schéma court accepte nom + e-mail + message (+ consentement porté par l'envoi), rend l'objet, la ville et le
 * téléphone facultatifs, et garde toutes les exigences utiles (e-mail, message de 20 caractères, téléphone lisible).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { unifiedContactSchemaCourt } from "../schema-court";

const base = {
  type: null,
  nom: "Camille Dupont",
  email: "camille@exemple.fr",
  telephone: null,
  ville: null,
  message: "Bonjour, nous voudrions en savoir plus sur la Journée IA.",
  consent: true,
};

describe("schéma du formulaire court", () => {
  it("accepte trois champs : l'objet vaut « autre », téléphone et ville absents", () => {
    const r = unifiedContactSchemaCourt.safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.type).toBe("autre");
      expect(r.data.telephone).toBeUndefined();
      expect(r.data.nom).toBe("Camille Dupont");
    }
  });
  it("garde le téléphone et l'entreprise quand ils sont donnés", () => {
    const r = unifiedContactSchemaCourt.safeParse({
      ...base,
      telephone: "06 12 34 56 78",
      companyName: "Exemple SAS",
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.companyName).toBe("Exemple SAS");
  });
  it("refuse un téléphone illisible, un e-mail faux, un message court, un nom vide, l'absence de consentement", () => {
    for (const faute of [
      { telephone: "abc" },
      { email: "pas-un-mail" },
      { message: "trop court" },
      { nom: " " },
      { consent: false },
    ])
      expect(
        unifiedContactSchemaCourt.safeParse({ ...base, ...faute }).success,
        JSON.stringify(faute),
      ).toBe(false);
  });
  it("garde un objet valide venu de ?type=", () => {
    const r = unifiedContactSchemaCourt.safeParse({ ...base, type: "formation" });
    expect(r.success && r.data.type).toBe("formation");
  });
  it("accepte « un projet » : type « autre », sous-type « client »", () => {
    const r = unifiedContactSchemaCourt.safeParse({ ...base, type: "autre", subType: "client" });
    expect(r.success && [r.data.type, r.data.subType]).toEqual(["autre", "client"]);
  });
});

describe("branchement dans traiter.ts", () => {
  const src = readFileSync(resolve(__dirname, "../traiter.ts"), "utf8");
  it("la forme courte ne s'active que par forme=court sans prénom/nom de famille ; les autres schémas restent", () => {
    expect(src).toContain('formData.get("forme") === "court"');
    expect(src).toContain("!nouveau && ");
    for (const s of [
      "unifiedContactSchemaHerite",
      "unifiedContactSchemaEquipe",
      "unifiedContactSchemaEquipe : unifiedContactSchema;",
    ])
      expect(src).toContain(s);
  });
  it("le leurre, la limite de fréquence et Turnstile passent AVANT le schéma", () => {
    const i = src.indexOf("unifiedContactSchemaCourt.safeParse");
    for (const m of ["checkRateLimit(", "lireLeurre(formData)", "verifyTurnstile("]) {
      expect(src.indexOf(m)).toBeGreaterThan(-1);
      expect(src.indexOf(m)).toBeLessThan(i);
    }
  });
});

describe("rappel souhaité [ALLUMAGE-2]", () => {
  const src = readFileSync(resolve(__dirname, "../traiter.ts"), "utf8");
  it("le serveur refuse « rappel » sans téléphone, en désignant le champ, AVANT d'écrire en base", () => {
    const i = src.indexOf('champ: "telephone"');
    expect(i).toBeGreaterThan(-1);
    expect(i).toBeLessThan(src.indexOf("await creerOuRetrouver("));
  });
  it("le rappel va dans `details` ET dans l'alerte Telegram", () => {
    expect(src).toContain("...(rappelCoche ? { rappelSouhaite: true } : {})");
    expect(src).toContain("...(rappelCoche || rappelSouhaite ? { rappelSouhaite: true } : {})");
  });
  it("un refus du schéma désigne le champ fautif", () => {
    expect(src).toContain("parsed.error.issues[0]");
  });
  it("la fiche du message de la console affiche le rappel", () => {
    const fiche = readFileSync(
      resolve(
        __dirname,
        "../../../app/[locale]/(admin)/[adminPrefix]/submissions/_v2/SubmissionDetailContent.tsx",
      ),
      "utf8",
    );
    expect(fiche).toContain("rappel-souhaite");
  });
});
