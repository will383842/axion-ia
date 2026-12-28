/**
 * @vitest-environment jsdom
 * Bloc « Appel » : corriger une ligne (saisie reprise, confirmation qui reste) et lignes non corrigeables.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const corriger = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/equipe/gestes-equipe", () => ({
  reprendreDemande: vi.fn(),
  ajouterSiret: vi.fn(),
  neplusRelancer: vi.fn(),
}));
vi.mock("@/server/actions/equipe/appel-equipe", () => ({
  corrigerAppel: corriger,
  enregistrerAppelEquipe: vi.fn(),
  reessayerOppositionAppel: vi.fn(),
}));
vi.mock("@/server/actions/equipe/examen-appel", () => ({
  ouvrirExamenAppel: vi.fn(),
  cloreExamenAppel: vi.fn(),
}));
vi.mock("@/server/actions/equipe/question-appel", () => ({ poserQuestionAppel: vi.fn() }));
vi.mock("@/server/equipe/demandes/appel-equipe", () => ({ nouvelleCleEnvoi: () => "cle" }));

import { BlocAppel } from "../BlocAppel";

afterEach(cleanup);
const D = "11111111-1111-4111-8111-111111111111";
const L = "33333333-3333-4333-8333-333333333333";

const ligne = (o: Record<string, unknown> = {}) => ({
  id: L,
  auteur: "societe",
  nature: "essai",
  moyen: "sms",
  suite: null,
  faitAt: new Date("2026-12-21T09:00:00Z"),
  controle: "coherent",
  controleAt: null,
  remplacee: false,
  ...o,
});
const bloc = (o: Record<string, unknown> = {}) => (
  <BlocAppel
    donnees={
      {
        demandeId: D,
        lignes: [ligne(o)],
        derniereLigneId: L,
        peutReprendre: false,
        peutAjouterSiret: false,
        peutExclure: false,
        examenOuvert: null,
      } as never
    }
    role="admin"
  />
);
const correction = (c: HTMLElement) => c.querySelector("li details") as HTMLElement | null;
const champ = (c: HTMLElement, nom: string) =>
  correction(c)!.querySelector(`[name="${nom}"]`) as HTMLSelectElement;

describe("BlocAppel : corriger une ligne", () => {
  it("le formulaire reprend la ligne à corriger", () => {
    const essai = render(bloc());
    expect(champ(essai.container, "resultat").value).toBe("sans_reponse");
    expect(champ(essai.container, "moyen").value).toBe("sms");
    cleanup();
    const contact = render(bloc({ nature: "contact", moyen: "visio", suite: "rappel" }));
    expect(champ(contact.container, "resultat").value).toBe("parle");
    expect(champ(contact.container, "moyen").value).toBe("visio");
    expect(champ(contact.container, "souhait").value).toBe("rappel");
  });

  it("après la correction, la confirmation reste affichée et reçoit le focus", async () => {
    corriger.mockResolvedValue({ ok: true, message: "Correction enregistrée.", ligneId: "n" });
    const r = render(bloc());
    fireEvent.submit(correction(r.container)!.querySelector("form")!);
    await waitFor(() => expect(screen.getByText("Correction enregistrée.")).toBeTruthy());
    // La page se rafraîchit : la ligne devient « remplacée ».
    r.rerender(bloc({ remplacee: true }));
    const message = screen.getByText("Correction enregistrée.");
    expect(correction(r.container)).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(message));
  });

  it("une ligne déjà remplacée à l'ouverture n'offre rien", () => {
    const r = render(bloc({ remplacee: true }));
    expect(correction(r.container)).toBeNull();
    expect(r.container.querySelector("li")!.textContent).toContain("corrigé plus bas");
    expect(r.container.querySelector("li form")).toBeNull();
  });

  it.each(["opposition", "ne_plus_contacter"])(
    "une ligne « ne souhaite plus être contacté » (%s) ne se corrige pas",
    (suite) => {
      const r = render(bloc({ nature: "contact", suite }));
      expect(correction(r.container)).toBeNull();
    },
  );
});
