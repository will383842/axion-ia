/** Sous-pages : lien expiré → l'accueil (écran « lien expiré ») ; faux → null (404 neutre de la page). */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ etat: vi.fn(), lire: vi.fn(), redirect: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: (...a: unknown[]) => h.etat(...a),
  lireDossierParLien: (...a: unknown[]) => h.lire(...a),
}));
vi.mock("next/navigation", () => ({
  redirect: (...a: unknown[]) => {
    h.redirect(...a);
    throw new Error("NEXT_REDIRECT");
  },
}));

import { lireDossierOuAccueil } from "./lire-dossier-ou-accueil";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const J = "j".repeat(43);

beforeEach(() => {
  vi.clearAllMocks();
  h.etat.mockResolvedValue({ ok: true, statut: "signe", versionLien: 1 });
  h.lire.mockResolvedValue({ id: ID });
});

describe("lireDossierOuAccueil", () => {
  it("expiré : redirige vers l'accueil du dossier, jamais de dossier servi", async () => {
    h.etat.mockResolvedValue({ expire: true, versionLien: 1 });
    h.lire.mockResolvedValue(null); // la lecture par lien refuse elle-même un lien expiré
    await expect(lireDossierOuAccueil(ID, J)).rejects.toThrow("NEXT_REDIRECT");
    expect(h.redirect).toHaveBeenCalledWith(`/apporteur/dossier/${ID}/${J}`);
  });
  it("jeton invalide : null (la page garde son 404 neutre), pas de redirection", async () => {
    h.etat.mockResolvedValue("invalide");
    h.lire.mockResolvedValue(null);
    expect(await lireDossierOuAccueil(ID, J)).toBeNull();
    expect(h.redirect).not.toHaveBeenCalled();
  });
  it("lien ouvert : le dossier", async () => {
    expect(await lireDossierOuAccueil(ID, J)).toEqual({ id: ID });
    expect(h.redirect).not.toHaveBeenCalled();
  });
});

describe("toutes les sous-pages passent par l'assistant", () => {
  it("aucune sous-page (page.tsx) ne lit le dossier par lireDossierParLien directement", async () => {
    const { readdirSync, readFileSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const racine = __dirname;
    const pages: string[] = [];
    const parcourir = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) parcourir(p);
        else if (n === "page.tsx" && p !== join(racine, "page.tsx")) pages.push(p);
      }
    };
    parcourir(racine);
    expect(pages.length).toBeGreaterThan(10);
    const fautives = pages.filter((p) => /\blireDossierParLien\(/.test(readFileSync(p, "utf8")));
    expect(fautives).toEqual([]);
  });
});
