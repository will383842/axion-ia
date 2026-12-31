/** Le plan des vidéos sans date de lecture explique son 404 voulu ; les autres sont inchangés. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SitemapsSante } from "../_v2/Indexation";

const plan = (chemin: string) => ({
  chemin,
  erreurs: 0,
  avertissements: 0,
  enAttente: false,
  derniereLecture: null,
  derniereSoumission: null,
  contenus: [],
});

describe("plans envoyés à Google sans date de lecture", () => {
  it("« pas lu » avec la raison pour le plan des vidéos seulement", () => {
    const rendu = (chemin: string) =>
      renderToStaticMarkup(
        <SitemapsSante donnees={{ etat: "ok", sitemaps: [plan(chemin)] as never }} />,
      );
    expect(rendu("https://exemple.test/sitemap-videos.xml")).toContain("aucune vidéo");
    expect(rendu("https://exemple.test/sitemap-blog.xml")).not.toContain("aucune vidéo");
  });
});
