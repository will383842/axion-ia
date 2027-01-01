// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
const getCostsStats = vi.fn();
const getEcran = vi.fn();
const getParJour = vi.fn();
const getVue = vi.fn();
const changer = vi.fn();
const remettre = vi.fn();
const rafraichirCompteurs = vi.hoisted(() => vi.fn());

vi.mock("@/auth", () => ({ auth: (...a: unknown[]) => auth(...a) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => "pfx-essai" }));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  rafraichirCompteurs,
}));
vi.mock("@/features/console-contenus/reglages/rythme/rythme.css", () => ({}));
vi.mock("@/server/actions/content-gen/geo", () => ({
  getCostsStats: (...a: unknown[]) => getCostsStats(...a),
}));
vi.mock("@/server/actions/content-gen/plan-2027-console", () => ({
  getEcranPlan2027: (...a: unknown[]) => getEcran(...a),
  changerPlafondsPlan2027Action: (...a: unknown[]) => changer(...a),
}));
vi.mock("@/server/actions/content-gen/plan-365", () => ({
  getParJourPlan365: (...a: unknown[]) => getParJour(...a),
  getVuePlan365: (...a: unknown[]) => getVue(...a),
  remettreEnJeuPlan365Action: (...a: unknown[]) => remettre(...a),
}));

import Page from "../../../../../app/[locale]/(console-contenus)/[adminPrefix]/contenus/reglages/rythme/page";
import { enregistrerLimites, remettreEnJeu } from "../actions";
import { CONFIRMATION_REMISE } from "../Bloques";

const P = "pfx-essai";
const ECRAN = {
  plafondEffectif: { effectif: 5, bridePar: ["Publication par jour (MAX_PUBLISH_PER_DAY)"] },
  plafonds: {
    planParJour: { valeur: 5 },
    generation: { saisie: null },
    budgetUsd: { saisie: null, applique: 12 },
  },
};
const BLOQUE = {
  jobId: "j1",
  id: "A12",
  jourCible: "2027-01-04",
  question: "Comment trier ses factures ?",
  raison: "échec qui se reproduirait à l'identique",
  categorie: "erreur_definitive",
};

async function rendre(role: string, sp: Record<string, string> = {}) {
  auth.mockResolvedValue({ user: { role } });
  return render(
    await Page({
      params: Promise.resolve({ adminPrefix: P }),
      searchParams: Promise.resolve(sp),
    }),
  );
}

beforeEach(() => {
  auth.mockReset();
  getParJour.mockReset().mockResolvedValue(5);
  getCostsStats.mockReset().mockResolvedValue({
    totalMonthUsd: 62,
    providers: [
      { provider: "anthropic", monthlyCapUsd: 100, currentMonthSpentUsd: 62, enabled: true },
    ],
  });
  getEcran.mockReset().mockResolvedValue(ECRAN);
  getVue.mockReset().mockResolvedValue({ bloques: [BLOQUE] });
  changer.mockReset().mockResolvedValue({ ok: true, message: "Enregistré." });
  remettre.mockReset().mockRejectedValue(new Error("REDIRECT:ok"));
  rafraichirCompteurs.mockReset();
});
afterEach(cleanup);

