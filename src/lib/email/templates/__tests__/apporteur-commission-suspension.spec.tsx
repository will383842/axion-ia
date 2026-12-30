import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "../index";
describe("commission suspendue, puis libérée (art. 4.2 bis)", () => {
  it("prévient l'apporteur sans nommer le client ni promettre de délai", async () => {
    const s = await renderEmailTemplate("apporteur-commission-suspension" as never, "fr", {
      contactName: "Claire Martin",
      etat: "suspendue",
    });
    expect(s.subject).toBe("Une de vos commissions est suspendue");
    expect(s.text).toContain("article 4.2 bis");
    const l = await renderEmailTemplate("apporteur-commission-suspension" as never, "fr", {
      contactName: "Claire Martin",
      etat: "levee",
    });
    expect(l.subject).toBe("Votre commission reprend son cours");
  });
});

describe("les mêmes e-mails quand ils ne portent que des primes", () => {
  const rendre = (nom: string, plus: object) =>
    renderEmailTemplate(nom as never, "fr", { contactName: "Claire Martin", ...plus });

  it.each([
    ["apporteur-releve", {}, "Votre prime est facturée"],
    ["apporteur-virement-fait", {}, "Votre prime est virée"],
    ["apporteur-commission-suspension", { etat: "suspendue" }, "Une de vos primes est suspendue"],
    ["apporteur-commission-suspension", { etat: "levee" }, "Votre prime reprend son cours"],
  ])(
    "%s %o : « prime » en objet et dans le texte, jamais « commission »",
    async (nom, o, sujet) => {
      const r = await rendre(nom, { ...o, prime: true, montant: "300,00 €", numeros: "n° X" });
      expect(r.subject).toBe(sujet);
      const t = r.text.replace(/\s+/g, " ");
      expect(t).toContain("prime");
      expect(t).not.toMatch(/votre commission|la commission/i);
    },
  );

  it("virement sans montant : « de votre prime »", async () => {
    const r = await rendre("apporteur-virement-fait", { prime: true });
    expect(r.text.replace(/\s+/g, " ")).toContain("Le virement de votre prime est parti");
    const m = await rendre("apporteur-virement-fait", { prime: true, montant: "300,00 €" });
    expect(m.text.replace(/\s+/g, " ")).toContain(
      "Le virement de votre prime (300,00 €) est parti",
    );
  });
});

describe("manquement ou fraude (art. 4.5 bis)", () => {
  it("donne les faits, les conséquences, et la contestation sous trente jours", async () => {
    const r = await renderEmailTemplate("apporteur-manquement" as never, "fr", {
      contactName: "Claire Martin",
      faits: "L'entreprise déclare n'avoir jamais échangé avec vous.",
    });
    expect(r.subject).toBe("Manquement constaté sur votre déclaration");
    const t = r.text.replace(/\s+/g, " ");
    expect(t).toContain("L'entreprise déclare n'avoir jamais échangé avec vous.");
    expect(t).toContain("article 4.5 bis");
    expect(t).toContain("trente jours");
  });
});

describe("manquement : avis au parrain", () => {
  it("un simple avis, sans les faits", async () => {
    const r = await renderEmailTemplate("apporteur-manquement" as never, "fr", {
      contactName: "Paul Martin",
      parrain: true,
    });
    expect(r.subject).toBe("Une part de parrainage est retirée");
    expect(r.text).not.toContain("Les faits sont les suivants");
  });
});

describe("produit non commissionné (A1.7)", () => {
  it("porte la décision et son motif", async () => {
    const r = await renderEmailTemplate("apporteur-non-commissionne" as never, "fr", {
      contactName: "Claire Martin",
      motifNonCommissionne: "Atelier interne, hors offre.",
      articleContrat: "annexe 1, A1.8",
    });
    expect(r.subject).toBe("Une prestation n'est pas commissionnée");
    const t = r.text.replace(/\s+/g, " ");
    expect(t).toContain("Atelier interne, hors offre.");
    expect(t).toContain("(annexe 1, A1.8)");
  });
});
