/**
 * Mot d'accent du H1 des fiches (`accentH1`) : jamais « IA » ni un petit mot, et le texte du titre ne change pas d'un
 * caractère. Vérifié sur tous les cas enrichis, puis sur le H1 rendu.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { accentH1 } from "@/app/[locale]/cas-concrets/_v2027/blocs";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { enrichiParId, idsEnrichis } from "@/lib/cas-concrets/chargeur-enrichis";

const accent = (titre: string) => {
  const r = accentH1(titre);
  return typeof r === "string" ? null : r.accent;
};

const texteDuH1 = (titre: string) => {
  const hote = document.createElement("div");
  hote.innerHTML = renderToStaticMarkup(<Titre niveau={1} texte={accentH1(titre)} />);
  return hote.querySelector("h1")!.textContent;
};

describe("accentH1", () => {
  it("fin par « avec l'IA », « grâce à l'IA », « par l'IA » : le mot placé avant", () => {
    expect(accent("Comment relancer une facture échue avec l'IA\u00a0?")).toBe("échue");
    expect(accent("Peut-on gagner du temps grâce à l’IA ?")).toBe("temps");
    expect(accent("Peut-on faire relire un devis par l'IA ?")).toBe("devis");
  });

  it("fin ordinaire : le dernier mot, comme `motAccent`", () => {
    expect(accentH1("L'IA peut-elle ranger les pièces comptables ?")).toEqual({
      avant: "L'IA peut-elle ranger les pièces ",
      accent: "comptables",
      apres: " ?",
    });
  });

  it("« pas » n'est jamais seul, un petit mot est sauté, un mot composé reste entier", () => {
    expect(accent("Et si la réponse ne suffit pas ?")).toBe("suffit pas");
    expect(accent("Peut-on saisir une commande une seule fois avec l'IA ?")).toBe("seule");
    expect(accent("Peut-on facturer les demandes en plus avec l'IA ?")).toBe("demandes");
    expect(accent("Comment prévoir les quantités d'un food truck avec l'IA ?")).toBe("food truck");
  });

  it("aucun mot possible : titre tel quel", () => {
    for (const t of [
      "Que peut faire l'IA ?",
      "Comment s'aider de l'IA ?",
      "Et avec l'IA ?",
      "Questions",
    ])
      expect(accentH1(t)).toBe(t);
  });

  it("tous les cas enrichis : le H1 sans balises est `titre_question`", () => {
    let accents = 0;
    for (const id of idsEnrichis()) {
      const titre = enrichiParId(id)!.titre_question;
      expect(texteDuH1(titre), id).toBe(titre);
      const mot = accent(titre);
      if (mot === null) continue;
      accents++;
      expect(mot, id).not.toMatch(/\bIA\b|^(pas|de|en|le|la|plus|fois)$/i);
      expect(mot, id).not.toBe(titre);
    }
    expect(accents).toBeGreaterThan(450);
  });
});
