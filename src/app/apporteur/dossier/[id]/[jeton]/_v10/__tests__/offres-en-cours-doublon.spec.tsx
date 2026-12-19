// Lot A : un doublon (sans promesse client) n'est pas une offre à prendre. Il ne figure donc pas dans « Offres en cours ».
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));
vi.mock("../../demandes/actions", () => ({
  formulaireRappelPersonne: Object.assign(vi.fn(), { $$FORM_ACTION: () => ({ action: "/__r" }) }),
  formulaireEssaiPersonne: Object.assign(vi.fn(), { $$FORM_ACTION: () => ({ action: "/__e" }) }),
}));
vi.mock("../../demandes/garde-actions", () => ({
  formulaireGarde: Object.assign(vi.fn(), { $$FORM_ACTION: () => ({ action: "/__garde" }) }),
  formulaireRappelGarde: Object.assign(vi.fn(), { $$FORM_ACTION: () => ({ action: "/__rappel" }) }),
}));

import type { ContexteEspace } from "../../_vues/contexte";
import type { DemandeEspace } from "../../demandes/types";
import { TEXTES_GARDE } from "../../demandes/textes-garde";
import { VueDemandesV10 } from "../VueDemandesV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const CONTEXTE: ContexteEspace = {
  mode: "apporteur",
  id: ID,
  jeton: "jeton-de-test",
  base: `/apporteur/dossier/${ID}/jeton-de-test`,
};
const MAINTENANT = new Date("2026-12-16T13:00:00Z");
const LIMITE = new Date("2026-12-16T17:00:00Z");

const demande = (id: string, promesseClientAt: Date | null): DemandeEspace => ({
  id,
  creeAt: new Date("2026-12-16T09:05:00Z"),
  avecCoordonnees: true,
  ligne: {
    informe: "avec_coordonnees",
    creeAt: new Date("2026-12-16T09:05:00Z"),
    transmiseAt: new Date("2026-12-16T09:05:00Z"),
    fenetreRappelFinAt: new Date("2026-12-16T13:05:00Z"),
    rappelPersonneAt: null,
    repriseAt: null,
    repriseMotif: null,
    rappelAxionAt: null,
    rappelAxionIssue: null,
    relance1At: null,
    relance2At: null,
    relancesMotif: null,
    calendlyEventId: null,
    issue: "en_cours",
  },
  emailNonRemis: false,
  entreprise: "Atelier Démo",
  contactNom: null,
  telephone: null,
  email: null,
  ville: null,
  message: null,
  rappelSouhaite: false,
  regimeOffre: true,
  garde: {
    id,
    majAt: new Date(),
    regime: "garde_v3",
    gardeJusquAt: LIMITE,
    promesseClientAt,
    rappelPersonneAt: null,
    rappelPersonneIssue: null,
    repriseAt: null,
    repriseMotif: null,
    siren: "123456789",
  },
});

const rendre = (demandes: DemandeEspace[], refus?: { demandeId: string; code: string }) =>
  renderToStaticMarkup(
    <VueDemandesV10
      dossier={{ id: ID, prenom: "Camille" } as never}
      demandes={demandes}
      maintenant={MAINTENANT}
      contexte={CONTEXTE}
      refus={refus ?? null}
    />,
  ).replaceAll("&#x27;", "'");
const lignesOffresEnCours = (h: string) => h.match(/href="#demande-[^"]+"/g) ?? [];

describe("« Offres en cours » : un doublon n'y figure pas", () => {
  it("une offre et son doublon → une seule ligne, celle de l'offre", () => {
    const h = rendre([
      demande("offre-1", new Date("2026-12-16T18:00:00Z")),
      demande("double-1", null),
    ]);
    expect(lignesOffresEnCours(h)).toEqual(['href="#demande-offre-1"']);
  });

  it("un doublon seul → aucune section « Offres en cours »", () => {
    const h = rendre([demande("double-1", null)]);
    expect(lignesOffresEnCours(h)).toEqual([]);
    expect(h).not.toContain('id="a-faire"');
  });
});

describe("refus du serveur : la phrase s'affiche dans la carte de CETTE demande seulement", () => {
  it("deux demandes, refus « heure » sur la première : une seule occurrence, dans sa carte", () => {
    const h = rendre(
      [
        demande("offre-1", new Date("2026-12-16T18:00:00Z")),
        demande("offre-2", new Date("2026-12-16T18:00:00Z")),
      ],
      { demandeId: "offre-1", code: "heure" },
    );
    const phrase = TEXTES_GARDE.refusParCode.heure as string;
    expect(h.split(phrase)).toHaveLength(2);
    const [carte1, carte2] = h.split('id="demande-offre-2"') as [string, string];
    expect(carte1).toContain(phrase);
    expect(carte2).not.toContain(phrase);
  });
});

describe("régime garde sans lecture de la garde : aucun bouton historique", () => {
  it("regimeOffre: true sans garde → aucun formulaire « J'ai parlé » ni « J'ai essayé »", () => {
    const d = { ...demande("offre-1", null), garde: null };
    const h = rendre([d]);
    expect(h).not.toContain("J'ai parlé au client");
    expect(h).not.toContain("J'ai essayé");
    expect(h).not.toContain('name="demandeId" value="offre-1"');
  });

  it("demande reprise (régime historique) : « J'ai essayé » masqué, « J'ai parlé » reste", () => {
    const d = demande("hist-1", null);
    const h = rendre([
      {
        ...d,
        regimeOffre: false,
        garde: null,
        ligne: { ...d.ligne, repriseAt: new Date("2026-12-16T12:00:00Z") },
      },
    ]);
    expect(h).toContain("J'ai parlé au client");
    expect(h).not.toContain("J'ai essayé");
  });
});
