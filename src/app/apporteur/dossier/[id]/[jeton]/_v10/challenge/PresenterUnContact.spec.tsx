// « Présenter un contact » (lot 5-F1) : états vide, normal et erreur du composant.
import { fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";

import { messagesPresentation } from "./messages-presentation";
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

  it("chaque bouton copie le lien ou le message entier", async () => {
    const writeText = vi.fn(async (_texte: string) => {});
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(<PresenterUnContact lien={LIEN} carte={null} presentes={[]} />);
    const attendus: [string, string][] = [
      ["Copier le lien", LIEN],
      ...messagesPresentation(LIEN).map((m): [string, string] => [m.copier, m.texte]),
    ];
    for (const [nom, texte] of attendus) {
      fireEvent.click(screen.getByRole("button", { name: nom }));
      expect(writeText).toHaveBeenLastCalledWith(texte);
    }
    vi.unstubAllGlobals();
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
