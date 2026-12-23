// P-technique-12 — le découpage du poids HTML rend les bons postes sur une page d'exemple.
import { describe, expect, it } from "vitest";
import { analyserHtml, flotRsc, SEUILS, statut } from "../../../scripts/ci/poids-html.mjs";

const css = ".a{content:'é'}".repeat(20);
const ld = '{"@context":"https://schema.org","@type":"Organization","name":"é"}';
const ligneT = (id: string, texte: string) =>
  `${id}:T${Buffer.byteLength(texte).toString(16)},${texte}`;
const flot = `0:["arbre"]\n${ligneT("1", css)}${ligneT("2", ld)}3:["fin"]\n`;
// Le flot arrive en deux morceaux, coupés au milieu de la ligne T du CSS.
const push = (s: string) => `<script>self.__next_f.push([1,${JSON.stringify(s)}])</script>`;
const html =
  `<!DOCTYPE html><html><head><style>${css}</style></head><body>` +
  `<a href="/x">Grenoble et partout en France</a>` +
  `<script type="application/ld+json">${ld}</script>` +
  push(flot.slice(0, 40)) +
  push(flot.slice(40)) +
  `</body></html>`;

const octets = (s: string) => Buffer.byteLength(s);

describe("poids-html : analyse d'une page", () => {
  const r = analyserHtml(html);

  it("recolle le flot RSC coupé en plusieurs balises", () => {
    expect(flotRsc(html)).toBe(flot);
  });

  it("compte en octets le total, le CSS en ligne et la charge RSC", () => {
    expect(r.total).toBe(octets(html));
    expect(r.style).toBe(octets(css));
    expect(r.rsc).toBe(octets(push(flot.slice(0, 40))) + octets(push(flot.slice(40))));
    expect(r.gzip).toBeGreaterThan(0);
    expect(r.gzip).toBeLessThan(r.total);
  });

  it("isole les copies du CSS et du JSON-LD dans le flot", () => {
    expect(r.rscCss).toBe(octets(css));
    expect(r.rscJsonLd).toBe(octets(ld));
    expect(r.jsonLd).toBe(octets(ld));
  });

  it("donne la position de la fin du head et le nombre de liens", () => {
    expect(r.finHead).toBe(octets(html.slice(0, html.indexOf("</head>") + 7)));
    expect(r.liens).toBe(1);
  });

  it("classe une mesure sans rien bloquer : ok, info à 60 %, alerte à 80 %, dépassé", () => {
    const max = SEUILS.html;
    expect(statut(max * 0.5, max)).toBe("ok");
    expect(statut(max * 0.6, max)).toBe("info");
    expect(statut(max * 0.8, max)).toBe("alerte");
    expect(statut(max + 1, max)).toBe("dépassé");
  });
});
