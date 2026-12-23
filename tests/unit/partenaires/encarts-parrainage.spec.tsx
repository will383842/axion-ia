import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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
        ? o.OFFRES_PARRAINAGE
        : o.OFFRES_PARRAINAGE.map((x) => (x.id === "boursobank" ? { ...x, lien: "" } : x));
    },
  };
});

import { EncartSystemeIo } from "@/components/partenaires/EncartSystemeIo";
import {
  BarreParrainage,
  EncartParrainage,
  FinParrainage,
} from "@/components/partenaires/EncartsParrainage";

const NOW = new Date("2026-12-20T12:00:00Z");
/** La feuille « partenaires » est écrite dans le HTML (`<style>`) : on la retire pour ne lire que le balisage. */
const rendu = (n: ReactElement): string =>
  renderToStaticMarkup(n).replace(/<style[\s\S]*?<\/style>/g, "");
const formes = (): Record<string, string> => ({
  encart: rendu(<EncartParrainage maintenant={NOW} />),
  fin: rendu(<FinParrainage maintenant={NOW} cible />),
  barre: rendu(<BarreParrainage maintenant={NOW} />),
  systeme: rendu(<EncartSystemeIo maintenant={NOW} />),
});
const texte = (h: string): string =>
  h
    .replace(/<[^>]*>/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/\u00a0/g, " ");
const css = readFileSync(
  resolve(__dirname, "../../../public/refonte/pages/partenaires.css"),
  "utf8",
);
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
    expect(formes()["encart"]).toContain("250");
  });
});

describe("encarts de parrainage, mode duo", () => {
  it("cachet « Jusqu’à 430 € » sur la carte de fin, seulement là", () => {
    etat.duo = true;
    const f = formes();
    expect(f["fin"]).toContain("pa-cachet");
    expect(f["fin"]).toContain("430");
    expect(f["encart"]).not.toContain("pa-cachet");
    expect(f["encart"]).toContain("BoursoBank");
  });

  it("classes composées : espace avant le nom ajouté, chaînes exactes", () => {
    etat.duo = true;
    const f = formes();
    expect(f["encart"]).toContain('class="pa-duo x2"');
    expect(f["fin"]).toContain('class="pa-duo x2"');
    expect(f["barre"]).toContain('class="pa-barre duo"');
    expect(f["encart"]).toMatch(/class="pa-btn contour plausible-event-name=/);
    expect(f["encart"]).toContain('class="pa-carte perso"');
    for (const h of Object.values(f)) {
      expect(h).not.toMatch(/pa-duox2|pa-barreduo|pa-btncontour/);
    }
  });

  it("solo : pa-duo sans x2, pa-barre sans duo", () => {
    const f = formes();
    expect(f["encart"]).toContain('class="pa-duo"');
    expect(f["barre"]).toContain('class="pa-barre"');
  });

  it("chaque classe composée émise existe dans partenaires.css (solo et duo)", () => {
    for (const duo of [false, true]) {
      etat.duo = duo;
      for (const [nom, h] of Object.entries(formes())) {
        for (const m of h.matchAll(/class="([^"]+)"/g)) {
          const jetons = m[1]!.split(" ").filter((j) => j && !j.startsWith("plausible-event"));
          if (jetons.length < 2) continue;
          for (const j of jetons)
            expect(css, `${nom} (duo=${duo}) : .${j}`).toMatch(
              new RegExp(`\\.${j.replace(/[-]/g, "\\-")}(?![\\w-])`),
            );
        }
      }
    }
  });

  it("titres de la carte de fin : exacts, sans « Payez » ni « moins cher »", () => {
    etat.duo = true;
    const duo = texte(rendu(<FinParrainage maintenant={NOW} cible />));
    expect(duo).toContain("Deux comptes, jusqu’à 430 € offerts");
    etat.duo = false;
    const solo = texte(rendu(<FinParrainage maintenant={NOW} cible />));
    expect(solo).toContain("Un compte pro, 250 € offerts");
    for (const t of [duo, solo]) expect(t).not.toMatch(/Payez|moins cher|moins/i);
  });

  it("montant non vérifié : titres sans somme", () => {
    const tard = new Date("2027-03-01T12:00:00Z");
    const solo = texte(rendu(<FinParrainage maintenant={tard} cible />));
    expect(solo).toContain("Un compte pro en ligne");
    expect(solo).not.toMatch(/offerts|250/);
    etat.duo = true;
    const duo = texte(rendu(<FinParrainage maintenant={tard} cible />));
    expect(duo).toContain("Deux comptes en ligne");
    expect(duo).not.toMatch(/offerts|430/);
  });

  it("rendu complet en duo : une seule ligne légale par encart, avec la mention de date BoursoBank", () => {
    etat.duo = true;
    for (const nom of ["encart", "fin"]) {
      const h = formes()[nom]!;
      expect(compte(h, /class="pa-mini"/g), nom).toBe(1);
      const t = texte(h);
      expect(t, nom).toContain(
        "Liens de parrainage · offres de Finom Payments B.V. et de BoursoBank, conditions sur le site Finom et sur le site BoursoBank",
      );
      expect(t, nom).not.toMatch(/à l’ouverture/);
      expect(t, nom).toContain(
        "Offre en vigueur au 20 décembre 2026, sous réserve de modification par BoursoBank.",
      );
      expect(t, nom).not.toMatch(/pour vous|Aucun gain garanti/);
      expect(compte(h, /class="pa-btn[ "]/g), nom).toBe(2);
      expect(h, nom).toContain("Ouvrir mon compte pro");
      expect(h, nom).toContain("Ouvrir mon compte perso");
      expect(h, nom).toContain("250");
      expect(h, nom).toContain("180");
    }
    expect(formes()["fin"]).toContain("pa-cachet");
    expect(formes()["barre"]).toContain("Jusqu’à 430");
  });

  it("solo : ligne légale « Lien de parrainage · offre de Finom Payments B.V., conditions sur le site Finom »", () => {
    const t = texte(formes()["encart"]!);
    expect(t).toContain(
      "Lien de parrainage · offre de Finom Payments B.V., conditions sur le site Finom",
    );
    expect(t).not.toContain("BoursoBank");
  });
});

