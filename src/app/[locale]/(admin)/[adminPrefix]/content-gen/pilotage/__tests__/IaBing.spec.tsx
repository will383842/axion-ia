import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  construireBingSemaines,
  construireIndexNowJours,
  construirePanelIa,
  construireRobotsIa,
} from "@/server/seo-pilotage/lecture-unique/ia-bing";
import { BingBloc, IndexNowJoursBloc, PanelIaBloc, RobotsIaBloc } from "../_v2/IaBing";

const MAINTENANT = new Date("2026-12-07T10:00:00.000Z");
const d = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

describe("IaBing (rendu)", () => {
  it("robots d'IA : courbe SVG serveur, feu avec forme et mot, tableau", () => {
    const h = renderToStaticMarkup(
      <RobotsIaBloc
        donnees={construireRobotsIa(
          [
            { date: d("2026-12-06"), robot: "GPTBot", famille: "entrainement", nombre: 12 },
            { date: d("2026-12-05"), robot: "GPTBot", famille: "entrainement", nombre: 8 },
          ],
          MAINTENANT,
        )}
      />,
    );
    expect(h).toContain("<svg");
    expect(h).toContain("En règle");
    expect(h).toContain("GPTBot");
    expect(h).toContain("Apprentissage");
    expect(h).not.toContain("<script");
  });

  it("données illisibles : « Indisponible », jamais zéro", () => {
    for (const h of [
      renderToStaticMarkup(<RobotsIaBloc donnees={null} />),
      renderToStaticMarkup(<BingBloc donnees={null} />),
      renderToStaticMarkup(<IndexNowJoursBloc donnees={null} />),
    ]) {
      expect(h).toContain("Indisponible");
      expect(h).toContain("Ce n&#x27;est pas un zéro");
      expect(h).not.toContain("<svg");
    }
  });

  it("aucun relevé : « Pas encore de relevé », pas de feu vert", () => {
    const h = renderToStaticMarkup(
      <>
        <RobotsIaBloc donnees={construireRobotsIa([], MAINTENANT)} />
        <BingBloc donnees={construireBingSemaines([], MAINTENANT)} />
        <IndexNowJoursBloc donnees={construireIndexNowJours([], MAINTENANT)} />
      </>,
    );
    expect(h.match(/Pas encore de relevé/g)!.length).toBeGreaterThanOrEqual(3);
    expect(h).not.toContain("En règle");
  });

  it("relevé périmé : feu « Périmé »", () => {
    const h = renderToStaticMarkup(
      <RobotsIaBloc
        donnees={construireRobotsIa(
          [{ date: d("2026-11-20"), robot: "CCBot", famille: "entrainement", nombre: 3 }],
          MAINTENANT,
        )}
      />,
    );
    expect(h).toContain("Périmé");
  });

  it("Bing : deux séries et position indisponible sans affichage", () => {
    const h = renderToStaticMarkup(
      <BingBloc
        donnees={construireBingSemaines(
          [
            { semaine: d("2026-11-30"), page: "/a", clics: 3, impressions: 0, positionSum: 0 },
            { semaine: d("2026-11-23"), page: "/a", clics: 1, impressions: 9, positionSum: 18 },
          ],
          MAINTENANT,
        )}
      />,
    );
    expect(h).toContain("<svg");
    expect(h).toContain("indisponible");
  });

  it("IndexNow : un envoi non parti donne le feu « À surveiller »", () => {
    const h = renderToStaticMarkup(
      <IndexNowJoursBloc
        donnees={construireIndexNowJours(
          [
            { timestamp: new Date("2026-12-07T08:00:00Z"), level: "info" },
            { timestamp: new Date("2026-12-07T09:00:00Z"), level: "error" },
          ],
          MAINTENANT,
        )}
      />,
    );
    expect(h).toContain("1 envoi non parti");
    expect(h).toContain("▲");
  });
});

describe("PanelIaBloc (P-ia-5)", () => {
  const ligne = {
    date: d("2026-12-04"),
    version: "v1",
    moteur: "claude-web-search",
    presente: true,
    marqueCitee: true,
    faitsExacts: "vrai",
  };
  it("taux avec intervalle, moteur sans réponse « indisponible », « indicateur approché »", () => {
    const h = renderToStaticMarkup(
      <PanelIaBloc
        donnees={construirePanelIa([ligne, { ...ligne, presente: false }], MAINTENANT)}
      />,
    );
    expect(h).toContain("Indicateur approché");
    expect(h).toMatch(/50\s%\s\(entre \d+\s% et \d+\s%, 2 réponses\)/u);
    expect(h).toContain("indisponible");
    expect(h).not.toMatch(/(?<!\d)0\s%/u);
  });
  it("illisible ou vide : jamais un taux", () => {
    expect(renderToStaticMarkup(<PanelIaBloc donnees={null} />)).toContain("Indisponible");
    const vide = renderToStaticMarkup(<PanelIaBloc donnees={construirePanelIa([], MAINTENANT)} />);
    expect(vide).toContain("Pas encore de relevé");
    expect(vide).not.toContain("%");
  });
});
