import { readFileSync } from "node:fs";
import path from "node:path";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

const role = vi.fn();
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: role() } }) }));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: () => null,
  lireCalendrier: async () => [],
  lireSansDate: async () => [],
}));
vi.mock("@/features/console-contenus/calendrier/lire-campagnes-mois", () => ({
  lireCampagnesDuMois: async () => ({}),
}));
vi.mock("../calendrier.css", () => ({}));
vi.mock("../campagnes-mois.css", () => ({}));

import Page from "@/app/[locale]/(console-contenus)/[adminPrefix]/contenus/calendrier/page";

/** Ce que la page passe au bloc « Campagnes du mois », qui seul propose « Lancer ». */
async function ecriture(r: string): Promise<boolean> {
  role.mockReturnValue(r);
  const page = (await Page({
    params: Promise.resolve({ adminPrefix: "p" }),
    searchParams: Promise.resolve({}),
  })) as ReactElement<{ children: Array<ReactElement<{ ecriture?: boolean }>> }>;
  return page.props.children[1]!.props.ecriture!;
}

describe("calendrier : « Lancer » seulement pour qui peut lancer", () => {
  it.each(["secretaire", "responsable_qualite", "reader"])("%s : non", async (r) => {
    expect(await ecriture(r)).toBe(false);
  });
  it.each(["super_admin", "admin", "editor"])("%s : oui", async (r) => {
    expect(await ecriture(r)).toBe(true);
  });
});

describe("console au téléphone", () => {
  it("la colonne unique ne s'élargit pas au contenu (calendrier, tableau des publiés)", () => {
    const css = readFileSync(path.join(__dirname, "../../contenus.css"), "utf8");
    expect(css).toContain("grid-template-columns: minmax(0, 1fr);");
  });
});
