/** Fiche I2-2 — aperçu de l'envoi groupé : candidat au choix et nombre de destinataires. */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, cleanup, fireEvent, screen, act } from "@testing-library/react";

const apercu = vi.fn();
const repondre = vi.fn();
vi.mock("@/features/admin-job-applications/actions-reponse-en-masse", () => ({
  apercuReponseEnMasseAction: (...a: unknown[]) => apercu(...a),
  repondreEnMasseAction: (...a: unknown[]) => repondre(...a),
}));

import { ComposeurEnMasse } from "../ComposeurEnMasse";

beforeEach(() => {
  vi.useFakeTimers();
  repondre.mockReset();
  apercu.mockReset().mockImplementation(async (s: { voir?: string; bodyMarkdown: string }) => ({
    ok: true,
    nombre: 2,
    choix: [
      { id: "a", libelle: "Amina" },
      { id: "b", libelle: "Bruno" },
    ],
    apercu: {
      id: s.voir ?? "a",
      objet: "Objet",
      destinataire: `${s.voir ?? "a"}@exemple.test`,
      html: `<p>${s.voir ?? "a"} : ${s.bodyMarkdown}</p>`,
    },
    ecartes: [],
  }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const attendre = async (): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(700);
  });
};
const srcdoc = (): string => document.querySelector("iframe")?.getAttribute("srcdoc") ?? "";

async function preparer(): Promise<void> {
  render(
    <form>
      <input type="checkbox" name="ids" value="a" aria-label="ligne a" />
      <input type="checkbox" name="ids" value="b" aria-label="ligne b" />
      <ComposeurEnMasse modeles={[]} plafond={50} />
    </form>,
  );
  const bloc = document.querySelector("details")!;
  await act(async () => {
    bloc.open = true;
    fireEvent(bloc, new Event("toggle"));
  });
  fireEvent.click(screen.getByLabelText("ligne a"));
  fireEvent.click(screen.getByLabelText("ligne b"));
  fireEvent.change(screen.getByLabelText("Objet"), { target: { value: "Objet" } });
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Bonjour" } });
  await attendre();
}

describe("ComposeurEnMasse — aperçu", () => {
  it("🔴 (3) dit combien recevront et montre le candidat choisi, sans script", async () => {
    await preparer();
    expect(screen.getByText("2 personnes").closest("p")?.textContent).toBe(
      "2 personnes recevront cet e-mail.",
    );
    expect(apercu.mock.lastCall?.[0]).toMatchObject({ ids: ["a", "b"] });
    expect(srcdoc()).toContain("a : Bonjour");
    fireEvent.change(screen.getByLabelText("Voir l’e-mail de"), { target: { value: "b" } });
    await attendre();
    expect(srcdoc()).toContain("b : Bonjour");
    const cadre = document.querySelector("iframe");
    expect(cadre?.getAttribute("sandbox")).not.toContain("allow-scripts");
    // Le choix du candidat ne part pas avec le formulaire.
    expect(screen.getByLabelText("Voir l’e-mail de").getAttribute("name")).toBeNull();
  });

  it("🔴 affiche les écartés, et ne compte que ceux qui recevront", async () => {
    apercu.mockResolvedValue({
      ok: true,
      nombre: 1,
      choix: [{ id: "a", libelle: "Amina" }],
      apercu: { id: "a", destinataire: "a@exemple.test", objet: "Objet", html: "<p>a</p>" },
      ecartes: [{ id: "bbbbbbbb-1234", motif: "variable_non_resolue", variables: ["prenom"] }],
    });
    await preparer();
    const texte = document.body.textContent;
    expect(texte).toContain("2 sélectionnés : 1 va recevoir ce message, 1 écarté");
    expect(screen.getByText("bbbbbbbb").closest("li")?.textContent).toBe(
      "bbbbbbbb — dossier incomplet — à écrire à la main (prenom)",
    );
    expect(screen.getByLabelText(/Je confirme/).closest("label")?.textContent).toContain(
      "à ce destinataire.",
    );
  });

  it("🔴 personne ne recevrait : le motif s'affiche et l'envoi reste fermé", async () => {
    apercu.mockResolvedValue({
      ok: true,
      nombre: 0,
      choix: [],
      apercu: null,
      ecartes: [{ id: "aaaaaaaa-1", motif: "destinataire_injoignable", variables: [] }],
    });
    await preparer();
    expect(screen.getByText("aaaaaaaa").closest("li")?.textContent).toContain(
      "adresse absente ou illisible",
    );
    expect(screen.getByLabelText(/Je confirme/)).toBeDisabled();
    expect(screen.getByRole("button", { name: "Envoyer à la sélection" })).toBeDisabled();
  });

  it("🔴 aperçu non rendu : les écartés s'affichent et le compte reste juste", async () => {
    apercu.mockResolvedValue({
      ok: false,
      error: "L’aperçu n’a pas pu être rendu.",
      nombre: 1,
      ecartes: [{ id: "bbbbbbbb-1234", motif: "destinataire_injoignable", variables: [] }],
    });
    await preparer();
    expect(document.body.textContent).toContain("L’aperçu n’a pas pu être rendu.");
    expect(document.body.textContent).toContain("2 sélectionnés : 1 va recevoir ce message");
    expect(screen.getByText("bbbbbbbb").closest("li")?.textContent).toContain(
      "adresse absente ou illisible",
    );
  });

  it("🔴 montre l'adresse du destinataire regardé", async () => {
    await preparer();
    expect(screen.getByText("À").nextElementSibling?.textContent).toBe("a@exemple.test");
    fireEvent.change(screen.getByLabelText("Voir l’e-mail de"), { target: { value: "b" } });
    await attendre();
    expect(screen.getByText("À").nextElementSibling?.textContent).toBe("b@exemple.test");
  });

  it("🔴 dit ce qui n'est pas renvoyé parce que déjà parti", async () => {
    repondre.mockResolvedValue({
      ok: true,
      envoyees: 0,
      ecartees: 0,
      echouees: 0,
      details: [],
      dejaEnFile: 2,
    });
    await preparer();
    fireEvent.click(screen.getByLabelText(/Je confirme/));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Envoyer à la sélection" }));
    });
    expect(document.body.textContent).toContain("2 non renvoyés : le même message");
  });

  it("🔴 (5) texte modifié : plus d'ancien aperçu, la confirmation retombe", async () => {
    await preparer();
    const confirmer = screen.getByLabelText(/Je confirme/) as HTMLInputElement;
    fireEvent.click(confirmer);
    expect(confirmer.checked).toBe(true);
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Autre" } });
    expect(document.querySelector("iframe")).toBeNull();
    expect(confirmer.checked).toBe(false);
    expect(repondre).not.toHaveBeenCalled();
  });
});
