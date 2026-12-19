/**
 * @vitest-environment jsdom
 * Formulaire « noter un appel » : poids, un seul bouton plein, champs de 44 px, souhait inactif sans réponse,
 * message de succès et d'erreur, « Réessayer » après une opposition non posée.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import ts from "typescript";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FormulaireAppel } from "../FormulaireAppel";

afterEach(cleanup);
const D = "11111111-1111-4111-8111-111111111111";
type Fn = (etat: unknown, fd: FormData) => Promise<unknown>;
const monter = (action: Fn = async () => null, reessayer: Fn = async () => null) =>
  render(
    <FormulaireAppel
      demandeId={D}
      cleEnvoi="c"
      derniereLigneId=""
      action={action as never}
      reessayer={reessayer as never}
    />,
  );

describe("FormulaireAppel", () => {
  it("pèse 3 KB gz au plus (source minifiée)", () => {
    const src = readFileSync(
      join(process.cwd(), "src/components/admin/collaborateurs/FormulaireAppel.tsx"),
      "utf8",
    );
    // Borne haute : TypeScript seul, sans minification (la compilation du site minifie davantage).
    const { outputText: code } = ts.transpileModule(src, {
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        removeComments: true,
      },
    });
    expect(gzipSync(code).length).toBeLessThanOrEqual(3072);
  });

  it("un seul bouton plein « Enregistrer l'appel » ; tout champ fait 44 px (min-h-11)", () => {
    const { container } = monter();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Enregistrer l'appel" })).toBeTruthy();
    const champs = container.querySelectorAll(
      "select, input:not([type=hidden]):not([type=checkbox]), textarea, button",
    );
    expect(champs.length).toBeGreaterThan(4);
    for (const el of Array.from(champs)) expect(el.className).toContain("min-h-11");
  });

  it("sans réponse : moyens de l'essai, « Que souhaite le client ? » visible mais inactif", () => {
    monter();
    fireEvent.change(screen.getByLabelText("Résultat"), { target: { value: "sans_reponse" } });
    const souhait = screen.getByLabelText("Que souhaite le client ?") as HTMLSelectElement;
    expect(souhait.disabled).toBe(true);
    const moyens = Array.from((screen.getByLabelText("Moyen") as HTMLSelectElement).options).map(
      (o) => o.text,
    );
    expect(moyens).toEqual(["Téléphone", "SMS", "E-mail", "Numéro faux"]);
  });

  it("« Rien pour l'instant » demande la raison ; « Ne plus être contacté » demande la case", () => {
    monter();
    const souhait = screen.getByLabelText("Que souhaite le client ?");
    fireEvent.change(souhait, { target: { value: "rien" } });
    expect(screen.getByLabelText("Pourquoi ?")).toBeTruthy();
    fireEvent.change(souhait, { target: { value: "opposition" } });
    expect(screen.getByLabelText(/ne recevra plus nos e-mails commerciaux/)).toBeTruthy();
  });

  it("le résumé est borné à 500 caractères et porte son aide", () => {
    monter();
    const r = screen.getByLabelText(/Résumé/) as HTMLTextAreaElement;
    expect(r.maxLength).toBe(500);
    expect(screen.getByText("Pas d'information de santé ni d'avis personnel")).toBeTruthy();
  });

  it("affiche le message renvoyé, et garde la saisie après un refus", async () => {
    const action = vi.fn(async () => ({
      ok: false,
      code: "erreur",
      message: "L'appel n'a pas été enregistré. Votre texte est gardé : réessayez.",
    }));
    monter(action);
    fireEvent.change(screen.getByLabelText(/Résumé/), { target: { value: "mon texte" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer l'appel" }));
    await waitFor(() => expect(screen.getByText(/Votre texte est gardé/)).toBeTruthy());
    expect((screen.getByLabelText(/Résumé/) as HTMLTextAreaElement).value).toBe("mon texte");
  });

  it("opposition non posée : « Réessayer » apparaît et rappelle l'action dédiée", async () => {
    const action = vi.fn(async () => ({
      ok: true,
      ligneId: "l",
      oppositionEchec: true,
      message: "Appel enregistré, mais l'opposition n'a pas pu être posée.",
    }));
    const reessayer = vi.fn(async () => ({
      ok: true,
      ligneId: "",
      message: "Opposition enregistrée.",
    }));
    monter(action, reessayer);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer l'appel" }));
    fireEvent.click(await screen.findByRole("button", { name: "Réessayer" }));
    await waitFor(() => expect(reessayer).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText("Opposition enregistrée.")).toBeTruthy());
  });
});
