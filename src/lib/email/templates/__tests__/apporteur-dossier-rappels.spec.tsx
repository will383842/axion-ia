import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "../index";

const base = {
  contactName: "Claire Martin",
  dossierUrl: "https://axion-ia.com/apporteur/dossier/x/y",
};

describe("apporteur-dossier-lien : le rappel garde le sujet et le lien, change l'en-tête", () => {
  it("premier envoi : pas de mention de rappel", async () => {
    const r = await renderEmailTemplate("apporteur-dossier-lien", "fr", base);
    expect(r.html).not.toContain("rappel");
    expect(r.html).toContain("apporteur/dossier/x/y");
  });
  it("J+3 et J+7 : objets distincts, même lien, texte de rappel, vouvoiement", async () => {
    const premier = await renderEmailTemplate("apporteur-dossier-lien", "fr", base);
    const j3 = await renderEmailTemplate("apporteur-dossier-lien", "fr", { ...base, rappel: 1 });
    const j7 = await renderEmailTemplate("apporteur-dossier-lien", "fr", { ...base, rappel: 2 });
    expect(j3.subject).toBe("Rappel : votre contrat d'apporteur vous attend");
    expect(j7.subject).toBe("Dernier rappel : votre contrat d'apporteur");
    expect(premier.subject).not.toBe(j3.subject);
    expect(j3.html).toContain("Petit rappel");
    expect(j7.html).toContain("Dernier rappel");
    expect(j3.html).toContain("apporteur/dossier/x/y");
    expect(j7.html).toContain("apporteur/dossier/x/y");
  });

  it("rappel 2 : la date de fin n'apparaît que si elle est au format JJ/MM", async () => {
    const avec = await renderEmailTemplate("apporteur-dossier-lien", "fr", {
      ...base,
      rappel: 2,
      lienValableJusquAu: "15/12",
    });
    expect(avec.html).toContain("Ce lien restera valable jusqu&#x27;au 15/12.");
    expect(avec.text).toContain("Ce lien restera valable jusqu'au 15/12.");
    for (const mauvais of ["demain", "15/12/2026", "<b>15/12</b>", ""]) {
      const sans = await renderEmailTemplate("apporteur-dossier-lien", "fr", {
        ...base,
        rappel: 2,
        lienValableJusquAu: mauvais,
      });
      expect(sans.html).not.toContain("restera valable");
    }
  });
  it("rappel 1 ne dit pas la date ; nouveau lien : introduction dédiée, sujet du premier envoi", async () => {
    const j3 = await renderEmailTemplate("apporteur-dossier-lien", "fr", {
      ...base,
      rappel: 1,
      lienValableJusquAu: "15/12",
    });
    expect(j3.html).not.toContain("restera valable");
    const premier = await renderEmailTemplate("apporteur-dossier-lien", "fr", base);
    const neuf = await renderEmailTemplate("apporteur-dossier-lien", "fr", {
      ...base,
      nouveauLien: true,
    });
    expect(neuf.subject).toBe(premier.subject);
    expect(neuf.text).toContain("Voici votre nouveau lien personnel, comme demandé.");
    expect(neuf.text).toContain("valable 30 jours");
    expect(neuf.html).toContain("apporteur/dossier/x/y");
  });
});
