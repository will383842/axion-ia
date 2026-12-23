/** P-dc-4 (mode rapport) : similarité de la page ENTIÈRE entre villes d'un même service. */
import { describe, expect, it } from "vitest";

import { SEUIL_PAGE, rapportPageEntiere, texteDePage } from "../page-entiere";

const mots = (prefixe: string, n: number) =>
  Array.from(
    { length: n },
    (_, i) =>
      `${prefixe}${String.fromCharCode(97 + (i % 26))}${"q".repeat(Math.floor(i / 26) + 1)}`,
  ).join(" ");
const page = (communs: number, propres: string) =>
  `<html><head><title>t</title></head><body><header>menu commun</header><nav>nav</nav><main><p>${mots("c", communs)}</p><p>${mots(propres, 100 - communs)}</p></main><footer>pied</footer><script>var x = "bruit"</script></body></html>`;

describe("texte de page", () => {
  it("garde le contenu, retire en-tête, navigation, pied, scripts et balises", () => {
    const t = texteDePage(page(10, "a"));
    expect(t).not.toMatch(/menu commun|nav|pied|bruit|<p>/);
    expect(t.split(/\s+/).length).toBeGreaterThan(90);
  });
});

describe("rapport", () => {
  const pages = (communs: number, noms: [string, string] = ["argenteuil", "nantes"]) => [
    { service: "audit", ville: noms[0], html: page(communs, "a") },
    { service: "audit", ville: noms[1], html: page(communs, "b") },
  ];

  it("au-dessus du seuil : les deux pages basculeraient", () => {
    const r = rapportPageEntiere(pages(50));
    expect(SEUIL_PAGE).toBe(0.3);
    expect(r.services[0]!.basculent.map((b) => b.ville).sort()).toEqual(["argenteuil", "nantes"]);
    expect(r.services[0]!.basculent[0]!.part).toBeGreaterThan(SEUIL_PAGE);
  });

  it("sous le seuil : rien ne bascule", () => {
    expect(rapportPageEntiere(pages(25)).services[0]!.basculent).toEqual([]);
  });

  it("les noms de villes et les nombres ne comptent pas comme différence", () => {
    const corps = (v: string, n: number) =>
      `<main><p>Nous intervenons à ${v} depuis ${n} ans avec la même méthode pour toutes les entreprises de votre secteur</p></main>`;
    const r = rapportPageEntiere([
      { service: "audit", ville: "Argenteuil", html: corps("Argenteuil", 3) },
      { service: "audit", ville: "Nantes", html: corps("Nantes", 7) },
    ]);
    expect(r.services[0]!.basculent).toHaveLength(2);
  });

  it("deux services différents ne sont jamais comparés", () => {
    const r = rapportPageEntiere([
      { service: "audit", ville: "a", html: page(90, "a") },
      { service: "interventions", ville: "b", html: page(90, "a") },
    ]);
    expect(r.services.every((s) => s.basculent.length === 0)).toBe(true);
  });
});
