// Régime appel : la vue V10 de l'espace ne propose ni « J'ai parlé » ni « J'ai essayé » hors régime vide.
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
import { VueDemandesV10 } from "../VueDemandesV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const CONTEXTE: ContexteEspace = {
  mode: "apporteur",
  id: ID,
  jeton: "jeton-de-test",
  base: `/apporteur/dossier/${ID}/jeton-de-test`,
};
const MAINTENANT = new Date("2026-12-16T13:00:00Z");

const demande = (regime: string | null): DemandeEspace => ({
  id: "11111111-1111-4111-8111-111111111111",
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
    regime,
  },
  emailNonRemis: false,
  entreprise: "Atelier Démo",
  contactNom: "Camille",
  telephone: "0600000000",
  email: null,
  ville: null,
  message: null,
  rappelSouhaite: true,
});

const rendre = (d: DemandeEspace) =>
  renderToStaticMarkup(
    <VueDemandesV10
      dossier={{ id: ID, prenom: "Camille" } as never}
      demandes={[d]}
      maintenant={MAINTENANT}
      contexte={CONTEXTE}
      refus={null}
    />,
  ).replaceAll("&#x27;", "'");

describe("vue V10 : boutons « J'ai parlé » et « J'ai essayé » selon le régime", () => {
  it.each(["appel_v4", "regime_futur"])("régime %s : aucun des deux", (regime) => {
    const h = rendre(demande(regime));
    expect(h).not.toContain("J'ai parlé");
    expect(h).not.toContain("J'ai essayé");
  });
  it("régime vide : « J'ai parlé » reste proposé", () => {
    expect(rendre(demande(null))).toContain("J'ai parlé");
  });
});
