import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ duo: false }));

vi.mock("@/content/partenaires/offres", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/content/partenaires/offres")>();
  return {
    ...o,
    get OFFRES_PARRAINAGE() {
      return etat.duo
        ? o.OFFRES_PARRAINAGE.map((x) =>
            x.id === "boursobank" ? { ...x, lien: "https://exemple.test/bourso" } : x,
          )
        : o.OFFRES_PARRAINAGE;
    },
  };
});

import { EncartSystemeIo } from "@/components/partenaires/EncartSystemeIo";
import {
  BarreParrainage,
  EncartParrainage,
  FinParrainage,
  RailParrainage,
} from "@/components/partenaires/EncartsParrainage";

const NOW = new Date("2026-12-20T12:00:00Z");
/** La feuille « partenaires » est écrite dans le HTML (`<style>`) : on la retire pour ne lire que le balisage. */
const rendu = (n: ReactElement): string =>
  renderToStaticMarkup(n).replace(/<style[\s\S]*?<\/style>/g, "");
const formes = (): Record<string, string> => ({
  rail: rendu(<RailParrainage maintenant={NOW} />),
  encart: rendu(<EncartParrainage maintenant={NOW} />),
  fin: rendu(<FinParrainage maintenant={NOW} cible />),
  barre: rendu(<BarreParrainage maintenant={NOW} />),
  systeme: rendu(<EncartSystemeIo maintenant={NOW} />),
});
const compte = (h: string, motif: RegExp) => (h.match(motif) ?? []).length;

afterEach(() => {
  etat.duo = false;
  vi.unstubAllEnvs();
});

describe("encarts de parrainage, mode solo (Finom seul)", () => {
  it("aucun 430, aucun cachet, aucun BoursoBank", () => {
    for (const [nom, h] of Object.entries(formes())) {
      expect(h, nom).not.toContain("430");
      expect(h, nom).not.toContain("pa-cachet");
      expect(h, nom).not.toContain("BoursoBank");
    }
    expect(formes()["rail"]).toContain("250");
  });
});

describe("encarts de parrainage, mode duo", () => {
  it("cachet « Jusqu’à 430 € » sur la carte de fin, seulement là", () => {
    etat.duo = true;
    const f = formes();
    expect(f["fin"]).toContain("pa-cachet");
    expect(f["fin"]).toContain("430");
    expect(f["rail"]).not.toContain("pa-cachet");
    expect(f["rail"]).toContain("BoursoBank");
  });
});

describe.each([false, true])("règles communes (duo = %s)", (duo) => {
  it("liens sortants : sponsored, noopener, target=_blank ; capsule Publicité ; data-nosnippet", () => {
    etat.duo = duo;
    for (const [nom, h] of Object.entries(formes())) {
      const liens = [...h.matchAll(/<a [^>]*>/g)]
        .map((m) => m[0])
        .filter((a) => /href="https:\/\/(app\.finom|systeme|exemple)/.test(a));
      if (nom !== "barre") expect(liens.length, nom).toBeGreaterThan(0);
      for (const a of liens) {
        expect(a, nom).toContain('rel="sponsored noopener"');
        expect(a, nom).toContain('target="_blank"');
      }
      if (nom !== "barre") {
        expect(h, nom).toContain("pa-pub");
        expect(h, nom).toMatch(/Publicité · lien (de parrainage|d’affiliation)/);
      }
      expect(compte(h, /<aside /g), nom).toBe(compte(h, /<aside [^>]*data-nosnippet/g));
    }
  });

  it("au plus 2 boutons .pa-btn par forme ; aucun <script> ; aucun « ! » ; pas de tutoiement", () => {
    etat.duo = duo;
    for (const [nom, h] of Object.entries(formes())) {
      expect(compte(h, /class="pa-btn/g), nom).toBeLessThanOrEqual(2);
      expect(h, nom).not.toContain("<script");
      expect(h.replace(/<[^>]*>/g, " "), nom).not.toContain("!");
      expect(h.replace(/<[^>]*>/g, " "), nom).not.toMatch(/\b(tu|ton|ta|tes|toi)\b/i);
      expect(h.replace(/<[^>]*>/g, " "), nom).not.toMatch(/Axion-IA(?!\.com)/);
    }
  });

  it("la barre n’a qu’un bouton « Voir » vers l’ancre et un libellé « Masquer l’offre »", () => {
    etat.duo = duo;
    const b = formes()["barre"]!;
    expect(b).toContain('href="#offres-parrainage"');
    expect(b).toContain("Masquer l’offre");
    expect(b).toContain('role="complementary"');
    expect(compte(b, /class="pa-btn/g)).toBe(1);
  });

  it("l’ancre offres-parrainage n’est posée que sur l’encart, ou sur la carte de fin si cible", () => {
    etat.duo = duo;
    expect(rendu(<FinParrainage maintenant={NOW} />)).not.toContain("offres-parrainage");
    expect(formes()["fin"]).toContain('id="offres-parrainage"');
  });
});

describe("Systeme.io", () => {
  it("quatre tuiles avec icône SVG en ligne, bouton « Essayer gratuitement », aucune image", () => {
    const h = formes()["systeme"]!;
    expect(compte(h, /<svg[^>]*viewBox="0 0 24 24"/g)).toBe(4);
    expect(h).not.toContain("<use");
    expect(h).toContain("Essayer gratuitement");
    expect(h).not.toContain("<img");
    expect(h).toContain("sous réserve de modification par Systeme.io · lien d’affiliation");
  });
});

describe("PARRAINAGE_BLOC=off", () => {
  it("toutes les formes rendent vide", () => {
    vi.stubEnv("PARRAINAGE_BLOC", "off");
    for (const [nom, h] of Object.entries(formes())) expect(h, nom).toBe("");
  });
});
