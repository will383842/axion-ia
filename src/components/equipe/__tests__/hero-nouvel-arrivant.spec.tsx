import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { CAMILLE_V2 } from "@/lib/equipe/__fixtures__/camille-v2";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { fichePublique } from "@/lib/equipe";
import { HeroCollaborateur } from "../HeroCollaborateur";

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img data-priority={String(Boolean(priority))} {...(props as object)} />
  ),
}));
vi.mock("react-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-dom")>()),
  preload: vi.fn(),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...props }: { href: string; children?: unknown }) => (
    <a href={href} {...(props as object)}>
      {children as never}
    </a>
  ),
}));

const MENTION = "Vient de rejoindre Axion-IA.com";
const D = new Date("2026-11-01T10:00:00Z");

function membre(version: "v1" | "v2"): MembrePublic {
  const f = CAMILLE_V2;
  return {
    slug: "camille-lyon",
    category: "apporteur",
    firstName: f.prenom,
    organizationName: null,
    jobTitle: f.jobTitle,
    headline: null,
    bioMd: f.bioMd,
    skills: [],
    languages: [...f.languages],
    categoryAnswers: f.categoryAnswers,
    questionnaireVersion: version,
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: "lyon",
    afficherVille: true,
    departmentCode: f.departementCode,
    locationLabel: f.ville,
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "avatar",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
  };
}

function rendre(version: "v1" | "v2", nouvelArrivant: boolean) {
  const { fiche, contenu } = ficheDepuisMembre(membre(version));
  const publique = fichePublique(fiche);
  if (!publique) throw new Error("fiche refusée");
  return render(
    <HeroCollaborateur
      fiche={nouvelArrivant ? { ...publique, nouvelArrivant: true } : publique}
      contenu={contenu}
    />,
  );
}

describe("page de la personne : « Vient de rejoindre Axion-IA.com »", () => {
  for (const version of ["v2", "v1"] as const) {
    it(`fiche ${version === "v2" ? "complète" : "courte"} : mention et point à anneau pour un nouvel arrivant`, () => {
      const { container } = rendre(version, true);
      const m = container.querySelector('[data-nouvel-arrivant="true"]');
      expect(m?.textContent).toBe(MENTION);
      // Le point est décoratif : le texte porte l'information.
      expect(m?.querySelector('[aria-hidden="true"]')).not.toBeNull();
      expect(container.querySelectorAll("h1")).toHaveLength(1);
    });

    it(`fiche ${version === "v2" ? "complète" : "courte"} : rien sans le booléen`, () => {
      const { container } = rendre(version, false);
      expect(container.querySelector("[data-nouvel-arrivant]")).toBeNull();
      expect(container.textContent).not.toContain(MENTION);
    });
  }
});