describe("réglages › rythme", () => {
  it("super administrateur : trois champs, valeurs d'origine, budget et sujet bloqué", async () => {
    const { container } = await rendre("super_admin");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(container.querySelectorAll('input[type="number"]')).toHaveLength(3);
    for (const n of ["origineParJour", "origineGeneration", "origineBudgetUsd"]) {
      expect(container.querySelector(`input[name="${n}"]`)).toBeTruthy();
    }
    expect(screen.getByText(/62 %/)).toBeTruthy();
    expect(screen.getByText(/limité par : Publication par jour\)/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Remettre en jeu/ })).toBeTruthy();
    expect(container.textContent).not.toMatch(/Article test|Suspendre|Allumer/);
  });

  it("éditeur : ni argent ni formulaire de limites, mais la remise en jeu", async () => {
    const { container } = await rendre("editor");
    expect(getCostsStats).not.toHaveBeenCalled();
    expect(screen.queryByText("Budget du mois")).toBeNull();
    expect(container.querySelector('input[type="number"]')).toBeNull();
    expect(container.textContent).not.toMatch(/\$/);
    expect(screen.getByRole("button", { name: /Remettre en jeu/ })).toBeTruthy();
  });

  it("administrateur : voit l'argent, pas le formulaire", async () => {
    const { container } = await rendre("admin");
    expect(screen.getByText("Budget du mois")).toBeTruthy();
    expect(container.querySelector('input[type="number"]')).toBeNull();
  });

  it("panne : « indisponible », jamais 0", async () => {
    for (const f of [getParJour, getCostsStats, getEcran, getVue]) {
      f.mockRejectedValue(new Error("base"));
    }
    await rendre("super_admin");
    expect(screen.getAllByText("indisponible")).toHaveLength(4);
    expect(screen.queryByText("0")).toBeNull();
  });

  it("aucun sujet bloqué : carte vide ; abandon de la chaîne : pas de bouton", async () => {
    getVue.mockResolvedValue({ bloques: [] });
    await rendre("super_admin");
    expect(screen.getByText("Aucun sujet bloqué.")).toBeTruthy();
    cleanup();
    getVue.mockResolvedValue({ bloques: [{ ...BLOQUE, categorie: "abandon_chaine" }] });
    await rendre("super_admin");
    expect(screen.queryByRole("button", { name: /Remettre en jeu/ })).toBeNull();
  });

  it("sujets périmés, reportés et en reprise : affichés, remise en jeu confirmée (type périmé)", async () => {
    getVue.mockResolvedValue({
      bloques: [],
      perimes: [
        { id: "B7", n: 7, jourCible: "2027-01-02", question: "Titre daté ?", joursDeRetard: 3 },
      ],
      reportes: [{ id: "B8" }, { id: "B9" }],
      reportesVoieApi: [{ id: "B10" }],
      enReprise: [{ id: "B11" }],
    });
    const { container } = await rendre("editor");
    expect(screen.getByText("Titre daté ?")).toBeTruthy();
    expect(container.textContent).toContain("3 sujets reportés");
    expect(container.textContent).toContain("1 sujet en reprise");
    expect(screen.queryByText("Aucun sujet bloqué.")).toBeNull();
    const bouton = screen.getByRole("button", { name: /Remettre en jeu : Titre daté/ });
    const confirmer = vi.spyOn(window, "confirm").mockReturnValue(false);
    bouton.click();
    expect(confirmer).toHaveBeenCalledWith(CONFIRMATION_REMISE);
    confirmer.mockRestore();
    const champs = bouton.closest("form")!;
    expect(champs.querySelector<HTMLInputElement>('input[name="type"]')!.value).toBe("perime");
    expect(champs.querySelector<HTMLInputElement>('input[name="id"]')!.value).toBe("B7");

    const f = new FormData();
    f.set("type", "perime");
    f.set("id", "B7");
    await expect(remettreEnJeu(f)).rejects.toThrow("REDIRECT:ok");
    expect((remettre.mock.calls[0]![0] as FormData).get("type")).toBe("perime");
  });

  it("seuls des reportés : le compte, pas « Aucun sujet bloqué »", async () => {
    getVue.mockResolvedValue({ bloques: [], reportes: [{ id: "B8" }] });
    await rendre("admin");
    expect(screen.getByText(/1 sujet reporté/)).toBeTruthy();
    expect(screen.queryByText("Aucun sujet bloqué.")).toBeNull();
  });

  it("le refus reçu est affiché en alerte", async () => {
    await rendre("admin", { erreur: "Le job a changé entre-temps" });
    expect(screen.getByRole("alert").textContent).toBe("Le job a changé entre-temps");
  });

  it("remise en jeu : confirmée, retour fixé côté serveur, compteurs rafraîchis", async () => {
    const confirmer = vi.spyOn(window, "confirm").mockReturnValue(false);
    await rendre("super_admin");
    screen.getByRole("button", { name: /Remettre en jeu/ }).click();
    expect(confirmer).toHaveBeenCalledWith(CONFIRMATION_REMISE);
    expect(remettre).not.toHaveBeenCalled();
    confirmer.mockRestore();

    auth.mockResolvedValue({ user: { role: "editor" } });
    const f = new FormData();
    f.set("id", "j1");
    f.set("retour", "/ailleurs");
    await expect(remettreEnJeu(f)).rejects.toThrow("REDIRECT:ok");
    const envoi = remettre.mock.calls[0]?.[0] as FormData;
    expect(envoi.get("type")).toBe("job");
    expect(envoi.get("retour")).toBe(`/fr/${P}/contenus/reglages/rythme`);
    expect(rafraichirCompteurs).toHaveBeenCalledTimes(1);
  });

  it("limites : refusées à un administrateur, transmises pour le super administrateur", async () => {
    auth.mockResolvedValue({ user: { role: "admin" } });
    expect((await enregistrerLimites(null, new FormData())).ok).toBe(false);
    expect(changer).not.toHaveBeenCalled();
    auth.mockResolvedValue({ user: { role: "super_admin" } });
    expect((await enregistrerLimites(null, new FormData())).ok).toBe(true);
    expect(rafraichirCompteurs).toHaveBeenCalledTimes(1);
  });
});
