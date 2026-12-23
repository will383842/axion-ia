import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  SLUGS_RETIRES,
  cheminSallePresse,
  communiqueRetire,
  redirectionCommuniqueRetire,
} from "../communiques-retires";

const RETIRES = ["methode-axionia-quatre-etapes", "souverainete-ue-hebergement-axionia"];

describe("redirectionCommuniqueRetire : jamais de 404 pour un communiqué retiré", () => {
  it("les deux slugs retirés, dans les deux langues, vont à la salle de presse de la même langue", () => {
    for (const slug of RETIRES) {
      expect(redirectionCommuniqueRetire(`/fr/presse/${slug}`)).toBe("/fr/presse");
      expect(redirectionCommuniqueRetire(`/en/press/${slug}`)).toBe("/en/press");
      expect(redirectionCommuniqueRetire(`/fr/presse/${slug}/`)).toBe("/fr/presse");
    }
  });

  it("une adresse qui n'a jamais existé reste en 404 (pas de redirection)", () => {
    expect(redirectionCommuniqueRetire("/fr/presse/jamais-existe")).toBeNull();
    expect(redirectionCommuniqueRetire("/en/press/jamais-existe")).toBeNull();
    expect(redirectionCommuniqueRetire("/fr/presse/methode-axionia-quatre-etapes-bis")).toBeNull();
  });

  it("ne touche ni la salle de presse, ni le kit média, ni un communiqué vivant, ni une autre route", () => {
    expect(redirectionCommuniqueRetire("/fr/presse")).toBeNull();
    expect(redirectionCommuniqueRetire("/fr/presse/kit-media")).toBeNull();
    expect(redirectionCommuniqueRetire("/fr/presse/axionia-lance-sa-plateforme")).toBeNull();
    expect(redirectionCommuniqueRetire("/fr/blog/methode-axionia-quatre-etapes")).toBeNull();
    expect(redirectionCommuniqueRetire("/fr/presse/methode-axionia-quatre-etapes/x")).toBeNull();
    expect(redirectionCommuniqueRetire("/fr/presse/%E0%A4%A")).toBeNull();
  });

  it("la salle de presse de la langue", () => {
    expect(cheminSallePresse("fr")).toBe("/fr/presse");
    expect(cheminSallePresse("en")).toBe("/en/press");
  });
});

describe("communiqueRetire", () => {
  const base = { slug: "autre", title: "Titre", dek: "Chapô", body: "Texte" };
  it("slug retiré ou terme interdit (« diagnostic IA », « 45 min », « hetzner »)", () => {
    expect([...SLUGS_RETIRES].sort()).toEqual([...RETIRES].sort());
    expect(communiqueRetire({ ...base, slug: RETIRES[0]! })).toBe(true);
    expect(communiqueRetire({ ...base, body: "Un Diagnostic IA gratuit" })).toBe(true);
    expect(communiqueRetire({ ...base, dek: "durée de 45 minutes" })).toBe(true);
    expect(communiqueRetire({ ...base, title: "Hébergé chez Hetzner" })).toBe(true);
    expect(communiqueRetire(base)).toBe(false);
  });
});

describe("branchements : valable ancienne comme nouvelle, rien ne cite plus ces adresses", () => {
  const lire = (p: string) => readFileSync(p, "utf8");

  it("proxy.ts redirige en 301 avant la règle EN, sans lire l'interrupteur REFONTE", () => {
    const src = lire("src/proxy.ts");
    expect(src).toContain("redirectionCommuniqueRetire(req.nextUrl.pathname)");
    expect(src.indexOf("redirectionCommuniqueRetire(req")).toBeLessThan(
      src.indexOf("// 0. EN locale disabled"),
    );
    expect(src).not.toMatch(/redirectionCommuniqueRetire[^]{0,400}REFONTE/);
  });

  it("la page redirige AVANT le choix ancienne/nouvelle ; une absence reste notFound()", () => {
    const src = lire("src/app/[locale]/presse/[slug]/page.tsx");
    const corps = src.slice(src.indexOf("export default async function"));
    expect(corps.indexOf("permanentRedirect(cheminSallePresse(loc))")).toBeGreaterThan(-1);
    expect(corps.indexOf("permanentRedirect")).toBeLessThan(corps.indexOf("pageNouvelle("));
    expect(corps).toMatch(/if \(!release\) notFound\(\)/);
  });

  it("plan du site, fil d'actualités et listes : retrait sans condition sur REFONTE", () => {
    for (const p of ["src/app/sitemap.ts", "src/app/sitemap-news.xml/route.ts"]) {
      const src = lire(p);
      expect(src).toContain("communiqueRetire(");
      expect(src).not.toMatch(/presse-communique/);
    }
    const q = lire("src/server/press/queries.ts");
    expect(q).toContain("communiqueRetire(");
    expect(q).toContain("SLUGS_RETIRES.has(slug)");
  });
});
