// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../lancer-actions", () => ({ confirmerLancement: vi.fn() }));

import { Lancer } from "../Lancer";
import type { PlanLancement, RecapLancement } from "../lancer-pure";

afterEach(cleanup);

const RECAP: RecapLancement = {
  id: "cabc0000000000000000000001",
  nom: "Comptabilité",
  statut: "draft",
  restant: 6,
  coutEstimeUsd: 9,
  coutMaxUsd: 18,
  coutMaxParContenuUsd: 3,
  rythmeDemande: 10,
  rythmeReel: 5,
  plafond: 20,
  autres: 1,
  departImmediat: true,
  debutJour: "2026-12-20",
  finEstimeeJour: "2026-12-21",
  relectureObligatoire: true,
  pauseDepuis: "",
  avertissement: null,
};

function rendre(plan: PlanLancement, peutLancer = true, erreur?: string) {
  return render(
    <Lancer adminPrefix="pfx-essai" plan={plan} peutLancer={peutLancer} erreur={erreur} />,
  );
}
const ok = (extra: Partial<RecapLancement> = {}): PlanLancement => ({
  ok: true,
  recap: { ...RECAP, ...extra },
});

describe("bloc « Lancer »", () => {
  it("titre, chiffres, rythme réduit, champs cachés et bouton", () => {
    const { container } = rendre(ok());
    const titre = screen.getByRole("heading", { name: "Lancer « Comptabilité »" });
    expect(titre.getAttribute("tabindex")).toBe("-1");
    const texte = container.textContent ?? "";
    expect(texte).toContain("6 articles à écrire.");
    expect(texte).toContain("9 $");
    expect(texte).toContain("18 $ (6 × 3 $)");
    expect(texte).toContain("Le coût d'écriture est payé même si vous refusez l'article ensuite.");
    expect(texte).toContain(
      "Rythme réel : 5 par jour (plafond commun 20 par jour, déjà 1 utilisé par les autres campagnes).",
    );
    expect(texte).toContain("Rythme demandé : 10 par jour. Il sera réduit à 5 par jour.");
    expect(texte).toContain("Début : tout de suite.");
    expect(texte).toContain("Rien n'est publié sans votre approbation.");
    const champs = new FormData(container.querySelector("form")!);
    expect(champs.get("id")).toBe(RECAP.id);
    expect(champs.get("statut")).toBe("draft");
    expect(champs.get("rythmeAffiche")).toBe("5");
    expect(champs.get("restantAffiche")).toBe("6");
    expect(champs.get("maxAffiche")).toBe("18");
    expect(
      ["coutAffiche", "relectureAffiche", "departAffiche", "debutAffiche", "pauseAffiche"].map(
        (c) => champs.get(c),
      ),
    ).toEqual(["3", "1", "1", "2026-12-20", ""]);
    expect(texte).toContain("Maximum possible, hors reprises d'articles en échec");
    expect(String(champs.get("jeton"))).toMatch(/^[0-9a-f-]{36}$/);
    expect(screen.getByRole("button", { name: "Confirmer et lancer" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Annuler" })).toBeTruthy();
  });

  it("reprise et campagne sans limite", () => {
    const { container } = rendre(
      ok({ statut: "paused", restant: null, coutEstimeUsd: null, coutMaxUsd: null }),
    );
    expect(screen.getByRole("heading", { name: "Reprendre « Comptabilité »" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Confirmer et reprendre" })).toBeTruthy();
    expect(container.textContent).toContain("Dépense au plus 15 $ par jour.");
    const champs = new FormData(container.querySelector("form")!);
    expect([champs.get("restantAffiche"), champs.get("maxAffiche")]).toEqual(["", ""]);
  });

  it("refus : alerte, aucun bouton de confirmation", () => {
    const { container } = rendre({ ok: false, message: "Budget du jour trop petit." });
    expect(screen.getByRole("alert").textContent).toContain(
      "Lancement impossible. Budget du jour trop petit.",
    );
    expect(container.querySelector("form")).toBeNull();
  });

  it("refus d'une reprise : textes de reprise", () => {
    const { container } = rendre({ ok: false, reprise: true, message: "Budget trop petit." });
    expect(screen.getByRole("heading", { name: "Reprendre la campagne" })).toBeTruthy();
    expect(container.textContent).toContain(
      "Reprise impossible. Budget trop petit. Elle reste en pause.",
    );
  });

  it("confirmation refusée et lancement impossible : un seul message", () => {
    rendre({ ok: false, message: "Budget trop petit." }, true, "Budget trop petit.");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("M8 : plan non lançable et erreur différente du motif : les deux sont dits", () => {
    const { container } = rendre(
      { ok: false, message: "Budget trop petit." },
      true,
      "Les chiffres ont changé.",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(container.textContent).toContain("Action non faite. Les chiffres ont changé.");
  });

  it("rôle qui ne lance pas : aucun formulaire ; erreur d'action annoncée", () => {
    const { container } = rendre(ok(), false, "Les chiffres ont changé.");
    expect(container.querySelector("form")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Les chiffres ont changé.");
  });
});

describe("bloc « Lancer » : dépense au-dessus du budget", () => {
  const avertissement = {
    estimeUsd: 9,
    maxUsd: 18,
    resteJourUsd: 5,
    resteMoisUsd: 100,
    montants: "9.00|18.00|5.00|100.00",
    phrases: ["Montant estimé : 9 $.", "Budget restant aujourd'hui : 5 $."],
  };

  it("montants, case obligatoire non cochée et montants montrés dans le formulaire", () => {
    const { container } = rendre(ok({ avertissement }));
    expect(container.textContent).toContain("Budget restant aujourd'hui : 5 $.");
    const boite = screen.getByRole("checkbox", { name: "Je confirme cette dépense" });
    expect((boite as HTMLInputElement).required).toBe(true);
    expect((boite as HTMLInputElement).checked).toBe(false);
    const champs = new FormData(container.querySelector("form")!);
    expect(champs.get("montantsAffiches")).toBe(avertissement.montants);
    expect(champs.get("confirmeDepense")).toBeNull();
  });

  it("dans le budget : aucune case", () => {
    rendre(ok());
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