describe("accessibilité et ancres", () => {
  it("l’aria-label des boutons commence par le texte visible", () => {
    for (const duo of [false, true]) {
      etat.duo = duo;
      for (const nom of ["encart", "fin"]) {
        const h = formes()[nom]!;
        for (const m of h.matchAll(/<a [^>]*aria-label="([^"]+)"[^>]*>([^<]+)<\/a>/g))
          expect(m[1]!.startsWith(m[2]!), `${nom} : ${m[1]}`).toBe(true);
      }
    }
  });

  it("le lien de la barre s’appelle « Voir les offres de parrainage »", () => {
    expect(formes()["barre"]).toContain("Voir les offres de parrainage");
    expect(texte(formes()["barre"]!)).not.toMatch(/Voir(?! les offres)/);
  });

  it("jamais deux id offres-parrainage sur une page (encart + carte de fin sans cible)", () => {
    const page =
      rendu(<EncartParrainage maintenant={NOW} />) + rendu(<FinParrainage maintenant={NOW} />);
    expect(compte(page, /id="offres-parrainage"/g)).toBe(1);
  });

  it("plus de colonne collante : RailParrainage n’existe plus, aucun pa-rail", async () => {
    const m = await import("@/components/partenaires/EncartsParrainage");
    expect("RailParrainage" in m).toBe(false);
    for (const h of Object.values(formes())) expect(h).not.toContain("pa-rail");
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
        expect(a, nom).toContain('rel="sponsored nofollow noopener"');
        expect(a, nom).toContain('target="_blank"');
      }
      if (nom !== "barre") {
        expect(h, nom).toContain("pa-pub");
        expect(h, nom).toMatch(/Publicité · lien (de parrainage|d’affiliation)/);
      }
      expect(compte(h, /<aside /g), nom).toBe(compte(h, /<aside [^>]*data-nosnippet/g));
    }
  });

  it("le rel des encarts Finom/BoursoBank et Systeme.io est exactement « sponsored nofollow noopener »", () => {
    etat.duo = duo;
    const h = formes();
    for (const nom of ["encart", "fin", "systeme"]) {
      const rels = [
        ...(h[nom] ?? "").matchAll(/<a [^>]*href="https:\/\/(?:app\.finom|systeme|exemple)[^>]*>/g),
      ].map((m) => m[0].match(/\brel="([^"]*)"/)?.[1]);
      expect(rels.length, nom).toBeGreaterThan(0);
      for (const r of rels) expect(r, nom).toBe("sponsored nofollow noopener");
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
