// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => vi.fn());
const phrases = vi.hoisted(() => ({
  listBannedPhrases: vi.fn(),
  createBannedPhrase: vi.fn(),
  toggleBannedPhrase: vi.fn(),
  deleteBannedPhrase: vi.fn(),
}));
const rafraichirCompteurs = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: (...a: unknown[]) => auth(...a) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/actions/content-gen/banned-phrases", () => phrases);
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  rafraichirCompteurs,
}));

import PagePhrases from "../../../../../app/[locale]/(console-contenus)/[adminPrefix]/contenus/reglages/phrases/page";
import { ajouterPhrase, basculerPhrase, supprimerPhrase } from "../actions";

const ACTIVE = {
  id: "p1",
  pattern: "le meilleur",
  reason: null,
  severity: "block",
  isActive: true,
};
const INACTIVE = { id: "p2", pattern: "unique", reason: "vide", severity: "warn", isActive: false };

function formulaire(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}

async function rendre(role: string) {
  auth.mockResolvedValue({ user: { role } });
  return render(await PagePhrases({ params: Promise.resolve({ adminPrefix: "pfx-essai" }) }));
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ user: { role: "admin" } });
  phrases.listBannedPhrases.mockResolvedValue([ACTIVE, INACTIVE]);
  phrases.toggleBannedPhrase.mockResolvedValue({ ok: true });
  phrases.deleteBannedPhrase.mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("page Phrases interdites", () => {
  it("liste les phrases avec leur effet, un seul h1", async () => {
    await rendre("admin");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText("Bloque")).toBeTruthy();
    expect(screen.getByText("Avertit")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Désactiver le meilleur" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Activer unique" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Supprimer unique" })).toBeTruthy();
  });

  it("éditeur : réactive, ne désactive ni ne supprime", async () => {
    await rendre("editor");
    expect(screen.queryByRole("button", { name: /Supprimer|Désactiver/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Activer unique" })).toBeTruthy();
  });

  it("vide et panne sont distincts", async () => {
    phrases.listBannedPhrases.mockResolvedValue([]);
    await rendre("admin");
    expect(screen.getByText(/Aucune phrase/)).toBeTruthy();
    cleanup();
    phrases.listBannedPhrases.mockRejectedValue(new Error("base"));
    await rendre("admin");
    expect(screen.getByText(/indisponible/)).toBeTruthy();
  });

  it("refus levés lisibles : doublon et longueur", async () => {
    phrases.createBannedPhrase.mockRejectedValueOnce(
      Object.assign(new Error("x"), { code: "P2002" }),
    );
    expect(await ajouterPhrase(null, formulaire({ pattern: "abc" }))).toEqual({
      ok: false,
      message: "Cette expression est déjà dans la liste.",
    });
    phrases.createBannedPhrase.mockRejectedValueOnce(new Error("pattern_length_invalid"));
    expect(await ajouterPhrase(null, formulaire({ pattern: " a" }))).toEqual({
      ok: false,
      message: "L'expression doit faire entre 2 et 200 caractères.",
    });
    expect(rafraichirCompteurs).not.toHaveBeenCalled();
  });

  it("« Bloquer » seulement quand il est choisi", async () => {
    await ajouterPhrase(null, formulaire({ pattern: "abc", severity: "n-importe" }));
    await ajouterPhrase(null, formulaire({ pattern: "def", severity: "block" }));
    expect(phrases.createBannedPhrase.mock.calls.map((c) => c[0].severity)).toEqual([
      "warn",
      "block",
    ]);
  });

  it("refus de l'action rendu tel quel ; un lecteur n'appelle rien", async () => {
    phrases.deleteBannedPhrase.mockResolvedValue({ ok: false, message: "Réservé." });
    expect(await supprimerPhrase(null, formulaire({ id: "p1" }))).toEqual({
      ok: false,
      message: "Réservé.",
    });
    expect(rafraichirCompteurs).not.toHaveBeenCalled();
    auth.mockResolvedValue({ user: { role: "reader" } });
    expect((await basculerPhrase(null, formulaire({ id: "p1" })))?.ok).toBe(false);
    expect((await ajouterPhrase(null, formulaire({ pattern: "abc" })))?.ok).toBe(false);
    expect(phrases.toggleBannedPhrase).not.toHaveBeenCalled();
    expect(phrases.createBannedPhrase).not.toHaveBeenCalled();
  });
});
