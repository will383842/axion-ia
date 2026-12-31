/** Un plan sans date de lecture le dit ; le plan des vidéos explique son 404 voulu. */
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
  it("« pas lu », avec la raison pour le plan des vidéos", () => {
    const html = renderToStaticMarkup(
      <SitemapsSante
        donnees={{
          etat: "ok",
          sitemaps: [plan("https://exemple.test/sitemap-videos.xml")] as never,
        }}
      />,
    );
    expect(html).toContain("aucune vidéo");
    expect(html).not.toContain("indisponible");
  });
});
