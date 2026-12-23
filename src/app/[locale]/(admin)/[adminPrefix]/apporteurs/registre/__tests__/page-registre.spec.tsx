// Lot 9 : contrôle du registre. Lecture seule ; lien vers la fiche de chaque apporteur.
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "admin" }),
}));
const piece = vi.hoisted(() => ({
  dates: new Map<string, Date>(),
  lignes: [] as Array<Record<string, unknown>>,
  demandes: [] as string[][],
}));
vi.mock("@/features/apporteurs-reseau/controle-registre", () => ({
  validesSurJustificatif: async (ids: string[]) => {
    piece.demandes.push(ids);
    return new Map([...piece.dates].filter(([id]) => ids.includes(id)));
  },
  libelleValideSurJustificatif: () => "Validé sur justificatif (05/12/2026)",
  listerRegistreEnDefautPage: async () => ({
    lignes: piece.lignes,
    suite: false,
    curseurSuivant: null,
  }),
  compterRegistreEnDefaut: async () => piece.lignes.length,
}));

import { beforeEach } from "vitest";

import Page from "../page";

const A = "aaaaaaaa-1111-4111-8111-111111111111";
const B = "bbbbbbbb-2222-4222-8222-222222222222";
const C = "cccccccc-3333-4333-8333-333333333333";
const ligne = (apporteurId: string, etat: string, alerteeAt: Date | null = null) => ({
  apporteurId,
  etat,
  etatDepuis: new Date("2026-11-01T10:00:00Z"),
  consecutifs: 2,
  alerteeAt,
});
const rendre = async () =>
  renderToStaticMarkup(
    (await Page({ params: Promise.resolve({ adminPrefix: "x" }) })) as ReactElement,
  );

beforeEach(() => {
  piece.dates = new Map();
  piece.demandes = [];
  piece.lignes = [ligne(A, "fermee"), ligne(B, "introuvable")];
});

describe("Contrôle du registre", () => {
  it("lie chaque ligne à la fiche de l'apporteur et traduit l'état", async () => {
    const el = await Page({ params: Promise.resolve({ adminPrefix: "x" }) });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toContain("/fr/x/apporteurs/aaaaaaaa-1111-4111-8111-111111111111");
    expect(html).toContain("Fermée au registre");
    expect(html).toContain("2 contrôles");
  });

  it("introuvable sans justificatif conforme : texte actuel", async () => {
    const el = await Page({ params: Promise.resolve({ adminPrefix: "x" }) });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toContain("Introuvable au registre");
    expect(html).not.toContain("Validé sur justificatif");
  });

  it("introuvable avec justificatif conforme : « Validé sur justificatif »", async () => {
    piece.dates.set(B, new Date("2026-12-05T10:00:00Z"));
    const el = await Page({ params: Promise.resolve({ adminPrefix: "x" }) });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toContain("Validé sur justificatif (05/12/2026)");
    expect(html).not.toContain("Introuvable au registre");
  });

  it("« Fermée au registre » reste affiché même avec une pièce", async () => {
    piece.dates.set(A, new Date("2026-12-05T10:00:00Z"));
    const html = await rendre();
    expect(html).toContain("Fermée au registre");
  });

  it("deux introuvables dont un seul a la pièce : un seul « Validé »", async () => {
    piece.lignes = [ligne(B, "introuvable"), ligne(C, "introuvable")];
    piece.dates.set(B, new Date("2026-12-05T10:00:00Z"));
    const html = await rendre();
    expect(html.match(/Validé sur justificatif/g)).toHaveLength(1);
    expect(html.match(/Introuvable au registre/g)).toHaveLength(1);
    expect(piece.demandes).toEqual([[B, C]]); // une seule requête groupée
  });

  it("validé + alerte déjà partie : « Alerte envoyée avant validation »", async () => {
    piece.lignes = [ligne(B, "introuvable", new Date("2026-12-02T10:00:00Z"))];
    piece.dates.set(B, new Date("2026-12-05T10:00:00Z"));
    expect(await rendre()).toContain("Alerte envoyée avant validation");
  });

  it("non validé + alerte : « Alerte envoyée » seule", async () => {
    piece.lignes = [ligne(B, "introuvable", new Date("2026-12-02T10:00:00Z"))];
    const html = await rendre();
    expect(html).toContain("Alerte envoyée");
    expect(html).not.toContain("avant validation");
  });
});
