// Console V10, liste des apporteurs : enregistrer une vue (garde d'accès, onglet, taille du cookie).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin" as string,
  allume: true,
  cookie: undefined as string | undefined,
  ecrits: [] as string[],
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u", role: h.role } }) }));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-console-v10", () => ({
  consoleV10Active: () => h.allume,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (h.cookie === undefined ? undefined : { value: h.cookie }),
    set: (_nom: string, valeur: string) => h.ecrits.push(valeur),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (adresse: string) => {
    throw new Error(`REDIRECTION ${adresse}`);
  },
}));

import { enregistrerVueListe } from "../actions";

const formulaire = () => {
  const fd = new FormData();
  fd.set("adminPrefix", "console");
  fd.set("onglet", "en_cours");
  fd.set("requete", "onglet=en_cours&q=Personne&tri=nom");
  fd.set("nom", "Ma vue");
  return fd;
};

beforeEach(() => {
  h.role = "super_admin";
  h.allume = true;
  h.cookie = undefined;
  h.ecrits = [];
});

describe("enregistrer une vue", () => {
  it("écrit la vue sans la recherche et revient sur le même onglet", async () => {
    await expect(enregistrerVueListe(formulaire())).rejects.toThrow("onglet=en_cours");
    expect(h.ecrits).toEqual([JSON.stringify([{ nom: "Ma vue", requete: "tri=nom" }])]);
  });
  it.each(["reader", "editor"])("%s : rien n'est écrit", async (role) => {
    h.role = role;
    await enregistrerVueListe(formulaire());
    expect(h.ecrits).toEqual([]);
  });
  it("réglage éteint : rien n'est écrit", async () => {
    h.allume = false;
    await enregistrerVueListe(formulaire());
    expect(h.ecrits).toEqual([]);
  });
  it("cookie trop gros : les plus anciennes vues sortent, la nouvelle est gardée", async () => {
    const anciennes = Array.from({ length: 7 }, (_, i) => ({
      nom: `${i}${"é".repeat(39)}`,
      requete: `tri=nom&ville=${"é".repeat(60)}`,
    }));
    h.cookie = JSON.stringify(anciennes);
    await expect(enregistrerVueListe(formulaire())).rejects.toThrow("REDIRECTION");
    const ecrit = h.ecrits[0]!;
    expect(encodeURIComponent(ecrit).length).toBeLessThanOrEqual(3800);
    const noms = (JSON.parse(ecrit) as Array<{ nom: string }>).map((v) => v.nom);
    expect(noms.at(-1)).toBe("Ma vue");
    expect(noms.length).toBeGreaterThan(1);
    expect(noms).not.toContain(anciennes[0]!.nom);
  });
});
