import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/pilotage-concurrents", () => ({
  enregistrerConcurrentsSeo: async () => {},
}));

import {
  construireReponseGardee,
  lireConfigConcurrents,
} from "@/server/content-gen/seo/panel-geo/concurrents";
import { construireGeoConcurrents } from "@/server/seo-pilotage/lecture-unique/geo-concurrents";
import { GeoConcurrentsBloc } from "../_v2/GeoConcurrents";

const CONFIG = lireConfigConcurrents({
  actif: true,
  concurrents: [{ id: "alpha", nom: "Alpha Exemple", domaines: ["alpha.test"], alias: [] }],
});
const donnees = construireGeoConcurrents(
  [{ id: "alpha", nom: "Alpha Exemple" }],
  [
    construireReponseGardee({
      date: "2026-12-05",
      questionId: "Q1",
      moteur: "perplexity",
      question: "Quelle formation IA choisir ?",
      texte: "Alpha Exemple <script>x</script> et Axion-IA.",
      urls: ["https://alpha.test/a"],
      config: CONFIG,
    }),
  ],
  new Date("2026-12-08T10:00:00.000Z"),
);

describe("GeoConcurrentsBloc (rendu)", () => {
  it("tableau part de voix, réponse gardée échappée, formulaire pour un administrateur", () => {
    const h = renderToStaticMarkup(
      <GeoConcurrentsBloc
        donnees={donnees}
        saisie={{ actif: true, texte: "Alpha Exemple | alpha.test | " }}
        peutModifier
      />,
    );
    expect(h).toContain("Part de voix");
    expect(h).toContain("Alpha Exemple");
    expect(h).toContain("Perplexity");
    expect(h).toContain("&lt;script&gt;");
    expect(h).not.toContain("<script>x");
    expect(h).toContain("<textarea");
    expect(h).toContain("En règle");
    // La charte impose « Axion-IA.com » (jamais « Axion-IA » seul comme nom de marque affiché).
    expect(h).toContain("<strong>Axion-IA.com</strong>");
  });
  it("liste enregistrée mais éteinte : le message ne dit pas « aucune liste »", () => {
    const h = renderToStaticMarkup(
      <GeoConcurrentsBloc
        donnees={{ etat: "non_configure" }}
        saisie={{ actif: false, texte: "Alpha Exemple | alpha.test | " }}
        peutModifier
      />,
    );
    expect(h).toContain("collecte est éteinte");
    expect(h).not.toContain("Aucune liste de concurrents validée");
    const vide = renderToStaticMarkup(
      <GeoConcurrentsBloc
        donnees={{ etat: "non_configure" }}
        saisie={{ actif: false, texte: "" }}
        peutModifier
      />,
    );
    expect(vide).toContain("Aucune liste de concurrents validée");
  });
  it("non configuré : motif lisible, jamais de chiffre ; lecteur sans droit : pas de formulaire", () => {
    const h = renderToStaticMarkup(
      <GeoConcurrentsBloc donnees={{ etat: "non_configure" }} saisie={null} peutModifier={false} />,
    );
    expect(h).toContain("Non configuré");
    expect(h).not.toContain("<textarea");
    expect(h).toContain("réservée aux administrateurs");
    expect(h).not.toContain("%");
  });
  it("illisible : « Indisponible », jamais zéro ; mots bannis absents", () => {
    const h = renderToStaticMarkup(
      <GeoConcurrentsBloc donnees={null} saisie={null} peutModifier />,
    );
    expect(h).toContain("Ce n&#x27;est pas un zéro");
    const h2 = renderToStaticMarkup(
      <GeoConcurrentsBloc donnees={donnees} saisie={null} peutModifier />,
    );
    for (const mot of ["GSC", "HCU", "GEO", "Analytics"]) expect(h2).not.toContain(mot);
  });
});
