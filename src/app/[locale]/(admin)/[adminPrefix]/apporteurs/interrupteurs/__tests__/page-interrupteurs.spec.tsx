// IMP-42 : écran des interrupteurs : liste, état éteint par défaut, avertissements, lecture seule hors super admin.
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const role = vi.hoisted(() => ({ valeur: "super_admin" }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: role.valeur }),
}));
vi.mock("@/server/actions/apporteurs/interrupteurs", () => ({
  basculerInterrupteurEquipeAction: async () => ({ ok: true, actif: true, message: "" }),
}));
vi.mock("@/server/equipe/interrupteurs", async (importOriginal) => {
  const reel = await importOriginal<typeof import("@/server/equipe/interrupteurs")>();
  return {
    ...reel,
    lireAutorisesForcage: async () => [],
    lireInterrupteursEquipe: async (cles: string[]) =>
      Object.fromEntries(
        cles.map((c) => [c, { actif: false, depuis: null, modifieLe: null, modifiePar: null }]),
      ),
  };
});

import {
  MENTION_NON_BRANCHE,
  NON_BRANCHES,
  VARIABLES_NON_BRANCHEES,
} from "@/features/apporteurs-reseau/console/interrupteurs-registre";
import { CLES_EQUIPE } from "@/server/equipe/interrupteurs";
import Page from "../page";

async function rendre(): Promise<string> {
  return renderToStaticMarkup(
    (await Page({ params: Promise.resolve({ adminPrefix: "x" }) })) as ReactElement,
  );
}

describe("Interrupteurs du réseau (console)", () => {
  afterEach(() => {
    role.valeur = "super_admin";
  });

  it("liste chaque interrupteur equipe.* et chaque variable APPORTEUR_*, tous éteints par défaut", async () => {
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    const html = await rendre();
    for (const cle of Object.values(CLES_EQUIPE)) expect(html).toContain(cle);
    expect(html).toContain("APPORTEUR_ESPACE_V10_ENABLED");
    expect(html).not.toContain("Allumé<");
    expect(html).toContain("Ce que ça change");
  });

  it("avertit pour l'argent et les envois", async () => {
    const html = await rendre();
    expect(html).toContain("touche à l&#x27;argent");
    expect(html).toContain("faire partir des e-mails");
  });

  it("hors super administrateur : lecture seule, boutons de bascule désactivés", async () => {
    role.valeur = "admin";
    const html = await rendre();
    expect(html).toContain("Lecture seule");
    expect(html).not.toMatch(/<button(?![^>]*disabled)/);
  });

  it("ne dit jamais Grenoble, Diagnostic IA, ni « Axion-IA » seul", async () => {
    const html = await rendre();
    expect(html).not.toMatch(/Grenoble|Diagnostic IA|Aucun gain garanti/);
    expect(html.replace(/Axion-IA\.com/g, "")).not.toMatch(/Axion-IA(?![\w.-])/);
  });

  it("regroupe par thème, montre l'effet éteint, les sous-réglages et « Non branché »", async () => {
    const html = await rendre();
    expect(html).toContain("Pages publiques");
    expect(html).toContain("Demandes de clients");
    expect(html).toContain("Sous-réglages");
    expect(html).toContain("equipe.examen_pages.vision");
    expect(html).toContain("equipe.publication_forcee.autorises");
    for (const cle of NON_BRANCHES) {
      const ligne = html.split(`data-cle="${cle}"`)[1]?.split("<li")[0] ?? "";
      expect(ligne).toContain(MENTION_NON_BRANCHE);
    }
    for (const cle of Object.values(CLES_EQUIPE)) expect(html).toContain(`data-cle="${cle}"`);
  });

  it("D8 et D9 : « Pas encore branché : sans effet » sur les trois clés et les trois variables sans lecteur", async () => {
    expect(MENTION_NON_BRANCHE).toBe("Pas encore branché : sans effet");
    const html = await rendre();
    for (const cle of [
      "equipe.anti_doublon_actif",
      "equipe.accord_v3",
      "equipe.modification_page",
    ]) {
      const ligne = html.split(`data-cle="${cle}"`)[1]?.split("<li")[0] ?? "";
      expect(ligne).toContain(MENTION_NON_BRANCHE);
    }
    expect([...VARIABLES_NON_BRANCHEES].sort()).toEqual([
      "APPORTEUR_ESPACE_DEMARRAGE_ENABLED",
      "APPORTEUR_PILOTAGE_CONSOLE_ENABLED",
      "APPORTEUR_RETOURS_ENABLED",
    ]);
    for (const nom of VARIABLES_NON_BRANCHEES) {
      const ligne = html.split(`data-nom="${nom}"`)[1]?.split("<li")[0] ?? "";
      expect(ligne).toContain(MENTION_NON_BRANCHE);
    }
    // Une variable qui agit n'est pas marquée.
    const agit = html.split('data-nom="APPORTEUR_ESPACE_V10_ENABLED"')[1]?.split("<li")[0] ?? "";
    expect(agit).not.toContain(MENTION_NON_BRANCHE);
  });
});
