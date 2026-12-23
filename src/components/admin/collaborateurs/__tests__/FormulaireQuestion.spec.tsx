/**
 * @vitest-environment jsdom
 * A10a : le bouton « Envoyer la question » et sa place dans le bloc « Appel » (qui le voit, sur quelles lignes).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/equipe/gestes-equipe", () => ({
  reprendreDemande: vi.fn(),
  ajouterSiret: vi.fn(),
  neplusRelancer: vi.fn(),
}));
vi.mock("@/server/actions/equipe/appel-equipe", () => ({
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
import { FormulaireQuestion } from "../FormulaireQuestion";

afterEach(cleanup);
const D = "11111111-1111-4111-8111-111111111111";
const L = "33333333-3333-4333-8333-333333333333";
const NOM = "Envoyer la question";
const bouton = () => screen.getByRole("button", { name: NOM }) as HTMLButtonElement;
const champ = () => screen.getByLabelText(/Question à l'apporteur/) as HTMLTextAreaElement;

describe("FormulaireQuestion", () => {
  const monter = (action: unknown) =>
    render(
      <FormulaireQuestion demandeId={D} ligneId={L} derniereLigneId={L} action={action as never} />,
    );

  it("bouton bordé de 44 px, champ obligatoire borné, et le texte dit qu'il part tel quel", () => {
    monter(vi.fn());
    expect(bouton().type).toBe("submit");
    expect(bouton().className).toContain("min-h-11");
    expect(bouton().className).toContain("border");
    expect(bouton().className).not.toContain("bg-[var(--color-terracotta)]");
    expect(champ().required).toBe(true);
    expect(champ().maxLength).toBe(500);
    expect(screen.getByText(/part tel quel par e-mail/)).toBeTruthy();
  });

  it("clic : l'action reçoit la ligne et la question ; succès : message, saisie vidée, bouton éteint", async () => {
    const action = vi.fn(async (_e: unknown, _fd: FormData) => ({
      ok: true,
      message: "Question envoyée à l'apporteur.",
    }));
    monter(action);
    fireEvent.change(champ(), { target: { value: "À quelle heure ?" } });
    fireEvent.click(bouton());
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toContain("Question envoyée"),
    );
    expect(action).toHaveBeenCalledTimes(1);
    expect(Object.fromEntries(action.mock.calls[0]![1])).toEqual({
      demandeId: D,
      ligneId: L,
      derniereLigneId: L,
      question: "À quelle heure ?",
    });
    expect(champ().value).toBe("");
    expect(bouton().disabled).toBe(true);
  });

  it("pendant l'envoi : bouton éteint ; refus : message avec le focus, saisie gardée", async () => {
    let finir: (v: unknown) => void = () => undefined;
    monter(() => new Promise((r) => (finir = r)));
    fireEvent.change(champ(), { target: { value: "À quelle heure ?" } });
    fireEvent.click(bouton());
    await waitFor(() =>
      expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true),
    );
    finir({ ok: false, code: "non_partie", message: "La question n'est pas partie." });
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("pas partie"));
    await waitFor(() => expect(document.activeElement?.textContent).toContain("pas partie"));
    expect(champ().value).toBe("À quelle heure ?");
    expect(bouton().disabled).toBe(false);
  });
});

describe("BlocAppel : qui voit le bouton, sur quelles lignes", () => {
  const ligne = (o: Record<string, unknown> = {}) => ({
    id: L,
    auteur: "apporteur",
    nature: "contact",
    moyen: "telephone",
    suite: null,
    faitAt: new Date("2026-12-21T09:00:00Z"),
    controle: "a_controler",
    controleAt: null,
    remplacee: false,
    ...o,
  });
  const rendre = (o: Record<string, unknown>, role = "super_admin", questionOuverte = true) => {
    cleanup();
    render(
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
        role={role}
        questionOuverte={questionOuverte}
      />,
    );
    return screen.queryByRole("button", { name: NOM }) !== null;
  };

  it("super administrateur, e-mails de suivi allumés, appel noté par l'apporteur et pas tranché", () => {
    expect(rendre({})).toBe(true);
    expect(rendre({ controle: "doute", controleAt: new Date() })).toBe(true);
  });

  it("absent sinon", () => {
    expect(rendre({}, "admin")).toBe(false);
    expect(rendre({}, "super_admin", false)).toBe(false);
    expect(rendre({ auteur: "societe" })).toBe(false);
    expect(rendre({ remplacee: true })).toBe(false);
    expect(rendre({ controle: "non_retenue", controleAt: new Date() })).toBe(false);
    expect(rendre({ controle: "coherent", controleAt: new Date() })).toBe(false);
  });
});
