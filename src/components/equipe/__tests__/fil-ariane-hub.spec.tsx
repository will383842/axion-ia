/** Fil d'Ariane de la fiche : 3 niveaux sans hub, 4 avec le hub du type ; lien vers le hub à classe propre. */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { indexable } from "@/lib/equipe/__fixtures__/hub-type";
import { fichePublique } from "@/lib/equipe";
import { ficheDepuisMembre } from "@/lib/equipe/depuis-membre";

import { paletteDe } from "@/lib/equipe/palette";
import { FicheAvecPalette } from "../FicheAvecPalette";
import { ProfilCollaborateur } from "../ProfilCollaborateur";

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, unoptimized: _u, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));
vi.mock("react-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-dom")>()),
  preload: vi.fn(),
}));
vi.mock("@/components/reviews/BlocAvis", () => ({ BlocAvis: () => null }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children?: unknown }) => (
    <a href={`/fr${href}`} {...(props as object)}>
      {children as never}
    </a>
  ),
}));

function rendre(hub?: { href: string; libelle: string }, dirigeant = false) {
  const { fiche, contenu } = ficheDepuisMembre(indexable({ slug: "camille-lyon" }), {
    arriveeLe: new Date("2026-12-01"),
  });
  const fichePubliee = fichePublique(fiche);
  if (!fichePubliee) throw new Error("fiche refusée");
  const publique = dirigeant
    ? { ...fichePubliee, estDirigeantPrincipal: true as const }
    : fichePubliee;
  const racine = document.createElement("div");
  racine.innerHTML = renderToStaticMarkup(
    <FicheAvecPalette palette={paletteDe(null)}>
      <main>
        <ProfilCollaborateur
          fiche={publique}
          contenu={contenu}
          indexable
          filAriane
          {...(hub ? { hub } : {})}
        />
      </main>
    </FicheAvecPalette>,
  );
  return racine;
}

describe("fil d'Ariane de la fiche", () => {
  it("sans hub : 3 niveaux, pas de lien vers le hub", () => {
    const r = rendre();
    expect(r.querySelectorAll('nav[aria-label="Fil d\'Ariane"] li')).toHaveLength(3);
    expect(r.querySelector('[data-lien="hub-type"]')).toBeNull();
  });

  it("avec le hub : 4 niveaux, et un lien à classe propre (pas celle du fil)", () => {
    const r = rendre({ href: "/equipe/mise-en-relation", libelle: "Mise en relation" });
    const items = Array.from(r.querySelectorAll('nav[aria-label="Fil d\'Ariane"] li'));
    expect(items).toHaveLength(4);
    expect(items[2]?.textContent).toBe("Mise en relation");
    const lien = r.querySelector('[data-lien="hub-type"]');
    expect(lien?.className).toBe("lienhub");
  });

  it("dirigeant principal : jamais de 4e niveau ni de lien vers un hub, même si un hub est transmis", () => {
    const r = rendre({ href: "/equipe/mise-en-relation", libelle: "Mise en relation" }, true);
    expect(r.querySelector('[data-lien="hub-type"]')).toBeNull();
    expect(r.innerHTML).not.toContain("Mise en relation");
  });
});
