import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CAMILLE_V2 } from "@/lib/equipe/__fixtures__/camille-v2";
import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";
import { fichePublique } from "@/lib/equipe";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { paletteDe } from "@/lib/equipe/palette";
// eslint-disable-next-line no-restricted-imports -- rendu serveur de la page, pour comparer le dossier
import { FicheAvecPalette } from "@/components/equipe/FicheAvecPalette";
// eslint-disable-next-line no-restricted-imports -- idem
import { ProfilCollaborateur } from "@/components/equipe/ProfilCollaborateur";
import {
  construireDossierPage,
  dossierPourModeles,
  empreinteDe,
  serialiserStable,
} from "../dossier";
import { contientEmailOuTelephone, contientNumeroEntreprise, gardesLegales } from "../gardes";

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
  Link: ({ href, children, ...props }: { href: unknown; children?: unknown }) => (
    <a href={typeof href === "string" ? `/fr${href}` : "/fr"} {...(props as object)}>
      {children as never}
    </a>
  ),
}));

const D = new Date("2026-11-20T10:00:00Z");
const JETON = "1a2b3c4d" + "5".repeat(24);
const ID = "22222222-2222-4222-8222-222222222222";

function ligne(sur: Record<string, unknown> = {}) {
  return {
    id: ID,
    status: "a_valider",
    slug: "camille-lyon",
    category: "apporteur",
    firstName: CAMILLE_V2.prenom,
    organizationName: null,
    jobTitle: CAMILLE_V2.jobTitle,
    headline: null,
    bioMd: CAMILLE_V2.bioMd,
    skills: [],
    languages: [],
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
    photoKind: "reelle",
    photoUrl256: `/api/equipe/photo/${JETON}/256`,
    photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
    photoAlt: "x",
    photoConsentAt: D,
    linkedinConsentAt: null,
    publishedAt: null,
    updatedAt: D,
    apporteurReseauId: "11111111-1111-4111-8111-111111111111",
    photoValideeAt: D,
    publicationConsentAt: D,
    publicationConsentVersion: TEAM_CONSENT_VERSIONS.publication.apporteurV2.version,
    withdrawnAt: null,
    erasureRequestedAt: null,
    ...sur,
  };
}

function faux(
  l = ligne(),
  textes: Array<{ section: string; texte: string; version?: string }> = [],
  refus: { annuleAt: Date | null } | null = null,
) {
  return {
    teamMember: { findUnique: vi.fn(async () => l) },
    teamMemberTexte: {
      findMany: vi.fn(async () =>
        textes.map((t, i) => ({
          section: t.section,
          texte: t.texte,
          version: t.version ?? "amelioree",
          statut: "en_vigueur",
          changeLeFond: false,
          creeLe: new Date(D.getTime() + i),
        })),
      ),
    },
    teamPageRefus: { findUnique: vi.fn(async () => refus) },
    apporteurReseau: { findUnique: vi.fn(async () => null) },
  };
}

