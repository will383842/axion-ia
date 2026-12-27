// « Présenter un contact » (lot 5-F1) : états vide, normal et erreur du composant.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";

import { PresenterUnContact } from "./PresenterUnContact";

const LIEN = "https://exemple.invalid/fr/apporteur-affaires?presente-par=aaaaaaaaaa";

const CARTE = {
  qr: "data:image/png;base64,QR",
  pdf: "data:application/pdf;base64,PDF",
  nomQr: "qr.png",
  nomPdf: "carte.pdf",
};

describe("PresenterUnContact", () => {
  beforeEach(() => vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "true"));
  afterEach(() => vi.unstubAllEnvs());
  const rendu = (p: Parameters<typeof PresenterUnContact>[0]) =>
    renderToStaticMarkup(<PresenterUnContact {...p} />);

  it("état vide : le lien et la phrase d'attente", () => {
    const html = rendu({ lien: LIEN, carte: null, presentes: [] });
    expect(html).toContain("aaaaaaaaaa");
    expect(html).toContain("Aucun contact présenté pour le moment.");
    expect(html).toMatch(/compte seulement si elle n’a\s+encore ni candidature ni contrat/);
    expect(html).toContain("le premier lien enregistré qui compte");
    expect(formulesInterdites(html)).toEqual([]);
  });

  it("état normal : prénom, initiale, état, sans montant", () => {
    const html = rendu({
      lien: null,
      carte: CARTE,
      presentes: [
        {
          prenom: "Camille",
          initiale: "E.",
          etat: "en_signature",
        },
        { prenom: "Dominique", initiale: "M.", etat: "signe" },
      ],
    });
    expect(html).toContain("Camille E.");
    expect(html).toContain("En signature");
    expect(html).toContain("Signé");
    expect(html).not.toMatch(/présenté le|\d{4}|sans suite|refus/i);
    expect(html).toContain("Votre lien n’est pas disponible");
    expect(html).not.toContain("€");
  });

  it("trois messages avec le lien, chacun copiable, et la carte avec ses deux fichiers", () => {
    const html = rendu({ lien: LIEN, carte: CARTE, presentes: [] });
    for (const bouton of [
      "Copier le lien",
      "Copier le message LinkedIn",
      "Copier le SMS",
      "Copier l’e-mail",
    ])
      expect(html).toContain(bouton);
    expect(html).toContain('download="carte.pdf"');
    expect(html).toContain('download="qr.png"');
  });

  it("lien désactivé : ni message, ni carte, ni QR, sans dire pourquoi", () => {
    const html = rendu({ lien: null, carte: CARTE, presentes: [] });
    expect(html).toContain("Votre lien n’est pas disponible");
    expect(html).not.toMatch(/Copier|data:|presente-par|désactiv|révoqu/i);
  });

  it("réglage éteint : rien", () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "");
    expect(rendu({ lien: LIEN, carte: CARTE, presentes: [] })).toBe("");
    expect(rendu({ erreur: true, hrefReessayer: "/x" })).toBe("");
  });

  it("état erreur : un lien pour réessayer", () => {
    expect(rendu({ erreur: true, hrefReessayer: "/x" })).toContain('role="alert"');
  });
});
