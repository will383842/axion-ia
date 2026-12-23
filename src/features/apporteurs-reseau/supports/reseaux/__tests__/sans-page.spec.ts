// @vitest-environment node
// Kit « sans page » : un apporteur signé sans page en ligne a un kit sobre (prénom seul, aucune photo, aucune
// ville, accueil d'Axion-IA.com) ; dès que sa page est en ligne, le kit normal reprend ; le dirigeant principal
// n'a toujours pas de kit.
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({ teamMember: { findUnique: vi.fn() } }));
const resoudre = vi.hoisted(() => vi.fn());
const refus = vi.hoisted(() => vi.fn());
const photo = vi.hoisted(() => vi.fn(async () => null));
vi.mock("@/lib/prisma", () => ({ prisma }));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: resoudre }));
vi.mock("@/features/apporteurs-reseau/page-equipe-refus", () => ({ refusActif: refus }));
vi.mock("../rendu/photo", () => ({ photoPng: photo }));

import { SITE_URL } from "@/lib/site-url";
import { kitDe } from "../catalogue-reseaux";
import { lirePersonneKit } from "../personne";
import { rendreVisuel, viderCacheRendu } from "../rendu/rendu";
import { VISUELS_PAR_RESEAU } from "../zones";
import type { PersonneKit } from "../types";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

beforeEach(() => {
  prisma.teamMember.findUnique.mockReset();
  resoudre.mockReset();
  refus.mockReset();
  refus.mockResolvedValue(null);
  viderCacheRendu();
});

async function sansPage(prenom = "Camille"): Promise<PersonneKit> {
  prisma.teamMember.findUnique.mockResolvedValue(null);
  const e = await lirePersonneKit("d", prenom);
  if (e.etat !== "sans-page") throw new Error(`état ${e.etat}`);
  return e.personne;
}

