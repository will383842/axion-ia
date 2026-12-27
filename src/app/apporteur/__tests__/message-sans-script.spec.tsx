// N2 : le message sans JavaScript est branché (coquille + marque de la page « introuvable »).
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ inserer: undefined as undefined | (() => unknown) }));
vi.mock("server-only", () => ({}));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "police" }) }));
vi.mock("next/navigation", async (orig) => ({
  ...(await orig<typeof import("next/navigation")>()),
  useServerInsertedHTML: (f: () => unknown) => {
    h.inserer = f;
  },
}));

import { metadata } from "../dossier/[id]/[jeton]/not-found";
import ApporteurLayout from "../layout";
import { MessageSansScript, regleSansScript } from "../MessageSansScript";

describe("message sans JavaScript", () => {
  it("la coquille le pose AVANT la page", () => {
    const html = ApporteurLayout({ children: "page" }) as ReactElement<{ children: ReactElement }>;
    const corps = html.props.children as ReactElement<{ children: ReactNode }>;
    const enfants = Children.toArray(corps.props.children);
    const rang = enfants.findIndex((e) => isValidElement(e) && e.type === MessageSansScript);
    expect(rang).toBeGreaterThanOrEqual(0);
    expect(rang).toBeLessThan(enfants.indexOf("page"));
  });

  it("la page « introuvable » porte la marque que la règle cherche", () => {
    const [nom] = Object.keys(metadata.other);
    expect(regleSansScript("t", "x")).toContain(`meta[name="${nom}"]`);
  });

  it("écrit une seule fois par rendu, avec la langue du message", () => {
    renderToStaticMarkup(<MessageSansScript titre="Titre" texte="Texte" />);
    const premier = renderToStaticMarkup(h.inserer!() as ReactElement);
    expect(premier).toContain('<meta http-equiv="content-language" content="fr"/>');
    expect(premier).toContain("<style>");
    expect(h.inserer!()).toBeNull();
  });
});
