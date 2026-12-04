// Le bandeau « Vue administrateur — lecture seule » : retirer le texte, le titre ou le lien
// de retour fait rougir ce test.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BandeauLectureSeule } from "../BandeauLectureSeule";

const FICHE = "/fr/gestion/apporteurs/6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const html = renderToStaticMarkup(
  <BandeauLectureSeule prenom="Marie" nom="Dupont" ficheHref={FICHE} />,
);
const doc = new DOMParser().parseFromString(html, "text/html");

describe("BandeauLectureSeule", () => {
  it("affiche le titre exact dans un h2, en role=note", () => {
    expect(doc.querySelector("h2")?.textContent).toBe("Vue administrateur — lecture seule");
    expect(doc.querySelector('[role="note"]')).not.toBeNull();
  });

  it("nomme l'apporteur et dit que rien n'est modifié", () => {
    expect(doc.body.textContent).toContain("l'espace de Marie Dupont");
    expect(doc.body.textContent).toContain("rien n'est modifié");
  });

  it("n'a qu'un lien : le retour vers la fiche", () => {
    const liens = [...doc.querySelectorAll("a")];
    expect(liens).toHaveLength(1);
    expect(liens[0]?.getAttribute("href")).toBe(FICHE);
    expect(liens[0]?.textContent).toBe("← Revenir à la fiche");
  });

  it("n'a ni formulaire, ni bouton, ni champ, ni jeton", () => {
    expect(doc.querySelectorAll("form, button, input")).toHaveLength(0);
    expect(html).not.toContain("jeton");
    expect(html).not.toContain("/apporteur/dossier/");
  });

  it("n'utilise aucun bleu", () => {
    expect(html).not.toMatch(/#[0-9a-f]{3,8}\b/i); // aucune couleur en dur
    expect(html).not.toMatch(/\b(?:bg|text|border|ring|from|to)-(?:blue|sky|indigo)-/);
  });
});
