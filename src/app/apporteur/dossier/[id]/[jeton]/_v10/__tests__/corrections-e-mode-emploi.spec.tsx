// Corrections E, point 2 (I3) : le bloc replié « Comment ça marche ? ». Chaque ligne ne se montre que si le
// geste existe pour la personne.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CommentCaMarche } from "../entreprises/CommentCaMarche";

const texte = (h: string) => h.replace(/<[^>]+>/g, "|").replace(/&#x27;/g, "'");
const rendu = (p: { trouver: boolean; carnet: boolean; transmettre: boolean }) =>
  renderToStaticMarkup(<CommentCaMarche {...p} />);

describe("Comment ça marche ?", () => {
  it("replié, quatre lignes quand tout est ouvert", () => {
    const h = rendu({ trouver: true, carnet: true, transmettre: true });
    expect(h).toMatch(/^<details/);
    expect(h).not.toMatch(/<details[^>]* open/);
    expect(h).toContain("min-h-[48px]");
    expect(h.match(/<li/g)).toHaveLength(4);
    const t = texte(h);
    expect(t).toContain("Comment ça marche ?");
    expect(t).toContain("je cherche une entreprise et je vois si elle est libre.");
    expect(t).toContain("je note pour moi.");
    expect(t).toContain("je donne un contact à Axion-IA.com. Rien ne m'est réservé.");
    expect(t).toContain("je présente une entreprise, pour qu'elle me soit réservée.");
  });

  it("ne dit jamais que personne d'autre ne voit le carnet : l'équipe le voit dans deux cas", () => {
    expect(texte(rendu({ trouver: true, carnet: true, transmettre: true }))).not.toContain(
      "Personne d'autre",
    );
  });

  it("une ligne par geste ouvert ; « Déclarer » reste", () => {
    const h = rendu({ trouver: false, carnet: false, transmettre: false });
    expect(h.match(/<li/g)).toHaveLength(1);
    expect(texte(h)).toContain("Déclarer");
    expect(texte(h)).not.toMatch(/Trouver|Mon carnet|Transmettre/);
    expect(texte(rendu({ trouver: true, carnet: true, transmettre: false }))).not.toContain(
      "Transmettre",
    );
  });

  it("posé sur « Mes entreprises » et « Mon carnet »", async () => {
    const { readFileSync } = await import("node:fs");
    const vue = readFileSync(
      "src/app/apporteur/dossier/[id]/[jeton]/_v10/VueEntreprisesV10.tsx",
      "utf8",
    );
    expect(vue.match(/\{modeDEmploi\}/g)).toHaveLength(2);
    expect(vue).toContain("gesteTransmissionOuvert()");
  });
});
