// G1 : arrivée avec `?declarer=`, le serveur rend la feuille « Déclarer » DÉJÀ ouverte. « Déclarer cette
// entreprise » est une action du serveur : Next change l'adresse sans recharger, le navigateur n'applique
// alors pas `:target`.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: vi.fn(), get: () => undefined }) }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => ({ id: ID, statut: "signe", restreint: false })),
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Pour: () => true,
}));

import { declarerDepuisAction } from "../declarer/actions";
import { FeuilleDeclaration } from "../entreprises/FeuilleDeclaration";

const contexte = { mode: "apporteur" as const, id: ID, jeton: "j", base: `/x/${ID}/j` };
const rendre = (ouverte: boolean) =>
  renderToStaticMarkup(
    <FeuilleDeclaration
      contexte={contexte}
      formulaire={<input name="siret" />}
      ouverte={ouverte}
    />,
  );
const conteneur = (html: string) => /<div id="declarer"[^>]*>/.exec(html)![0];
const fermer = (html: string) => /<a [^>]*>Fermer<\/a>/.exec(html)![0];

describe("feuille « Déclarer » rendue ouverte par le serveur", () => {
  it("ouverte : le panneau est dans la page sans `:target`, et « Fermer » ramène à la liste", () => {
    const html = rendre(true);
    expect(conteneur(html)).toContain("data-ouverte");
    expect(conteneur(html)).toContain("[&amp;_[popover]]:block");
    expect(fermer(html)).toContain(`href="/x/${ID}/j/entreprises"`);
    // Le lien porte `hidden` ; le conteneur le surclasse (visibilité vérifiée par Playwright).
    expect(conteneur(html)).toContain("[&amp;&gt;a]:inline-flex");
  });

  it("sans `?declarer=` : fermée, comme avant (l'ancre `#declarer` l'ouvre toujours)", () => {
    const html = rendre(false);
    expect(conteneur(html)).not.toContain("data-ouverte");
    expect(conteneur(html)).toContain("[&amp;:target_[popover]]:block");
    expect(conteneur(html)).not.toContain("[&amp;_[popover]]:block");
  });

  it("une saisie illisible mène aussi à la feuille ouverte", async () => {
    const fd = new FormData();
    fd.set("id", ID);
    fd.set("jeton", "j");
    fd.set("siret", "12");
    await expect(declarerDepuisAction(fd)).rejects.toThrow(
      /\/entreprises\?declarer=vide#declarer$/,
    );
  });
});