describe("lirePersonneKit : état sans page", () => {
  it("aucune page liée : prénom seul, aucune photo, aucun lieu, accueil du site, couleurs par défaut", async () => {
    const p = await sansPage("  Camille ");
    expect(p).toMatchObject({
      nom: "Camille",
      sansPage: true,
      palette: "defaut",
      slug: "",
      lieu: null,
      lieuCourt: null,
      intitule: null,
      secteurs: [],
      jetonPhoto: null,
      metier: null,
      codeDep: null,
      pointVille: null,
      url: SITE_URL,
      urlCourte: SITE_URL.replace(/^https?:\/\//, ""),
    });
    expect(p.url).not.toContain("/equipe/");
  });

  it("page liée mais pas en ligne : sans page aussi", async () => {
    prisma.teamMember.findUnique.mockResolvedValue({ slug: "camille-lyon" });
    resoudre.mockResolvedValue(null);
    expect((await lirePersonneKit("d", "Camille")).etat).toBe("sans-page");
  });

  it("page provisoire éteinte ou retirée, jamais publiée : sans page ; page publiée puis retirée : hors ligne", async () => {
    resoudre.mockResolvedValue({ type: "retire" });
    prisma.teamMember.findUnique.mockResolvedValue({ slug: "camille-isere", publishedAt: null });
    expect((await lirePersonneKit("d", "Camille")).etat).toBe("sans-page");
    prisma.teamMember.findUnique.mockResolvedValue({
      slug: "camille-lyon",
      publishedAt: new Date(),
    });
    expect((await lirePersonneKit("d", "Camille")).etat).toBe("page-hors-ligne");
  });

  it("« Je ne souhaite pas de page » : refusPage vrai ; sinon faux ; une erreur de lecture du refus ne casse rien", async () => {
    prisma.teamMember.findUnique.mockResolvedValue(null);
    refus.mockResolvedValue({ depuis: new Date() });
    expect(await lirePersonneKit("d", "Camille")).toMatchObject({ refusPage: true });
    refus.mockResolvedValue(null);
    expect(await lirePersonneKit("d", "Camille")).toMatchObject({ refusPage: false });
    refus.mockRejectedValue(new Error("base"));
    expect(await lirePersonneKit("d", "Camille")).toMatchObject({ refusPage: false });
  });

  it("le dirigeant principal n'a toujours pas de kit", async () => {
    prisma.teamMember.findUnique.mockResolvedValue({ slug: "williams" });
    expect(await lirePersonneKit("d", "Williams")).toEqual({ etat: "page-hors-ligne" });
  });

  it("prénom vide : indisponible ; prénom non transmis : comportement d'avant (page-hors-ligne)", async () => {
    prisma.teamMember.findUnique.mockResolvedValue(null);
    expect(await lirePersonneKit("d", "  ")).toEqual({ etat: "indisponible" });
    expect(await lirePersonneKit("d")).toEqual({ etat: "page-hors-ligne" });
  });

  it("dès que la page est en ligne, le kit normal reprend (état pret, pas sans-page)", async () => {
    prisma.teamMember.findUnique.mockResolvedValue({ slug: "camille-lyon" });
    resoudre.mockResolvedValue({
      type: "membre",
      membre: { slug: "camille-lyon", category: "apporteur", categoryAnswers: {} },
    });
    // Page en ligne mais accord non renseigné : l'état est celui de la page, jamais « sans page ».
    expect(await lirePersonneKit("d", "Camille")).toEqual({ etat: "sans-accord" });
  });
});

describe("kitDe : kit sans page", () => {
  it("lien = accueil, descriptif sans nom, sans ville, sans « ma page », sans accord choisi", async () => {
    const p = await sansPage();
    const k = kitDe(p);
    for (const t of Object.values(k.descriptif)) {
      expect(t).not.toMatch(/Collaborat/);
      expect(t).not.toMatch(/ma page/i);
      expect(t).not.toContain("/equipe/");
    }
    expect(k.descriptif.long).toContain(SITE_URL);
    expect(k.descriptif.long.endsWith(SITE_URL)).toBe(true);
    expect(k.descriptif.titre).toContain("Axion-IA.com");
  });

  it("même pas à pas : les 4 mêmes réseaux ; aucune étape ne parle de « votre page »", async () => {
    const k = kitDe(await sansPage());
    expect(k.reseaux.map((r) => r.cle)).toEqual(["facebook", "instagram", "linkedin", "tiktok"]);
    for (const r of k.reseaux) {
      expect(r.visuels.length).toBeGreaterThan(0);
      expect(r.pourquoi).not.toMatch(/votre page/);
      for (const e of r.etapesAdaptees) {
        expect(`${e.titre} ${e.texte}`).not.toMatch(/votre page|ma page/i);
        expect(`${e.titre} ${e.texte}`).not.toContain("/equipe/");
      }
    }
  });

  it("Google Business : les visuels à photo réelle disparaissent, donc la carte aussi", async () => {
    const k = kitDe(await sansPage(), { fiche: "https://g.page/x", avis: "" });
    expect(k.reseaux.map((r) => r.cle)).not.toContain("google-business");
  });
});

const PERSONNE_SANS_PAGE: PersonneKit = {
  slug: "",
  nom: "Camille",
  accord: "m",
  palette: "defaut",
  lieu: null,
  lieuCourt: null,
  intitule: null,
  secteurs: [],
  url: SITE_URL,
  urlCourte: SITE_URL.replace(/^https?:\/\//, ""),
  jetonPhoto: null,
  sansPage: true,
  metier: null,
  codeDep: null,
  pointVille: null,
};
const VISUELS_KIT = kitDe(PERSONNE_SANS_PAGE).reseaux.flatMap((r) =>
  r.visuels.map((v) => [r.cle, v.id, v.largeur, v.hauteur] as const),
);

describe("rendu sans page", () => {
  // Un test par visuel : le rendu satori + sharp est lent sous couverture.
  it.each(VISUELS_KIT)(
    "%s/%s : se rend sans photo, aux dimensions annoncées",
    async (cle, id, l, h) => {
      const f = await rendreVisuel(PERSONNE_SANS_PAGE, cle, id);
      expect(f).not.toBeNull();
      const m = await sharp(f!.octets).metadata();
      expect([m.width, m.height]).toEqual([l, h]);
    },
  );

  it("aucune photo n'est jamais lue", () => {
    for (const appel of photo.mock.calls as unknown[][]) expect(appel[0]).toBeNull();
  });

  it("la photo d'équipe Google (photo réelle) n'est jamais rendue sans page", async () => {
    const p = await sansPage();
    const g = VISUELS_PAR_RESEAU["google-business"].find((v) => v.gabarit === "gbp-photo");
    expect(g).toBeDefined();
    expect(await rendreVisuel(p, "google-business", g!.id)).toBeNull();
  });

  it("le nom de fichier ne porte que le prénom", async () => {
    const p = await sansPage();
    const f = await rendreVisuel(p, "facebook", "photo-profil");
    expect(f!.nomFichier).toBe("axion-ia-com-photo-profil-camille.png");
  });
});
