import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import type { FichePublique } from "@/lib/equipe";

// `@/i18n/navigation` reste le vrai module (il appelle `createNavigation`). Seul `next-intl/navigation`, que
// vitest ne sait pas charger ici (import ESM de `next/navigation` sans extension), est remplacé par un `Link`
// qui fait ce que fait le vrai : ajouter la langue active devant toute adresse reçue, déjà préfixée ou non.
vi.mock("next-intl/navigation", () => {
  const Link = ({ href, children, ...rest }: { href: string; children?: React.ReactNode }) => (
    <a href={`/fr${href === "/" ? "" : href}`} {...rest}>
      {children}
    </a>
  );
  const rien = () => undefined;
  return {
    createNavigation: () => ({
      Link,
      redirect: rien,
      usePathname: () => "/",
      useRouter: () => ({ push: rien, replace: rien }),
      getPathname: () => "/",
    }),
  };
});

import { CartePersonne, SectionRejoindre } from "../SectionsHub";

const fiche: FichePublique = {
  slug: "alice",
  categorie: "developpeur",
  estDirigeantPrincipal: false,
  accord: "n",
  fonction: "",
  reponseQui: "",
  afficherSurCarte: true,
  nom: "Alice",
  initiales: "A",
};

function rendre(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="fr" messages={{}}>
      {ui}
    </NextIntlClientProvider>,
  );
}

describe("Hub équipe — liens sans second préfixe de langue", () => {
  it("carte : le href vers la fiche est celui reçu", () => {
    const { container } = rendre(<CartePersonne fiche={fiche} href="/fr/equipe/alice" />);
    expect(container.querySelector("a.voir")?.getAttribute("href")).toBe("/fr/equipe/alice");
    expect(container.innerHTML).not.toContain("/fr/fr/");
  });

  it("carte : contrat — le href est rendu tel quel, jamais préfixé ni modifié", () => {
    for (const href of ["/fr/equipe/alice", "/equipe/alice", "/fr/equipe/alice?x=1#haut"]) {
      const { container } = rendre(<CartePersonne fiche={fiche} href={href} />);
      expect(container.querySelector("a.voir")?.getAttribute("href")).toBe(href);
    }
  });

  it("« Rejoindre » reçoit une adresse déjà préfixée : pas de /fr/fr/", () => {
    const { container } = rendre(
      <SectionRejoindre
        titre="Rejoindre l’équipe"
        motAccent="équipe"
        texte="t"
        lien="Rejoindre l'équipe Axion-IA.com"
        href="/fr/devenir-commercial-ia"
        lienSecondaire={{ href: "/fr/carrieres", libelle: "Carrières" }}
      />,
    );
    expect(container.querySelector("a.btn")?.getAttribute("href")).toBe(
      "/fr/devenir-commercial-ia",
    );
    expect(container.querySelector("a.lien-carrieres")?.getAttribute("href")).toBe("/fr/carrieres");
    expect(container.innerHTML).not.toContain("/fr/fr/");
  });

  it("« Rejoindre » reçoit une adresse sans langue : une seule langue ajoutée", () => {
    const { container } = rendre(
      <SectionRejoindre
        titre="Rejoindre l’équipe"
        motAccent="équipe"
        texte="t"
        lien="Rejoindre l'équipe Axion-IA.com"
        href="/devenir-commercial-ia"
      />,
    );
    expect(container.querySelector("a.btn")?.getAttribute("href")).toBe(
      "/fr/devenir-commercial-ia",
    );
  });
});
