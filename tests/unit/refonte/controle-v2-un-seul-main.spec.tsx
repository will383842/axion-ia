/**
 * Contrôle visuel V2 (21/12/2026) : le layout du site porte déjà un `<main id="main">`, donc le gabarit des pages
 * de données ne doit pas en ajouter un second ; le questionnaire client n'a pas ce layout, sa coquille 2027 doit
 * en porter un (et un seul), sans doubler l'id `contenu` que le châssis pose déjà. Le test REND les composants.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: vi.fn(async () => true),
  avecApercu: (_id: string, m: unknown) => m,
}));

import { Coquille2027 } from "@/app/questionnaire/[id]/[jeton]/_v2027/Coquille2027";
import { PageDonnees2027 } from "@/components/pages-2027/donnees/GabaritDonnees";

const compte = (html: string, motif: RegExp) => html.match(motif)?.length ?? 0;

describe("contrôle V2 : un seul <main> et un seul id=contenu par page", () => {
  it("le gabarit des pages de données ne rend aucun <main> et un seul id=contenu", () => {
    const html = renderToStaticMarkup(<PageDonnees2027 cle="mes-donnees">x</PageDonnees2027>);
    expect(compte(html, /<main[\s>]/g)).toBe(0);
    expect(compte(html, /\sid="contenu"/g)).toBe(1);
  });
  it("la coquille du questionnaire rend exactement un <main> et un seul id=contenu", () => {
    const html = renderToStaticMarkup(<Coquille2027>x</Coquille2027>);
    expect(compte(html, /<main[\s>]/g)).toBe(1);
    expect(compte(html, /\sid="contenu"/g)).toBe(1);
  });
});
