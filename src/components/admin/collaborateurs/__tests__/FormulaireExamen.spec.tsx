/**
 * @vitest-environment jsdom
 * Formulaire d'examen d'un appel : textes, un seul bouton plein par état, clavier, erreur reliée au champ,
 * saisie gardée après un refus, vidée après un succès, date dépassée.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FormulaireExamen } from "../FormulaireExamen";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const D = "11111111-1111-4111-8111-111111111111";
const L = "33333333-3333-4333-8333-333333333333";
type Fn = (etat: unknown, fd: FormData) => Promise<unknown>;
const monter = (
  ouvertAt: string | null,
  ouvrir: Fn = async () => null,
  clore: Fn = async () => null,
) =>
  render(
    <FormulaireExamen
      demandeId={D}
      ligneId={L}
      derniereLigneId={L}
      ouvertAt={ouvertAt}
      ouvrir={ouvrir as never}
      clore={clore as never}
    />,
  );

describe("FormulaireExamen", () => {
  it("ouvert : une phrase dit, avant l'envoi, ce que « Ne pas retenir » arrête ; absente avant l'ouverture", () => {
    monter("2027-01-05T09:00:00Z");
    const phrase = screen.getByText(/met fin à la présentation liée à cet appel/);
    expect(phrase.textContent).toContain("à sa commission si elle n'est pas encore versée");
    expect(phrase.textContent).toContain("Une commission déjà versée n'est pas modifiée");
    expect(document.querySelectorAll("#examen-effet-non-retenu")).toHaveLength(1);
    const bouton = screen.getByRole("button", { name: "Ne pas retenir" });
    expect(bouton.getAttribute("aria-describedby")).toBe(phrase.id);
    cleanup();
    monter(null);
    expect(screen.queryByText(/met fin à la présentation/)).toBeNull();
  });

  it("à ouvrir : rappel, un seul bouton plein « Ouvrir un examen », motif obligatoire, champs de 44 px", () => {
    const { container } = monter(null);
    expect(screen.getByText("Ne demandez jamais au client de confirmer l'appel.")).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Ouvrir un examen" })).toBeTruthy();
    const motif = screen.getByLabelText(/Motif/) as HTMLTextAreaElement;
    expect(motif.required).toBe(true);
    expect(motif.className).toContain("min-h-11");
    expect(container.querySelectorAll("button.bg-\\[var\\(--color-terracotta\\)\\]")).toHaveLength(
      1,
    );
    expect(container.querySelector("main")).toBeNull();
  });

  it("ouvert : le délai, « Maintenir » plein, « Ne pas retenir » bordé, tous deux des boutons de formulaire", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-10T09:00:00Z"));
    const { container } = monter("2027-01-05T09:00:00Z");
    expect(
      screen.getByText("Examen ouvert le 5 janvier, décision avant le 20 janvier."),
    ).toBeTruthy();
    expect(screen.queryByText("Date dépassée : décidez maintenant.")).toBeNull();
    const m = screen.getByRole("button", { name: "Maintenir" }) as HTMLButtonElement;
    const n = screen.getByRole("button", { name: "Ne pas retenir" }) as HTMLButtonElement;
    expect([m.type, n.type]).toEqual(["submit", "submit"]);
    expect([m.value, n.value]).toEqual(["maintenir", "ne_pas_retenir"]);
    expect(m.className).toContain("bg-[var(--color-terracotta)]");
    expect(n.className).not.toContain("bg-[var(--color-terracotta)]");
    expect(container.querySelectorAll("button.bg-\\[var\\(--color-terracotta\\)\\]")).toHaveLength(
      1,
    );
  });

  it("date dépassée : le message le dit", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-21T09:00:00Z"));
    monter("2027-01-05T09:00:00Z");
    expect(screen.getByText("Date dépassée : décidez maintenant.")).toBeTruthy();
  });

  it("motif trop court : message relié au champ (aria-invalid, describedby), focus, saisie gardée", async () => {
    const ouvrir = vi.fn(async () => ({
      ok: false,
      code: "motif_court",
      message: "Le motif doit faire au moins 15 caractères.",
    }));
    monter(null, ouvrir);
    const motif = screen.getByLabelText(/Motif/) as HTMLTextAreaElement;
    fireEvent.change(motif, { target: { value: "trop court" } });
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir un examen" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("au moins 15"));
    expect(motif.getAttribute("aria-invalid")).toBe("true");
    expect(motif.getAttribute("aria-describedby")).toBe("examen-erreur");
    expect(document.getElementById("examen-erreur")).toBeTruthy();
    // Le focus est posé dans un effet, qui peut passer juste après l'affichage du message.
    await waitFor(() => expect(document.activeElement).toBe(motif));
    expect(motif.value).toBe("trop court");
  });

  it("autre refus : le message prend le focus, la saisie reste, et un conflit remplace la dernière ligne vue", async () => {
    const vues: string[] = [];
    const ouvrir = vi.fn(async (_e: unknown, fd: FormData) => {
      vues.push(String(fd.get("derniereLigneId")));
      return {
        ok: false,
        code: "conflit",
        message: "Le journal a changé.",
        derniereLigneId: "55555555-5555-4555-8555-555555555555",
      };
    });
    monter(null, ouvrir);
    const motif = screen.getByLabelText(/Motif/) as HTMLTextAreaElement;
    fireEvent.change(motif, { target: { value: "Un motif assez long pour passer" } });
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir un examen" }));
    await waitFor(() => expect(document.activeElement?.id).toBe("examen-erreur"));
    expect(motif.value).toBe("Un motif assez long pour passer");
    expect(vues).toEqual([L]);
    expect((document.querySelector("input[name=derniereLigneId]") as HTMLInputElement).value).toBe(
      "55555555-5555-4555-8555-555555555555",
    );
  });

  it("clôture : la décision part avec le bouton cliqué ; succès : message et saisie vidée", async () => {
    const clore = vi.fn(async (_e: unknown, fd: FormData) => ({
      ok: true,
      message: fd.get("decision") === "maintenir" ? "Appel maintenu." : "Appel non retenu.",
      ligneId: L,
    }));
    monter("2027-01-05T09:00:00Z", undefined, clore);
    const motif = screen.getByLabelText(/Motif/) as HTMLTextAreaElement;
    fireEvent.change(motif, { target: { value: "Vérifié, l'appel a bien eu lieu" } });
    fireEvent.click(screen.getByRole("button", { name: "Ne pas retenir" }));
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toContain("Appel non retenu."),
    );
    expect(clore).toHaveBeenCalledTimes(1);
    expect(motif.value).toBe("");
  });

  it("n'écrit aucune balise main et ne demande jamais au client de confirmer", () => {
    const src = readFileSync(
      join(process.cwd(), "src/components/admin/collaborateurs/FormulaireExamen.tsx"),
      "utf8",
    );
    expect(src).not.toMatch(/<main[\s>]/);
    expect(src).toContain("Ne demandez jamais au client de confirmer l&apos;appel.");
  });
});
