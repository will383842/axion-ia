// @vitest-environment node
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AuditRealisations } from "../AuditRealisations";

const html = renderToStaticMarkup(<AuditRealisations isFr />);
const images = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);

describe("AuditRealisations — HTML second jeu de cartes identique à l'original", () => {
  it("rend 8 cartes + 8 clones, soit 16 images", () => {
    expect(images).toHaveLength(16);
  });

  it("les 8 premières images gardent alt, srcset et sizes", () => {
    for (const img of images.slice(0, 8)) {
      expect(img).toMatch(/alt="[^"]+"/);
      expect(img).toContain("srcSet=");
      expect(img).toContain('sizes="340px"');
    }
  });

  it("chaque clone a le même src et le même srcset que son original", () => {
    const attr = (img: string, n: string) => new RegExp(`${n}="([^"]+)"`).exec(img)?.[1];
    const originales = images.slice(0, 8);
    const clones = images.slice(8);
    for (const [i, clone] of clones.entries()) {
      expect(clone).toContain('alt=""');
      expect(attr(clone, "src")).toBeTruthy();
      expect(attr(clone, "src")).toBe(attr(originales[i]!, "src"));
      expect(attr(clone, "srcSet")).toBeTruthy();
      expect(attr(clone, "srcSet")).toBe(attr(originales[i]!, "srcSet"));
    }
  });

  it("le texte visible est inchangé (16 cartes, 8 titres distincts)", () => {
    expect(html.match(/<h3\b/g)).toHaveLength(16);
    expect(html).toContain("Devis générés automatiquement");
    expect(html).toContain("−70 % de temps");
  });
});
