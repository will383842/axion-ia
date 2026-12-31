// @vitest-environment node
/**
 * Audit SEO/GEO L11 de l'équipe : alt partagé, villes uniques, date du hub, métadonnées de `/contact`,
 * rôle accordé des cartes.
 */
import { describe, expect, it } from "vitest";
import { altPortrait } from "../reponse-courte";
import { villesUniques, cleVille } from "../villes-uniques";
import { dateMajHub } from "../date-maj-hub";
import { metaContactEquipe, urlImagePartageEquipe } from "../image-partage";
import { libelleRoleAccorde } from "../libelle-role";
import { metaBesoinVilleV3 } from "../titre-meta-v3";

describe("alt de la photo d'un collaborateur (une seule fonction)", () => {
  it("« Portrait de <Prénom>, collaborat<rice|eur> Axion-IA.com à <Ville> »", () => {
    expect(altPortrait({ nom: "Gaëlle", accord: "f", ville: "Nantes" })).toBe(
      "Portrait de Gaëlle, collaboratrice Axion-IA.com à Nantes",
    );
    expect(altPortrait({ nom: "Louis", accord: "m", ville: "Lyon" })).toBe(
      "Portrait de Louis, collaborateur Axion-IA.com à Lyon",
    );
  });
});

describe("villes desservies sans doublon", () => {
  it("ignore la casse et les accents, garde la première écriture et l'ordre", () => {
    const v = villesUniques([
      { nom: "Saint-Étienne" },
      { nom: "Lyon" },
      { nom: "saint etienne" },
      { nom: "LYON" },
      { nom: "Grenoble" },
    ]);
    expect(v.map((x) => x.nom)).toEqual(["Saint-Étienne", "Lyon", "Grenoble"]);
    expect(cleVille("Évian-les-Bains")).toBe(cleVille("evian les bains"));
  });
  it("ne répète pas une ville déjà listée ailleurs", () => {
    expect(villesUniques([{ nom: "Lyon" }, { nom: "Vienne" }], [{ nom: "lyon" }])).toEqual([
      { nom: "Vienne" },
    ]);
  });
});

describe("date de mise à jour du hub", () => {
  it("la plus récente des fiches listées", () => {
    expect(
      dateMajHub(
        [
          { updatedAt: new Date("2026-12-01T10:00:00Z") },
          { updatedAt: new Date("2026-12-18T23:00:00Z") },
          { updatedAt: new Date("2026-12-10T08:00:00Z") },
        ],
        "2026-12-05",
      ),
    ).toBe("2026-12-18");
  });
  it("liste vide : la valeur de repli fixe", () => {
    expect(dateMajHub([], "2026-12-05")).toBe("2026-12-05");
  });
});

describe("métadonnées de /contact", () => {
  const meta = metaContactEquipe(
    {
      alternates: { canonical: "/fr/equipe/gaelle", languages: { fr: "/fr/equipe/gaelle" } },
      openGraph: { url: "https://axion-ia.com/fr/equipe/gaelle", title: "T" },
    },
    {
      slug: "gaelle",
      photoSrc: "/equipe/photo/gaelle-collaboratrice-axion-ia-abcdef01-1024.webp",
      alt: "Portrait de Gaëlle",
    },
  );
  it("canonical et og:url pointent vers /contact", () => {
    expect(meta.alternates?.canonical).toBe("/fr/equipe/gaelle/contact");
    expect(meta.openGraph?.url).toMatch(/\/fr\/equipe\/gaelle\/contact$/);
  });
  it("og:image est l'image de la fiche (jamais celle du hub)", () => {
    const attendu = urlImagePartageEquipe(
      "gaelle",
      "/equipe/photo/gaelle-collaboratrice-axion-ia-abcdef01-1024.webp",
    );
    expect(attendu).toMatch(/\/api\/og\/equipe\/gaelle\?v=abcdef01$/);
    expect(JSON.stringify(meta.openGraph?.images)).toContain(attendu);
  });
});

describe("métadonnées de /contact sans image dédiée (page provisoire)", () => {
  const images = [{ url: "https://axion-ia.com/api/og?title=Gaelle" }];
  const meta = metaContactEquipe(
    { openGraph: { title: "T", images }, twitter: { card: "summary_large_image", images } },
    { slug: "gaelle", alt: "Portrait de Gaëlle", imageDediee: false },
  );
  it("garde les images déjà produites, sans adresse /api/og/equipe/", () => {
    expect(meta.openGraph?.images).toEqual(images);
    expect(meta.twitter?.images).toEqual(images);
    expect(JSON.stringify(meta)).not.toContain("/api/og/equipe/");
  });
  it("change la canonique et og:url", () => {
    expect(meta.alternates?.canonical).toBe("/fr/equipe/gaelle/contact");
    expect(meta.openGraph?.url).toMatch(/\/fr\/equipe\/gaelle\/contact$/);
  });
});

describe("rôle accordé des cartes", () => {
  it("« Collaboratrice » / « Collaborateur » selon l'accord (inconnu : « Collaborateur »)", () => {
    expect(libelleRoleAccorde({ categorie: "apporteur", accord: "f" })).toBe("Collaboratrice");
    expect(libelleRoleAccorde({ categorie: "apporteur", accord: "m" })).toBe("Collaborateur");
    expect(libelleRoleAccorde({ categorie: "apporteur", accord: "n" })).toBe("Collaborateur");
  });
});

describe("méta d'une fiche (Nantes)", () => {
  it("prénom une fois, 140 à 158 caractères, offres et toutes tailles", () => {
    const m = metaBesoinVilleV3({
      slug: "gaelle",
      nom: "Gaëlle",
      ville: "Nantes",
      departement: "44",
    });
    expect(m.split("Gaëlle")).toHaveLength(2);
    expect(m.length).toBeGreaterThanOrEqual(140);
    expect(m.length).toBeLessThanOrEqual(158);
    expect(m).toMatch(/Journée IA.*formation.*intégration.*toutes tailles/);
  });
});
