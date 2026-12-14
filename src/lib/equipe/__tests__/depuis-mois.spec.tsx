import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: unknown }) => (
    <a href={typeof href === "string" ? href : "#"}>{children as never}</a>
  ),
}));
import { moisArrivee, roleApporteur } from "../depuis-mois";
import { renderToStaticMarkup } from "react-dom/server";
import { buildPersonCollaborateurJsonLd } from "@/lib/seo/collaborateur-jsonld";
import { ficheDepuisMembre, type MembrePublic } from "../depuis-membre";
import { fichePublique } from "..";
import { CAMILLE_V2 } from "../__fixtures__/camille-v2";
import { RepereCollaborateur } from "@/components/equipe/RepereCollaborateur";
import { SectionsPersonneA } from "@/components/equipe/SectionsPersonneA";

describe("moisArrivee", () => {
  it("mois en lettres françaises et année, jamais le jour", () => {
    const m = moisArrivee(new Date("2026-12-14T10:00:00Z"));
    expect(m).toEqual({ iso: "2026-12", libelle: "décembre 2026", annee: 2026 });
    expect(m?.libelle).not.toMatch(/\b14\b/);
  });
  it("accents et mois à un chiffre", () => {
    expect(moisArrivee(new Date("2027-02-10T10:00:00Z"))?.libelle).toBe("février 2027");
    expect(moisArrivee(new Date("2027-08-10T10:00:00Z"))?.iso).toBe("2027-08");
  });
  it("le fuseau de Paris décide du mois", () => {
    expect(moisArrivee(new Date("2026-12-31T23:30:00Z"))?.iso).toBe("2027-01");
  });
  it("sans date : rien", () => {
    expect(moisArrivee(null)).toBeNull();
    expect(moisArrivee(undefined)).toBeNull();
    expect(moisArrivee(new Date("n'importe quoi"))).toBeNull();
  });
  it("accord du rôle", () => {
    expect(roleApporteur("f")).toBe("Apporteuse d'affaires");
    expect(roleApporteur("m")).toBe("Apporteur d'affaires");
    expect(roleApporteur("n")).toBe("Apporteur d'affaires");
  });
});

const D = new Date("2026-11-01T10:00:00Z");
function membre(): MembrePublic {
  return {
    slug: "camille",
    category: "apporteur",
    firstName: "Camille",
    organizationName: null,
    jobTitle: CAMILLE_V2.jobTitle,
    headline: null,
    bioMd: CAMILLE_V2.bioMd,
    skills: [],
    languages: ["Anglais"],
    categoryAnswers: CAMILLE_V2.categoryAnswers,
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: "lyon",
    afficherVille: true,
    departmentCode: "69",
    locationLabel: "Lyon",
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "avatar",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
    linkedinConsentAt: D,
    publishedAt: D,
    updatedAt: D,
  } as MembrePublic;
}
function fiche(avec: boolean) {
  const mois = moisArrivee(new Date("2026-12-14T10:00:00Z"))!;
  const { fiche: f, contenu } = ficheDepuisMembre(membre(), {
    ...(avec ? { anneeArrivee: mois.annee, arriveeMois: mois } : {}),
  });
  return { publique: fichePublique(f)!, contenu };
}

describe("fiche d'un apporteur contresigné", () => {
  it("JSON-LD : OrganizationRole, startDate AAAA-MM, roleName", () => {
    const { publique, contenu } = fiche(true);
    const p = buildPersonCollaborateurJsonLd(publique, contenu) as Record<string, unknown>;
    const role = p["memberOf"] as Record<string, unknown>;
    expect(role["@type"]).toBe("OrganizationRole");
    expect(role["startDate"]).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
    expect(role["startDate"]).toBe("2026-12");
    expect(String(role["roleName"])).toMatch(/^Apporteu(r|se) d'affaires$/);
    expect(role["memberOf"]).toEqual({ "@id": expect.stringContaining("#organization") });
    expect(p).not.toHaveProperty("worksFor");
  });
  it("sans contresignature : memberOf reste l'organisation, aucune date", () => {
    const { publique, contenu } = fiche(false);
    const p = buildPersonCollaborateurJsonLd(publique, contenu) as Record<string, unknown>;
    expect(p["memberOf"]).toEqual({ "@id": expect.stringContaining("#organization") });
    expect(JSON.stringify(p)).not.toContain("startDate");
  });
  it("HTML : mois et année, jamais le jour ; pastille du haut de fiche", () => {
    const { contenu } = fiche(true);
    const v2 = contenu.v2!;
    const repere = renderToStaticMarkup(
      <RepereCollaborateur v2={v2} accord="f" anneeReference={2026} />,
    );
    const texte = repere.replace(/<[^>]+>/g, "");
    expect(texte).toContain("Avec Axion-IA.com depuis");
    expect(texte).toContain("décembre 2026");
    const parcours = renderToStaticMarkup(
      <SectionsPersonneA personne={{ prenom: "Camille", accord: "f" } as never} v2={v2} />,
    );
    expect(parcours.replace(/<[^>]+>/g, "")).toContain("depuis décembre 2026");
    expect(parcours).toContain('dateTime="2026-12"');
    for (const html of [repere, parcours]) expect(html).not.toMatch(/14 décembre|2026-12-\d\d/);
  });
  it("sans contresignature : aucune mention", () => {
    const { contenu } = fiche(false);
    const repere = renderToStaticMarkup(
      <RepereCollaborateur v2={contenu.v2!} accord="f" anneeReference={2026} />,
    );
    expect(repere).not.toContain("depuis");
  });
});
