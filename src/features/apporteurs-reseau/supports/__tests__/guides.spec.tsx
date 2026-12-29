// Guides « Pour moi » : textes sans mot interdit, publications filtrées et liens sûrs, dossier média au nom de la
// personne seule (page et photo seulement si la page est en ligne), PDF d'une page. Données fictives.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  posts: [] as unknown[],
  panne: false,
  where: null as unknown,
  membre: null as Record<string, unknown> | null,
  photo: null as Buffer | null,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamPagePost: {
      findMany: async (a: { where: unknown }) => {
        if (h.panne) throw new Error("base");
        h.where = a.where;
        return h.posts;
      },
    },
    teamMember: { findUnique: async () => h.membre },
  },
}));
vi.mock("../../page-equipe-photo-espace", () => ({
  lirePhotoEspace: async () => (h.photo ? { octets: h.photo } : null),
}));

import { formulesInterdites } from "../../challenge-textes-interdits";
import { INTERDITS_V10_TEXTES } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/__tests__/interdits";
import { lireModeleDossierMedia, FAITS_DOSSIER } from "../guides/dossier-media";
import { rendreDossierMediaPdf } from "../guides/rendu/dossier-media";
import { lienPartage, lienSur, lirePublications } from "../guides/publications";
import {
  CLES_GUIDES,
  GUIDE_FACEBOOK,
  GUIDE_MEDIAS,
  GUIDE_SE_DEVELOPPER,
  RESUMES_GUIDES,
  TEXTES_MEDIAS,
  cleGuide,
} from "../guides/textes";
import { guidesActifs } from "../interrupteur-guides";

const TOUT = [
  JSON.stringify([
    RESUMES_GUIDES,
    GUIDE_FACEBOOK,
    GUIDE_MEDIAS,
    GUIDE_SE_DEVELOPPER,
    FAITS_DOSSIER,
  ]),
  ...TEXTES_MEDIAS.map((t) => t.texte("Lea Marchand")),
].join("\n");

beforeEach(() => {
  h.posts = [];
  h.panne = false;
  h.membre = null;
  h.photo = null;
});

describe("interrupteur", () => {
  it("absent ou autre que « true » : éteint", () => {
    vi.stubEnv("APPORTEUR_GUIDES_ENABLED", "1");
    expect(guidesActifs()).toBe(false);
    vi.stubEnv("APPORTEUR_GUIDES_ENABLED", "true");
    expect(guidesActifs()).toBe(true);
    vi.unstubAllEnvs();
  });
});

describe("textes", () => {
  it.each(INTERDITS_V10_TEXTES.filter(([nom]) => nom !== "« indépendant »"))(
    "pas de %s",
    (_n, re) => {
      expect(TOUT).not.toMatch(re);
    },
  );

  it("aucune formule de pression, aucun « 3 à 5 », aucun prix, aucun objectif", () => {
    expect(formulesInterdites(TOUT)).toEqual([]);
    expect(TOUT).not.toMatch(/3 à 5|€|quota|objectif|vous devez|inactif|garanti/i);
  });

  it("une clé inconnue n'ouvre rien", () => {
    expect(cleGuide("medias")).toBe("medias");
    expect(cleGuide("../secret")).toBeNull();
    expect(cleGuide(undefined)).toBeNull();
    for (const c of CLES_GUIDES) expect(RESUMES_GUIDES[c].titre).not.toBe("");
  });
});

describe("publications", () => {
  it("ne garde que les liens https du bon réseau, dix au plus", async () => {
    expect(lienSur("linkedin", "https://www.linkedin.com/posts/x")).toBeTruthy();
    expect(lienSur("linkedin", "http://www.linkedin.com/posts/x")).toBeNull();
    expect(lienSur("linkedin", "https://linkedin.com.pirate.example/x")).toBeNull();
    expect(lienSur("facebook", "javascript:alert(1)")).toBeNull();
    expect(lienSur("tiktok", "https://tiktok.com/x")).toBeNull();
    h.posts = Array.from({ length: 14 }, (_, i) => ({
      reseau: "facebook",
      publieLe: null,
      lienPublic: i === 0 ? "https://pirate.example/x" : `https://www.facebook.com/p/${i}`,
    }));
    const fil = await lirePublications();
    expect(fil.etat === "ok" && fil.publications.length).toBe(10);
    expect(h.where).toMatchObject({
      etat: "publie",
      retireAMainLe: null,
      member: { status: "publie", erasureRequestedAt: null },
    });
  });

  it("le partage ouvre la fenêtre du réseau ; Instagram n'en a pas", () => {
    const lien = "https://www.facebook.com/p/1";
    expect(lienPartage({ reseau: "facebook", publieLe: null, lien })).toContain(
      "sharer.php?u=https%3A",
    );
    expect(lienPartage({ reseau: "linkedin", publieLe: null, lien })).toContain("share-offsite");
    expect(lienPartage({ reseau: "instagram", publieLe: null, lien })).toBeNull();
  });

  it("panne : dite, jamais une liste vide trompeuse", async () => {
    h.panne = true;
    expect(await lirePublications()).toEqual({ etat: "indisponible" });
  });
});

describe("dossier média", () => {
  const dossier = {
    id: "d1",
    prenom: "Lea",
    nom: "Marchand",
    telephone: "0612345678",
    email: "lea@exemple.test",
    accord: "f" as const,
  };

  it("sans page en ligne : ni adresse de page ni photo, même déposée", async () => {
    h.photo = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    h.membre = {
      slug: "lea-m",
      status: "brouillon",
      photoKind: "reelle",
      photoConsentAt: new Date(),
    };
    const m = await lireModeleDossierMedia(dossier);
    expect(m.page).toBeNull();
    expect(m.photo).toBeNull();
    expect(m).toMatchObject({ nom: "Lea Marchand", mention: "Collaboratrice Axion-IA.com" });
  });

  it("page en ligne : adresse et photo consentie ; effacement demandé : rien", async () => {
    h.photo = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    h.membre = { slug: "lea-m", status: "publie", photoKind: "reelle", photoConsentAt: new Date() };
    expect((await lireModeleDossierMedia(dossier)).page).toContain("/fr/equipe/lea-m");
    expect((await lireModeleDossierMedia(dossier)).photo).not.toBeNull();
    h.membre = { ...h.membre, erasureRequestedAt: new Date() };
    expect((await lireModeleDossierMedia(dossier)).page).toBeNull();
  });

  it("rend un PDF d'une page", async () => {
    const octets = await rendreDossierMediaPdf(await lireModeleDossierMedia(dossier));
    const pdf = octets.toString("latin1");
    expect(pdf.startsWith("%PDF")).toBe(true);
    expect(pdf.match(/\/Type \/Page[^s]/g)).toHaveLength(1);
  });
});
