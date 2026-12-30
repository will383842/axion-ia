/**
 * Retrait des réponses par code : la vérification anti-spam bloquée n'empêche jamais la demande.
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const score = vi.fn();
const barometre = vi.fn();
vi.mock("@/server/actions/score-ia-pme/retirer", () => ({
  retirerReponsesScore: (...a: unknown[]) => score(...a),
}));
vi.mock("@/server/actions/barometre-questionnaire/retirer", () => ({
  retirerReponsesQuestionnaire: (...a: unknown[]) => barometre(...a),
}));

import { RetraitQuestionnaire } from "@/components/barometre-questionnaire/RetraitQuestionnaire";
import { RetraitReponses } from "@/components/score-ia-pme/RetraitReponses";
import { RETRAIT as TEXTES_BAROMETRE } from "@/content/barometre-questionnaire/textes";

const avancer = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "cle-de-site");
  score.mockReset().mockResolvedValue({ ok: true, message: "fait" });
  barometre.mockReset().mockResolvedValue({ ok: true, message: "fait" });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  document.getElementById("axion-turnstile-script")?.remove();
  delete window.__axionTurnstileReadyQueue;
});

describe.each([
  ["score", () => <RetraitReponses />, score],
  ["baromètre", () => <RetraitQuestionnaire t={TEXTES_BAROMETRE} />, barometre],
] as const)("%s", (_nom, monter, action) => {
  it("🔴 script bloqué : la demande part, une seule fois, et la réponse s'affiche", async () => {
    render(monter());
    const ouvrir = screen.queryByRole("button", { name: TEXTES_BAROMETRE.ouvrir });
    if (ouvrir) fireEvent.click(ouvrir);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "ABCD EFGH JKMN PQRS" } });
    const form = screen.getByRole("textbox").closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await avancer(1000);
    expect(screen.getByRole("status").textContent).toMatch(/en cours/);
    await avancer(20_000);
    vi.useRealTimers();
    await vi.waitFor(() => expect(screen.getByRole("status").textContent).toBe("fait"));
    expect(action).toHaveBeenCalledTimes(1);
    expect(action.mock.calls[0]![0]).toMatchObject({ turnstileToken: "" });
  });
});
