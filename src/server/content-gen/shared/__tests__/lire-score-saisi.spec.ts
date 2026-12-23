import { describe, expect, it, vi } from "vitest";
import {
  MESSAGE_SCORE_INVALIDE,
  approuverEnMasseDepuisSaisie,
  lireScoreSaisi,
  rejeterEnMasseDepuisSaisie,
} from "../lire-score-saisi";

const INVALIDES: unknown[] = [
  "",
  " ",
  "   ",
  "abc",
  "-1",
  "101",
  "75.5",
  "7,5",
  "1e1",
  null,
  undefined,
];

describe("lireScoreSaisi", () => {
  it.each(INVALIDES)("refuse %j avec la phrase simple", (v) => {
    expect(lireScoreSaisi(v)).toEqual({ ok: false, message: MESSAGE_SCORE_INVALIDE });
  });
  it("la phrase est celle de la fiche", () => {
    expect(MESSAGE_SCORE_INVALIDE).toBe("Indiquez un score entre 0 et 100. Rien n'a été modifié.");
  });
  it("accepte 0 saisi volontairement, 75 et 100", () => {
    expect(lireScoreSaisi("0")).toEqual({ ok: true, score: 0 });
    expect(lireScoreSaisi("75")).toEqual({ ok: true, score: 75 });
    expect(lireScoreSaisi("100")).toEqual({ ok: true, score: 100 });
  });
});

describe("actions groupées : le serveur revérifie le score", () => {
  it.each(INVALIDES)("approbation : %j ne lance rien", async (v) => {
    const approuver = vi.fn();
    const r = await approuverEnMasseDepuisSaisie(v, approuver);
    expect(r).toEqual({ ok: false, message: MESSAGE_SCORE_INVALIDE });
    expect(approuver).not.toHaveBeenCalled();
  });
  it.each(INVALIDES)("rejet : %j ne lance rien", async (v) => {
    const rejeter = vi.fn();
    const r = await rejeterEnMasseDepuisSaisie(v, rejeter);
    expect(r).toEqual({ ok: false, message: MESSAGE_SCORE_INVALIDE });
    expect(rejeter).not.toHaveBeenCalled();
  });
  it("0 saisi volontairement est transmis", async () => {
    const approuver = vi.fn().mockResolvedValue({ approved: 0 });
    await approuverEnMasseDepuisSaisie("0", approuver);
    expect(approuver).toHaveBeenCalledWith(0);
  });
  it("dit combien d'articles sont écartés pour un fait démenti", async () => {
    const r = await approuverEnMasseDepuisSaisie("75", async () => ({
      approved: 1,
      ecartesFaitDementi: 2,
    }));
    expect(r.message).toContain("dément un fait : 2.");
  });
  it("phrases de résultat", async () => {
    const ok = await approuverEnMasseDepuisSaisie("75", async () => ({ approved: 12 }));
    expect(ok).toEqual({
      ok: true,
      message: "12 articles approuvés. Ils partiront en publication selon les contrôles habituels.",
    });
    const rej = await rejeterEnMasseDepuisSaisie("50", async () => ({ rejected: 8 }));
    expect(rej).toEqual({ ok: true, message: "8 articles rejetés." });
    const aucun = await approuverEnMasseDepuisSaisie("99", async () => ({ approved: 0 }));
    expect(aucun).toEqual({
      ok: true,
      message:
        "Aucun article approuvé : soit aucun n'atteint ce score, soit ils demandent une relecture individuelle ou n'ont pas pu partir en publication.",
    });
    const aucunR = await rejeterEnMasseDepuisSaisie("1", async () => ({ rejected: 0 }));
    expect(aucunR).toEqual({ ok: true, message: "Aucun article ne correspond à ce score." });
  });
  it("une erreur technique reste levée", async () => {
    await expect(
      approuverEnMasseDepuisSaisie("75", async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
  });
});