describe("dossier d'une page", () => {
  it("3 · même H1, même méta, même alt que le rendu serveur de la page", async () => {
    const l = ligne();
    const r = await construireDossierPage(ID, faux(l) as never);
    expect(r).not.toBeNull();
    const { fiche, contenu } = ficheDepuisMembre(l as unknown as MembrePublic);
    const publique = fichePublique(fiche)!;
    const racine = document.createElement("div");
    racine.innerHTML = renderToStaticMarkup(
      <FicheAvecPalette palette={paletteDe(l.categoryAnswers)}>
        <main>
          <ProfilCollaborateur fiche={publique} contenu={contenu} indexable />
        </main>
      </FicheAvecPalette>,
    );
    const h1 = racine.querySelector("h1")?.textContent?.replace(/\s+/g, " ").trim();
    expect(r!.dossier.h1).toBe(h1);
    expect(r!.dossier.meta).toBe(contenu.metaDescription);
    expect(r!.dossier.titre).toBe(contenu.titreSeo);
    const alt = racine.querySelector("img[alt]")?.getAttribute("alt");
    expect(r!.dossier.photo.alt).toBe(alt);
    expect(r!.dossier.photo.legende).toBe(alt);
    // Les titres de la page (H2) sont les mêmes, dans le même ordre.
    const h2 = Array.from(racine.querySelectorAll("h2")).map((h) =>
      (h.textContent ?? "").replace(/\s+/g, " ").trim(),
    );
    const mien = r!.dossier.titres.filter((t) => t.niveau === 2).map((t) => t.texte);
    expect(mien.filter((t) => h2.includes(t)).length).toBe(mien.length);
  });

  it("4 · deux appels ⇒ même empreinte ; un texte en vigueur changé ⇒ empreinte différente", async () => {
    const a = await construireDossierPage(ID, faux() as never);
    const b = await construireDossierPage(ID, faux() as never);
    expect(a!.empreinte).toBe(b!.empreinte);
    expect(a!.empreinte).toBe(empreinteDe(a!.dossier));
    const c = await construireDossierPage(
      ID,
      faux(ligne(), [
        {
          section: "chemin_ia",
          texte: "Un autre chemin vers l'IA, écrit autrement par la personne.",
        },
      ]) as never,
    );
    expect(c!.empreinte).not.toBe(a!.empreinte);
    const d = await construireDossierPage(ID, faux() as never, {
      surcharges: { chemin_ia: "Une proposition de reprise de la section." },
    });
    expect(d!.empreinte).not.toBe(a!.empreinte);
    expect(d!.dossier.sections["chemin_ia"]).toBe("Une proposition de reprise de la section.");
  });

  it("la photo ou le réglage d'affichage de la ville change l'empreinte", async () => {
    const a = await construireDossierPage(ID, faux() as never);
    const sansVille = await construireDossierPage(
      ID,
      faux(ligne({ afficherVille: false })) as never,
    );
    expect(sansVille!.empreinte).not.toBe(a!.empreinte);
    const sansPhoto = await construireDossierPage(
      ID,
      faux(ligne({ photoKind: "avatar", photoConsentAt: null })) as never,
    );
    expect(sansPhoto!.empreinte).not.toBe(a!.empreinte);
  });

  it("5 · le dossier envoyé aux modèles ne contient ni e-mail, ni téléphone, ni identifiant, ni chemin de photo privée", async () => {
    const l = ligne({
      categoryAnswers: {
        ...CAMILLE_V2.categoryAnswers,
        categorie: {
          ...CAMILLE_V2.categoryAnswers.categorie,
          chemin_ia:
            "Écrivez à camille@example.test ou au 06 12 34 56 78, ou sur https://exemple.test/moi, j'ai découvert l'IA en 2025.",
        },
      },
    });
    const r = await construireDossierPage(ID, faux(l) as never);
    const json = JSON.stringify(dossierPourModeles(r!.dossier));
    expect(json).not.toMatch(/@/);
    expect(json).not.toMatch(/06 12 34 56 78/);
    expect(json).not.toMatch(/https?:\/\//);
    expect(json).not.toContain(ID);
    expect(json).not.toContain(l.apporteurReseauId);
    expect(json).not.toContain(JETON);
    expect(json).not.toContain("/api/equipe/photo");
    expect(json).toContain("[retiré]");
    // Le dossier complet (hors modèles) ne porte pas non plus l'identifiant ni le chemin privé.
    const complet = serialiserStable(r!.dossier);
    expect(complet).not.toContain(ID);
    expect(complet).not.toContain(JETON);
  });

  it("le dossier alimente l'étage 0 : une page propre passe, un refus actif la bloque", async () => {
    const ok = await construireDossierPage(ID, faux() as never);
    expect(gardesLegales(ok!.etatGardes)).toEqual({ ok: true });
    const refus = await construireDossierPage(ID, faux(ligne(), [], { annuleAt: null }) as never);
    expect(gardesLegales(refus!.etatGardes)).toEqual({ ok: false, codes: ["refus_page"] });
    const annule = await construireDossierPage(
      ID,
      faux(ligne(), [], { annuleAt: new Date() }) as never,
    );
    expect(gardesLegales(annule!.etatGardes)).toEqual({ ok: true });
  });

  it("fiche absente ⇒ null ; table des textes absente (P2021) ⇒ réponses brutes, sans exception", async () => {
    const d = faux();
    d.teamMember.findUnique = vi.fn(async () => null as never);
    expect(await construireDossierPage(ID, d as never)).toBeNull();
    const e = faux();
    e.teamMemberTexte.findMany = vi.fn(async () => {
      throw Object.assign(new Error("absente"), { code: "P2021" });
    });
    const r = await construireDossierPage(ID, e as never);
    expect(r).not.toBeNull();
    expect(r!.dossier.sections["chemin_ia"]).toContain("En 2025");
  });

  it("le dossier porte les secteurs exacts, le lieu et les mesures", async () => {
    const r = await construireDossierPage(ID, faux() as never);
    expect(r!.dossier.secteurs).toEqual(["Artisans du bâtiment", "Négoce de matériaux"]);
    expect(r!.dossier.lieu).toMatch(/Lyon/);
    expect(r!.dossier.mesures.nombreH1).toBe(1);
    expect(r!.dossier.genre).toBe("collaboratrice");
  });
});

describe("protection : ce que la page affiche vraiment (données fictives)", () => {
  const TEL = "06 12 34 56 78";
  const manuelle = (sur: Record<string, unknown>) =>
    ligne({
      category: "developpeur",
      apporteurReseauId: null,
      questionnaireVersion: null,
      categoryAnswers: null,
      ...sur,
    });
  const affiches = async (l: ReturnType<typeof ligne>) =>
    (await construireDossierPage(ID, faux(l) as never))!.etatGardes.textesAffiches ?? [];

  it.each([
    ["Présentation", { bioMd: `Développement web. ${TEL}` }],
    ["Compétences", { skills: [`IA ${TEL}`] }],
    ["Langues", { languages: [`Anglais ${TEL}`] }],
    ["Texte alternatif de la photo", { photoAlt: `Portrait ${TEL}` }],
  ])("%s est contrôlé sous son nom", async (champ, sur) => {
    const trouve = (await affiches(manuelle(sur))).find((t) => t.texte.includes(TEL));
    expect(trouve?.champ).toBe(champ);
  });

  it("une fiche propre ne déclenche aucun refus, textes communs compris", async () => {
    for (const l of [ligne(), manuelle({ publishedAt: D })]) {
      const textes = (await affiches(l as ReturnType<typeof ligne>)).map((t) => t.texte);
      expect(textes.length).toBeGreaterThan(5);
      expect(contientEmailOuTelephone(textes)).toBe(false);
      expect(textes.filter(contientNumeroEntreprise)).toEqual([]);
    }
  });

  it("la FAQ est contrôlée ; l'adresse du site et des réseaux ne l'est pas", async () => {
    const t = await affiches(
      manuelle({
        websiteUrl: "https://exemple.test/a-123456782",
        linkedinUrl: "https://www.linkedin.com/in/exemple-123456782",
        linkedinConsentAt: D,
      }),
    );
    expect(t.some((x) => x.champ === "Questions fréquentes")).toBe(true);
    expect(t.some((x) => x.texte.includes("123456782"))).toBe(false);
  });
});
