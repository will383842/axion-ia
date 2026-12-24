/** Fiche I2-2 — l'aperçu suit la saisie, et l'envoi part avec le texte affiché. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, cleanup, fireEvent, screen, act } from "@testing-library/react";

const repondre = vi.fn();
const apercu = vi.fn();
vi.mock("@/features/admin-job-applications/reply-actions", () => ({
  repondreAuCandidatAction: (...a: unknown[]) => repondre(...a),
  apercuReponseCandidatAction: (...a: unknown[]) => apercu(...a),
  rejouerReponseEchoueeAction: vi.fn(),
  etatLivraisonReponseAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { ComposerReponse } from "../ComposerReponse";

beforeEach(() => {
  vi.useFakeTimers();
  repondre.mockReset().mockResolvedValue({ ok: true, replyId: "r1" });
  apercu.mockReset().mockImplementation(async (s: { bodyMarkdown: string }) => ({
    ok: true,
    objet: "Votre candidature",
    html: `<p>Rendu : ${s.bodyMarkdown}</p>`,
  }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const saisir = (libelle: string, value: string): void => {
  fireEvent.change(screen.getByLabelText(libelle), { target: { value } });
};
const attendre = async (): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(700);
  });
};
const cadre = (): HTMLIFrameElement | null => document.querySelector("iframe");

function ouvrir(): void {
  render(
    <ComposerReponse
      applicationId="11111111-1111-1111-1111-111111111111"
      prenom="Amina"
      poste="Monteur"
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Répondre au candidat" }));
  saisir("Objet", "Votre candidature");
  saisir("Message", "Bonjour");
}

describe("ComposerReponse — aperçu exact", () => {
  it("🔴 (6) montre le HTML du serveur dans une iframe sans script", async () => {
    ouvrir();
    await attendre();
    expect(cadre()?.getAttribute("srcdoc")).toContain("Rendu : Bonjour");
    expect(cadre()?.hasAttribute("sandbox")).toBe(true);
    expect(cadre()?.getAttribute("sandbox")).not.toContain("allow-scripts");
    const source = readFileSync(join(__dirname, "..", "ComposerReponse.tsx"), "utf8");
    expect(source).not.toMatch(/markdown-leger"|dangerouslySetInnerHTML/);
  });

  it("🔴 (5) texte modifié : l'ancien aperçu disparaît et l'envoi part avec le texte affiché", async () => {
    ouvrir();
    await attendre();
    saisir("Message", "Nouveau texte");
    expect(cadre()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    await act(async () => {});
    expect(repondre).toHaveBeenCalledTimes(1);
    expect(repondre.mock.calls[0]?.[0]).toMatchObject({ bodyMarkdown: "Nouveau texte" });
  });

  it("une réponse d'aperçu arrivée en retard n'est jamais affichée", async () => {
    let finir: (v: unknown) => void = () => {};
    apercu.mockImplementationOnce(() => new Promise((ok) => (finir = ok)));
    ouvrir();
    await attendre();
    saisir("Message", "Plus récent");
    await act(async () => finir({ ok: true, objet: "x", html: "<p>Périmé</p>" }));
    expect(cadre()).toBeNull();
    await attendre();
    expect(cadre()?.getAttribute("srcdoc")).toContain("Plus récent");
  });
});
