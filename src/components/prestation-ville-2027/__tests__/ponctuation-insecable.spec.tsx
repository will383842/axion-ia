/**
 * Pages de ville : jamais un « : », un « ? » ou un « ! » seul en début de ligne. Tous les textes des cinq prestations
 * (sources, données de toutes les villes, page rendue) portent une espace insécable devant ces signes.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { textesDe } from "../../../../tests/unit/refonte/outils/garde-valeurs";
import { VILLES, getVille } from "@/content/villes";

import { CorpsPrestationVille2027 } from "../CorpsPrestationVille";
import { FAMILLES, type FamillePrestation } from "../contenu";
import { localReel } from "../donnees";

const FAMILLES_CLES = Object.keys(FAMILLES) as FamillePrestation[];
/** Espace ordinaire (ou retour à la ligne) devant le signe. */
const FAUTE = /[ \t\n][:?!]/;
const fautes = (textes: ReadonlyArray<string>) => textes.filter((t) => FAUTE.test(t));

describe("prestation × ville v2027 : espace insécable devant « : », « ? » et « ! »", () => {
  it("textes des cinq prestations, faits et questions de toutes les villes, pages rendues", () => {
    expect(FAMILLES_CLES).toHaveLength(5);
    const textes = FAMILLES_CLES.flatMap((k) => textesDe(FAMILLES[k]));
    expect(textes.filter((t) => /\u00a0[:?!]/.test(t)).length).toBeGreaterThan(20);
    expect(fautes(textes)).toEqual([]);

    const locaux = VILLES.flatMap((v) => textesDe(localReel(v, "audit")));
    expect(locaux.length).toBeGreaterThan(50);
    expect(fautes(locaux)).toEqual([]);
    // Le libellé du secteur reste seul dans la réponse : le découpage suit la même espace.
    for (const t of locaux.filter((x) => x.startsWith("Selon l’INSEE"))) {
      expect(t).not.toContain("(INSEE)");
    }

    for (const slug of ["lyon", "saint-james", "saint-pantaleon-de-larche"]) {
      const ville = getVille(slug)!;
      for (const famille of FAMILLES_CLES) {
        const html = renderToStaticMarkup(
          <CorpsPrestationVille2027 ville={ville} famille={famille} />,
        );
        const visibles = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, "").split(/<[^>]+>/);
        expect([slug, famille, fautes(visibles)]).toEqual([slug, famille, []]);
      }
    }
  });
});
