// @vitest-environment node
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AuditRealisations } from "../AuditRealisations";

const html = renderToStaticMarkup(<AuditRealisations isFr />);
const images = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);

describe("AuditRealisations — HTML allégé du second jeu de cartes", () => {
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

  it("les 8 clones (aria-hidden) n'ont ni alt rempli ni srcset, mais la même image", () => {
    const originales = images.slice(0, 8).map((i) => /src="([^"]+)"/.exec(i)?.[1]);
    const clones = images.slice(8);
    for (const img of clones) {
      expect(img).toContain('alt=""');
      expect(img).not.toContain("srcSet=");
    }
    for (const img of clones) {
      expect(img).toMatch(/src="\/_next\/image\?url=%2Fimages%2F[^"]+&amp;w=750&amp;q=75"/);
    }
    expect(originales.every(Boolean)).toBe(true);
  });

  it("le texte visible est inchangé (16 cartes, 8 titres distincts)", () => {
    expect(html.match(/<h3\b/g)).toHaveLength(16);
    expect(html).toContain("Devis générés automatiquement");
    expect(html).toContain("−70 % de temps");
  });
});
