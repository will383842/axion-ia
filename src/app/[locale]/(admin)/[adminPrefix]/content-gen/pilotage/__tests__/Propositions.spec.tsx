import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/pilotage-corrections-indexation", () => ({
  validerCorrectionIndexation: vi.fn(),
  ecarterCorrectionIndexation: vi.fn(),
}));
vi.mock("@/server/actions/content-gen/pilotage-explorees", () => ({
  arreterEssaiExplorees: vi.fn(),
  demarrerEssaiExplorees: vi.fn(),
  ecarterExploree: vi.fn(),
  fusionnerExploree: vi.fn(),
  marquerExploreeEnrichie: vi.fn(),
  reecrireExploree: vi.fn(),
}));
vi.mock("@/server/actions/content-gen/pilotage-decider", () => ({
  validerPropositionSeo: async () => {},
  refuserPropositionSeo: async () => {},
  annulerEnMesureSeo: async () => {},
}));
vi.mock("@/server/actions/content-gen/pilotage-concurrents", () => ({
  enregistrerConcurrentsSeo: async () => {},
}));
vi.mock("@/server/actions/content-gen/pilotage-ia-generative", () => ({
  deposerIaGenerative: async () => {},
}));
vi.mock("@/server/actions/content-gen/pilotage-lecture-mensuelle", () => ({
  deposerLectureMensuelleSeo: async () => {},
}));

vi.mock("@/server/actions/content-gen/pilotage-maj-articles", () => ({
  validerMajArticle: async () => {},
  refuserMajArticle: async () => {},
}));

import type { ModeleActif } from "@/server/seo-pilotage/ecran/modele";
import { EnMesure } from "../_v2/EnMesure";
vi.mock("@/server/actions/content-gen/marquer-alerte-seo", () => ({
  marquerAlerteSeoAction: async () => ({ ok: true, fausses: 0 }),
}));
vi.mock("@/server/actions/content-gen/indexnow-ping", () => ({
  pingIndexNowAction: async () => ({ ok: true, status: 200, message: "", urlsPinged: 0 }),
}));
// Composants asynchrones (lecture base/Redis) : remplacés par des coquilles pour le rendu statique.
vi.mock("../_v2/ImportGsc", () => ({ ImportGsc: () => <p>import-gsc</p> }));
vi.mock("../_v2/EquipeSeo", () => ({ EquipeSeo: () => <p>rapports-equipe</p> }));
vi.mock("../_v2/MoteursIa", () => ({ MoteursIa: () => <p>note-de-citabilite</p> }));
vi.mock("../_v2/VisitesIA", () => ({ VisitesIA: () => <p>visites-ia</p> }));
import { Propositions } from "../_v2/Propositions";
import { ONGLETS, resoudreOnglet } from "../_v2/PilotageV2";

describe("onglets Propositions et En mesure", () => {
  it("les deux anciens onglets sont portés par l'onglet « Équipe »", () => {
    expect(ONGLETS.map((o) => o.cle)).toContain("equipe");
    expect(resoudreOnglet("propositions")).toBe("equipe");
    expect(resoudreOnglet("en_mesure")).toBe("equipe");
  });

  it("aucune proposition : état vide clair", () => {
    expect(renderToStaticMarkup(<Propositions lignes={[]} />)).toContain(
      "Aucune proposition pour l&#x27;instant",
    );
  });

  it("données illisibles : « indisponible », pas un état vide", () => {
    const h = renderToStaticMarkup(<Propositions lignes={null} />);
    expect(h).toContain("indisponible");
    expect(h).not.toContain("Aucune proposition");
  });

  it("une proposition : ancien texte, texte proposé, raison, boutons Valider et Refuser", () => {
    const h = renderToStaticMarkup(
      <Propositions
        lignes={[
          {
            id: "p1",
            page: "/fr/blog/x",
            champ: "metaTitle",
            ancien: "Ancien titre",
            propose: "Titre proposé",
            raison: "Peu de clics",
            proposeeLe: "2026-12-01",
          },
        ]}
      />,
    );
    for (const t of [
      "/fr/blog/x",
      "Ancien titre",
      "Titre proposé",
      "Peu de clics",
      "Valider",
      "Refuser",
    ])
      expect(h).toContain(t);
    expect(h).toContain('value="p1"');
    expect(h).not.toMatch(/blue/i);
  });

  it("En mesure : aucune modification = état vide", () => {
    expect(renderToStaticMarkup(<EnMesure lignes={[]} />)).toContain(
      "Aucune modification en mesure",
    );
  });

  it("En mesure : date, échéance et bouton Annuler", () => {
    const h = renderToStaticMarkup(
      <EnMesure
        lignes={[
          {
            id: "m1",
            titre: null,
            page: "/fr/blog/x",
            champ: "metaDescription",
            etat: "appliquee",
            appliqueeLe: "2026-12-01",
            echeance: "2026-12-29",
            annulable: true,
            recette: null,
            verdict: null,
          },
        ]}
      />,
    );
    for (const t of ["01/12/2026", "29/12/2026", "Annuler"]) expect(h).toContain(t);
  });

  it("En mesure : la recette réellement écrite a un libellé, sans « Annuler » si non annulable", () => {
    const h = renderToStaticMarkup(
      <EnMesure
        lignes={[
          {
            id: "m2",
            titre: null,
            page: "/fr/blog/y",
            champ: "metaDescription",
            etat: "mesuree",
            appliqueeLe: "2026-12-01",
            echeance: "2026-12-29",
            annulable: false,
            recette: "titre_meta",
            verdict: "perturbe",
          },
        ]}
      />,
    );
    expect(h).toContain("Réécriture du titre ou de la description");
    expect(h).not.toContain("titre_meta");
    expect(h).not.toContain(">perturbe<");
    expect(h).not.toContain("Annuler");
  });
});

describe("PilotageV2 : onglets de décision", () => {
  it("onglet Propositions : état vide et message de résultat connu", async () => {
    const { PilotageV2 } = await import("../_v2/PilotageV2");
    const modele: ModeleActif = {
      etat: "actif",
      mode: "proposition",
      source: { etat: "disponible", donneesJusquAu: null, explication: "" },
      donneesJusquAu: null,
      fenetreCouranteComplete: true,
      comparaisonPossible: true,
      vue: [],
      pages: [],
      requetes: [],
      opportunites: [],
      imports: [],
    };
    const h = renderToStaticMarkup(
      <PilotageV2
        modele={modele}
        decisions={{ propositions: [], enMesure: [] }}
        resultat="verrou"
        adminPrefix="admin"
        onglet="propositions"
      />,
    );
    expect(h).toContain("Aucune proposition pour l&#x27;instant");
    expect(h).toContain("déjà été modifiée");
    const inconnu = renderToStaticMarkup(
      <PilotageV2 modele={modele} resultat="<script>" adminPrefix="admin" onglet="en_mesure" />,
    );
    expect(inconnu).not.toContain("script");
    expect(inconnu).toContain("indisponible");
  });
});
