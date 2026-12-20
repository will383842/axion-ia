import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { CAMILLE_V2 } from "@/lib/equipe/__fixtures__/camille-v2";
import type { FicheV2Fixture } from "@/lib/equipe/__fixtures__/camille-v2";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { fichePublique } from "@/lib/equipe";
import { ProfilCollaborateur } from "../ProfilCollaborateur";
import { BlocAxionProvisoire } from "../provisoire/BlocAxionProvisoire";

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));
vi.mock("react-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-dom")>()),
  preload: vi.fn(),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: unknown; children?: unknown }) => (
    <a href={typeof href === "string" ? href : JSON.stringify(href)} {...(props as object)}>
      {children as never}
    </a>
  ),
}));
vi.mock("@/components/reviews/BlocAvis", () => ({ BlocAvis: () => null }));

const D = new Date("2026-11-01T10:00:00Z");
const JETON = "1a2b3c4d" + "5".repeat(24);

function membre(f: FicheV2Fixture): MembrePublic {
  return {
    slug: `${f.prenom.toLowerCase()}-${f.ville.toLowerCase()}`,
    category: "apporteur",
    firstName: f.prenom,
    organizationName: null,
    jobTitle: f.jobTitle,
    headline: null,
    bioMd: f.bioMd,
    skills: [],
    languages: [...f.languages],
    categoryAnswers: f.categoryAnswers,
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: f.ville.toLowerCase(),
    afficherVille: true,
    departmentCode: f.departementCode,
    locationLabel: f.ville,
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "reelle",
    photoUrl256: `/api/equipe/photo/${JETON}/256`,
    photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
    photoAlt: "x",
    photoConsentAt: D,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
  };
}

function hrefs(c: HTMLElement): string[] {
  return Array.from(c.querySelectorAll("a")).map((a) => a.getAttribute("href") ?? "");
}

const DIRECT = /^(\/fr)?\/(appel|contact)(\/|\?|#|$)/;

describe("page d'un collaborateur : l'entreprise n'écrit qu'à lui", () => {
  for (const contactPage of [false, true]) {
    it(`aucun lien /appel ni /contact, un seul bouton « Écrire à Camille » (page de contact ${contactPage ? "allumée" : "éteinte"})`, () => {
      const { fiche, contenu } = ficheDepuisMembre(membre(CAMILLE_V2), {
        arriveeLe: new Date("2026-12-14T10:00:00Z"),
      });
      const publique = fichePublique(fiche);
      if (!publique) throw new Error("fiche refusée");
      const { container } = render(
        <ProfilCollaborateur fiche={publique} contenu={contenu} contactPage={contactPage} />,
      );
      // Page de contact éteinte : le bouton mène au formulaire du site, rattaché à la page de la personne
      // (jamais à une page qui répondrait 404) ; allumée : aucun lien direct.
      const attendu = contactPage
        ? `/equipe/${publique.slug}/contact`
        : `/contact?depuis=equipe-${publique.slug}`;
      expect(hrefs(container).filter((h) => DIRECT.test(h) && h !== attendu)).toEqual([]);
      expect(container.textContent).not.toContain("Réserver un appel");
      expect(container.textContent).not.toContain("Écrire à Axion-IA.com");
      const boutons = container.querySelectorAll('a[data-cta$="-contact"]');
      expect(boutons.length).toBeGreaterThan(0);
      for (const b of Array.from(boutons)) {
        expect(b.getAttribute("href")).toBe(attendu);
      }
      expect(container.querySelector('a[data-cta$="-appel"]')).toBeNull();
    });
  }

  it("page provisoire : les offres sont du texte, sans lien", () => {
    const { container } = render(<BlocAxionProvisoire />);
    expect(container.querySelectorAll("a")).toHaveLength(0);
    expect(container.textContent).not.toContain("Découvrir la Journée IA");
  });
});
