// Écran « Refonte du site » : toutes les clés rendues, lecture seule stricte.
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const garde = vi.hoisted(() => ({ autorise: true, appels: [] as unknown[][] }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async (...args: unknown[]) => {
    garde.appels.push(args);
    return garde.autorise
      ? { autorise: true, role: "admin" }
      : { autorise: false, role: null, motif: "Motif du refus" };
  },
}));

import { ADRESSES_REFONTE } from "@/lib/refonte/adresses";
import { REFONTE, type PageRefonte } from "@/lib/refonte/pages";
import Page, { metadata } from "../page";

const CLES = Object.keys(REFONTE.pages) as PageRefonte[];

async function rendre(): Promise<string> {
  return renderToStaticMarkup(
    (await Page({ params: Promise.resolve({ adminPrefix: "x" }) })) as ReactElement,
  );
}

describe("Refonte du site (console, lecture seule)", () => {
  beforeEach(() => {
    garde.autorise = true;
    garde.appels = [];
  });

  it("rend chaque clé avec son état et son lien public", async () => {
    const html = await rendre();
    for (const cle of CLES) {
      const ligne = html.split(`data-cle="${cle}"`)[1]?.split("</tr>")[0] ?? "";
      expect(ligne, cle).toContain(REFONTE.pages[cle] === "nouvelle" ? "Nouvelle" : "Ancienne");
      expect(ligne, cle).toContain(`href="${ADRESSES_REFONTE[cle].chemin}"`);
      expect(ligne.includes("Non modifiable ici"), cle).toBe(!ADRESSES_REFONTE[cle].modifiable);
    }
    expect(html.match(/data-cle="/g)).toHaveLength(CLES.length);
  });

  it("affiche le compteur en tête", async () => {
    const n = CLES.filter((c) => REFONTE.pages[c] === "nouvelle").length;
    expect((await rendre()).replace(/<[^>]+>/g, "")).toContain(`${n} nouvelles sur ${CLES.length}`);
  });

  it("ne rend ni formulaire, ni bouton, ni champ", async () => {
    expect(await rendre()).not.toMatch(/<(form|button|input|select|textarea)\b/);
  });

  it("passe par la garde de consultation ; refusé : aucune clé rendue", async () => {
    garde.autorise = false;
    const html = await rendre();
    expect(garde.appels).toEqual([["consultation", "/fr/x/login"]]);
    expect(html).toContain("Motif du refus");
    expect(html).not.toContain("data-cle=");
  });

  it("n'est pas indexable et n'emploie aucun mot interdit", async () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    const html = await rendre();
    expect(html).not.toMatch(/Grenoble|garanti|Qualiopi/i);
    expect(html.replace(/Axion-IA\.com/g, "")).not.toMatch(/Axion-IA/);
  });
});
