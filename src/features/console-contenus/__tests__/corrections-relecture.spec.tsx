// @vitest-environment jsdom
// Corrections après relecture : confirmations avant publication ou modification en ligne, budget du
// fournisseur le plus près de son plafond, textes d'une campagne arrêtée.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  texte: vi.fn(async () => null),
  remplacer: vi.fn(async () => null),
  approuver: vi.fn(async () => {}),
}));
vi.mock("@/features/console-contenus/fiche/actions-article", () => ({
  corrigerTexteDepuisFiche: h.texte,
  remplacerDepuisFiche: h.remplacer,
  retirerDeGoogleDepuisFiche: async () => null,
  retirerDuSiteDepuisFiche: async () => null,
  remettreEnLigneDepuisFiche: async () => null,
}));
vi.mock("@/features/console-contenus/fiche/actions", () => ({
  approuverDepuisFiche: h.approuver,
  demanderModificationsDepuisFiche: async () => {},
  corrigerDepuisFiche: async () => null,
  ecarterDepuisFiche: async () => null,
  restaurerDepuisFiche: async () => null,
}));
vi.mock("@/features/console-contenus/relire/actions", () => ({
  approuverDepuisConsole: h.approuver,
  demanderModifsDepuisConsole: async () => {},
  ecarterDepuisConsole: async () => {},
  approuverEnForcantDepuisConsole: async () => {},
}));

import { CONFIRMATION_APPROBATION, CONFIRMATION_MODIFICATION } from "../confirmations";
import { BarreDecision } from "../fiche/BarreDecision";
import { GestesArticle } from "../fiche/GestesArticle";
import { CampagnesArretees } from "../relire/CampagnesArretees";
import { Liste } from "../relire/Liste";
import { filtreEcritsDeCampagneArretee } from "../compteurs-donnees";
import { budgetDuMois } from "../reglages/rythme/budget";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const gestes = (statut: string) =>
  ({
    statut,
    surGoogle: false,
    majVue: "2026-12-30T08:00:00.000Z",
    titre: "Titre",
    slug: "mon-article",
    extrait: "",
    metaTitre: "",
    metaDescription: "",
    corps: "<p>Corps</p>",
    horsCorps: [],
  }) as never;

describe("article en ligne : confirmation avant de modifier la page", () => {
  it.each(["Enregistrer", "Remplacer"])("« %s » : refusé, rien n'est envoyé", (bouton) => {
    const confirmer = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(
      <GestesArticle adminPrefix="px" cle="a-1" donnees={gestes("published")} peutRemplacer />,
    );
    const form = screen.getByText(bouton, { selector: "button" }).closest("form")!;
    fireEvent.submit(form);
    expect(confirmer).toHaveBeenCalledWith(CONFIRMATION_MODIFICATION);
    expect(h.texte).not.toHaveBeenCalled();
    expect(h.remplacer).not.toHaveBeenCalled();
  });

  it("article retiré : aucune question", async () => {
    const confirmer = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<GestesArticle adminPrefix="px" cle="a-1" donnees={gestes("archived")} peutRemplacer />);
    fireEvent.submit(screen.getByText("Enregistrer").closest("form")!);
    expect(confirmer).not.toHaveBeenCalled();
    await waitFor(() => expect(h.texte).toHaveBeenCalled());
  });
});

describe("« Approuver » demande confirmation", () => {
  const fiche = {
    reviewId: "r1",
    jobId: "j1",
    titre: "Mon guide",
    famille: "guide" as const,
    note: 90,
    campagne: null,
    creeLe: new Date("2026-12-30T08:00:00Z"),
    empreinte: null,
    retenuePorte: null,
  };

  it("sur la fiche", () => {
    const confirmer = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<BarreDecision adminPrefix="px" cle="j-j1" empreinte={null} aRelire enAttente />);
    expect(fireEvent.click(screen.getByRole("button", { name: "Approuver" }))).toBe(false);
    expect(confirmer).toHaveBeenCalledWith(CONFIRMATION_APPROBATION);
  });

  it("dans la liste", () => {
    const confirmer = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(
      <Liste adminPrefix="px" fiches={[fiche]} seuil={70} maintenant={new Date()} peutEcrire />,
    );
    const bouton = screen.getByRole("button", { name: "Approuver « Mon guide »" });
    expect(fireEvent.click(bouton)).toBe(false);
    expect(confirmer).toHaveBeenCalledWith(CONFIRMATION_APPROBATION);
  });

  it("textes d'une campagne arrêtée : « Lire » seulement", () => {
    expect(filtreEcritsDeCampagneArretee()).toMatchObject({ status: "cancelled" });
    const html = renderToStaticMarkup(
      <CampagnesArretees adminPrefix="px" fiches={[fiche]} maintenant={new Date()} />,
    );
    expect(html).toContain('href="/fr/px/contenus/article/j-j1"');
    expect(html).not.toContain("<button");
  });
});

describe("budget du mois", () => {
  const p = (provider: string, depense: number, plafond: number, plus = {}) => ({
    provider,
    monthlyCapUsd: plafond,
    currentMonthSpentUsd: depense,
    enabled: true,
    coupeParPlafond: false,
    ...plus,
  });
  const budget = (...providers: unknown[]) => budgetDuMois({ providers } as never);

  it("le plus près de son plafond, jamais une somme, désactivés écartés", () => {
    const r = budget(
      p("openai", 50, 200),
      p("anthropic", 62, 100),
      p("perplexity", 79, 80, { enabled: false }),
    );
    expect(r).toMatchObject({ nom: "Claude (Anthropic)", depense: 62, pourcent: 62 });
  });

  it("99,6 % s'affiche 99 ; 100 seulement au plafond", () => {
    expect(budget(p("openai", 99.6, 100))?.pourcent).toBe(99);
    expect(budget(p("openai", 29, 100))?.pourcent).toBe(29);
    expect(budget(p("openai", 100, 100))?.pourcent).toBe(100);
  });

  it("plafond 0 : aucun plafond ; coupé par son plafond : toujours montré", () => {
    expect(budget(p("unsplash", 0, 0))).toBeNull();
    expect(
      budget(
        p("openai", 10, 100),
        p("anthropic", 99, 100, { enabled: false, coupeParPlafond: true }),
      ),
    ).toMatchObject({ nom: "Claude (Anthropic)", arrete: true });
  });
});
