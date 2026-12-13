import { describe, expect, it } from "vitest";

import {
  champsTypeSchema,
  creationTypeSchema,
  motInterditPublic,
  typeDepuisFormData,
} from "../types-schemas";

const BASE = {
  hubSlug: "comptabilite",
  libelleInterne: "Comptable",
  libellePublic: "Comptabilité",
  titreHub: "Les collaborateurs d’Axion-IA.com qui tiennent vos comptes",
  phraseHub: "",
  faq: [],
  jetonCouleur: "sage",
  forme: "carre",
  ordre: 70,
  actif: true,
};

describe("schéma d'un type", () => {
  it("accepte un type neuf", () => {
    expect(creationTypeSchema.safeParse({ ...BASE, slug: "comptable" }).success).toBe(true);
  });

  it("refuse un jeton ou une forme hors liste, une valeur hex", () => {
    expect(champsTypeSchema.safeParse({ ...BASE, jetonCouleur: "#9a3412" }).success).toBe(false);
    expect(champsTypeSchema.safeParse({ ...BASE, forme: "etoile" }).success).toBe(false);
  });

  it("refuse une adresse mal formée et un slug de type avec tiret", () => {
    expect(champsTypeSchema.safeParse({ ...BASE, hubSlug: "Mise en relation" }).success).toBe(
      false,
    );
    expect(creationTypeSchema.safeParse({ ...BASE, slug: "comp-table" }).success).toBe(false);
  });

  it("refuse plus de 4 Q/R", () => {
    const qr = { question: "Q ?", reponse: "R." };
    expect(champsTypeSchema.safeParse({ ...BASE, faq: [qr, qr, qr, qr, qr] }).success).toBe(false);
  });

  it.each([
    "Le réseau d’Axion-IA.com",
    "Nos apporteurs",
    "Un collaborateur indépendant",
    "Premier rendez-vous gratuit",
    "Aucun gain garanti",
    "Dès 1 490 €",
    "À Grenoble",
    "Les collaborateurs d’Axion-IA",
  ])("garde lexicale sur le titre public : « %s » refusé", (titreHub) => {
    expect(champsTypeSchema.safeParse({ ...BASE, titreHub }).success).toBe(false);
  });

  it("le libellé INTERNE peut dire « apporteur »", () => {
    expect(
      champsTypeSchema.safeParse({ ...BASE, libelleInterne: "Apporteur d'affaires" }).success,
    ).toBe(true);
    expect(motInterditPublic("Apporteur d'affaires")).not.toBeNull();
  });
});

describe("typeDepuisFormData", () => {
  it("lit les Q/R par paires et ignore les paires vides", () => {
    const fd = new FormData();
    fd.set("slug", "Comptable");
    fd.set("hubSlug", "comptabilite");
    fd.set("faq_q_0", "Que font-ils ?");
    fd.set("faq_r_0", "Ils tiennent vos comptes.");
    fd.set("faq_q_1", "");
    fd.set("faq_r_1", "");
    fd.set("actif", "on");
    const o = typeDepuisFormData(fd);
    expect(o["slug"]).toBe("comptable");
    expect(o["faq"]).toEqual([
      { question: "Que font-ils ?", reponse: "Ils tiennent vos comptes." },
    ]);
    expect(o["actif"]).toBe(true);
    expect(o["ordre"]).toBe(100);
  });
});
