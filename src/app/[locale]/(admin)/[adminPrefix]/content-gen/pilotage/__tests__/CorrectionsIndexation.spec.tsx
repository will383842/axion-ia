import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/server/actions/content-gen/pilotage-corrections-indexation", () => ({
  validerCorrectionIndexation: vi.fn(),
  ecarterCorrectionIndexation: vi.fn(),
  remettreAuPlanIndexation: vi.fn(),
  annulerRedirectionIndexation: vi.fn(),
}));

import { CorrectionsIndexationVue } from "../_v2/CorrectionsIndexation";
import type { VueCorrections } from "@/server/seo-pilotage/propositions-motifs/lecture";

const vue: VueCorrections = {
  ouvertes: [
    {
      id: "c1",
      action: "laisser_404",
      motif: "introuvable_404",
      famille: "blog",
      chemin: "/fr/x",
      preuves: ["aucun successeur connu"],
      cibleProposee: null,
      sources: [],
      decision: true,
      priorite: 1,
    },
  ],
  aRevalider: ["/fr/revenue"],
  retirees: [{ chemin: "/fr/vieux", le: "2026-12-01T00:00:00Z" }],
};

describe("CorrectionsIndexationVue", () => {
  it("montre la proposition, la raison en français, la preuve et les deux boutons à un administrateur", () => {
    const h = renderToStaticMarkup(<CorrectionsIndexationVue donnees={vue} autorise />);
    expect(h).toContain("Corrections d&#x27;indexation proposées");
    expect(h).toContain("Introuvable (404)");
    expect(h).toContain("aucun successeur connu");
    expect(h).toContain("Décision");
    expect(h).toContain("correctionId");
    expect(h.match(/<summary/g)).toHaveLength(3);
    expect(h).toContain("Remettre au plan");
    expect(h).toContain("/fr/vieux");
    expect(h).toContain("/fr/revenue");
  });
  it("un éditeur ne voit aucun bouton", () => {
    const h = renderToStaticMarkup(<CorrectionsIndexationVue donnees={vue} autorise={false} />);
    expect(h).not.toContain("correctionId");
    expect(h).not.toContain("<summary");
  });
  it("illisible : « indisponible », jamais « aucune »", () => {
    const h = renderToStaticMarkup(<CorrectionsIndexationVue donnees={null} autorise />);
    expect(h).toContain("indisponible");
    expect(h).not.toContain("Aucune correction");
  });
  it("aucune proposition : état vide explicite", () => {
    const h = renderToStaticMarkup(
      <CorrectionsIndexationVue
        donnees={{ ouvertes: [], aRevalider: [], retirees: [] }}
        autorise
      />,
    );
    expect(h).toContain("Aucune correction proposée");
  });

  describe("redirections 301", () => {
    const avec = (redirections?: VueCorrections["redirections"]): VueCorrections => ({
      ...vue,
      ouvertes: [
        {
          ...vue.ouvertes[0]!,
          action: "redirection_301",
          chemin: "/fr/blog/a",
          cibleProposee: "/fr/blog/b",
        },
      ],
      ...(redirections !== undefined ? { redirections } : {}),
    });
    const rendre = (d: VueCorrections, autorise = true) =>
      renderToStaticMarkup(<CorrectionsIndexationVue donnees={d} autorise={autorise} />);
    const enPlace = [
      {
        id: "r1",
        source: "/fr/blog/x",
        cible: "/fr/blog/y",
        creeLe: "2026-12-24",
        fusion: false,
        mesure: null,
      },
    ];

    it("éteint : aucun aperçu, aucune promesse de redirection", () => {
      const h = rendre(avec());
      expect(h).toContain("Rien n&#x27;est modifié sur le site par ces boutons.");
      expect(h).not.toContain("Aperçu");
      expect(h).not.toContain("Rediriger /fr/blog/a");
    });
    it("allumé : aperçu, question précise, bouton d'annulation et mesure", () => {
      const h = rendre(avec(enPlace));
      expect(h).toContain("Aperçu");
      expect(h).toContain("Rediriger /fr/blog/a vers /fr/blog/b");
      expect(h).toContain('name="redirectionId" value="r1"');
      expect(h).toContain("pas encore mesurée");
      expect(rendre(avec([{ ...enPlace[0]!, mesure: { etat: "neutre", jour: 28 } }]))).toContain(
        "sans effet (J+28)",
      );
    });
    it("les dates s'écrivent jj/mm/aaaa, comme partout sur l'écran", () => {
      const h = rendre(avec(enPlace));
      expect(h).toContain("depuis le 24/12/2026");
      expect(h).toContain("retirée le 01/12/2026");
    });
    it("une fusion dit que l'annuler remet l'article en ligne", () => {
      const h = rendre(avec([{ ...enPlace[0]!, fusion: true }]));
      expect(h).toContain("article fusionné");
      expect(h).toContain("Annuler cette fusion ?");
      expect(rendre(avec(enPlace))).not.toContain("fusion");
    });
    it("un éditeur ne peut pas annuler ; illisible n'est pas un zéro", () => {
      expect(rendre(avec(enPlace), false)).not.toContain("redirectionId");
      expect(rendre(avec(null))).toContain("Redirections en place");
    });
  });
});
