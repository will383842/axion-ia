// @vitest-environment node
// La photo de la fiche (brouillon, aperçu, envoyée) sert aux visuels du kit DÈS SON ENVOI, sans attendre la mise en
// ligne ; mêmes garde-fous : photo acceptée seulement, jamais celle d'un autre, jamais d'autre donnée que le jeton.
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({ teamMember: { findUnique: vi.fn() } }));
const resoudre = vi.hoisted(() => vi.fn());
const photoPng = vi.hoisted(() => vi.fn());
vi.mock("../rendu/photo", () => ({ photoPng }));
vi.mock("@/lib/prisma", () => ({ prisma }));
vi.mock("@/lib/equipe/collaborateurs", () => ({ resoudreFicheEquipe: resoudre }));
vi.mock("@/features/apporteurs-reseau/page-equipe-refus", () => ({
  refusActif: vi.fn(async () => null),
}));

import { kitDe } from "../catalogue-reseaux";
import { lireJetonPhotoDeLaFiche, lirePersonneKit } from "../personne";
import { rendreVisuel, viderCacheRendu } from "../rendu/rendu";

const JETON = "0123456789abcdef0123456789abcdef";
const fiche = (o: Record<string, unknown> = {}) => ({
  slug: "camille-lyon",
  photoKind: "reelle",
  photoConsentAt: new Date("2026-12-01"),
  photoEtat: "a_valider",
  photoRefusMotif: null,
  photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
  erasureRequestedAt: null,
  ...o,
});

beforeEach(() => {
  prisma.teamMember.findUnique.mockReset();
  resoudre.mockReset();
  resoudre.mockResolvedValue(null); // page pas en ligne
  photoPng.mockReset();
  viderCacheRendu();
});

describe("photo de la fiche avant publication", () => {
  it("photo envoyée, page hors ligne : le kit porte le jeton de la photo", async () => {
    prisma.teamMember.findUnique.mockResolvedValue(fiche());
    const e = await lirePersonneKit("dossier-1", "Camille");
    expect(e).toMatchObject({ etat: "sans-page", personne: { jetonPhoto: JETON, sansPage: true } });
  });

  it("la fiche lue est celle DU dossier demandé, jamais une autre", async () => {
    prisma.teamMember.findUnique.mockResolvedValue(fiche());
    await lirePersonneKit("dossier-1", "Camille");
    for (const [arg] of prisma.teamMember.findUnique.mock.calls)
      expect(arg.where).toEqual({ apporteurReseauId: "dossier-1" });
  });

  it("sans photo (avatar) : pas de jeton, monogramme", async () => {
    prisma.teamMember.findUnique.mockResolvedValue(
      fiche({ photoKind: "avatar", photoUrl1024: null, photoEtat: "aucune" }),
    );
    const e = await lirePersonneKit("d", "Camille");
    expect(e).toMatchObject({ personne: { jetonPhoto: null } });
  });

  it.each([
    ["sans consentement", { photoConsentAt: null }],
    ["refusée par l'examen", { photoRefusMotif: "floue" }],
    ["à refaire", { photoEtat: "a_refaire" }],
    ["effacement demandé", { erasureRequestedAt: new Date() }],
    ["adresse hors format", { photoUrl1024: "/etc/passwd" }],
  ])("photo %s : jamais utilisée", async (_n, o) => {
    prisma.teamMember.findUnique.mockResolvedValue(fiche(o));
    expect(await lireJetonPhotoDeLaFiche("d")).toBeNull();
  });

  it("une erreur de base ne casse rien : pas de photo", async () => {
    prisma.teamMember.findUnique.mockRejectedValue(new Error("base"));
    expect(await lireJetonPhotoDeLaFiche("d")).toBeNull();
  });

  it("le catalogue garde les visuels à photo réelle (Google) avec la photo, les retire sans", async () => {
    prisma.teamMember.findUnique.mockResolvedValue(fiche());
    const avec = await lirePersonneKit("d", "Camille");
    prisma.teamMember.findUnique.mockResolvedValue(fiche({ photoKind: "avatar" }));
    const sans = await lirePersonneKit("d", "Camille");
    if (avec.etat !== "sans-page" || sans.etat !== "sans-page") throw new Error("état");
    const google = { fiche: "https://g.page/x", avis: "https://g.page/r/x" } as never;
    const nb = (p: typeof avec.personne) =>
      kitDe(p, google).reseaux.find((r) => r.cle === "google-business")?.visuels.length ?? 0;
    expect(nb(avec.personne)).toBeGreaterThan(nb(sans.personne));
  });
});

describe("PNG du kit avant publication", () => {
  async function png(avecPhoto: boolean): Promise<Buffer> {
    prisma.teamMember.findUnique.mockResolvedValue(
      fiche(avecPhoto ? {} : { photoKind: "avatar", photoUrl1024: null, photoEtat: "aucune" }),
    );
    const e = await lirePersonneKit("d", "Camille");
    if (e.etat !== "sans-page") throw new Error("état");
    photoPng.mockImplementation(async (j: string | null) => {
      if (!j) return null;
      const rouge = await sharp({
        create: { width: 64, height: 64, channels: 3, background: "#ff0000" },
      })
        .png()
        .toBuffer();
      return `data:image/png;base64,${rouge.toString("base64")}`;
    });
    const f = await rendreVisuel(e.personne, "facebook", "photo-profil");
    if (!f) throw new Error("pas de visuel");
    return Buffer.from(f.octets);
  }

  it("avec photo envoyée : le PNG porte la photo (pixel central rouge) ; sans : monogramme (pas de rouge)", async () => {
    const [avec, sans] = [await png(true), await png(false)];
    const centre = async (b: Buffer) => {
      const { data, info } = await sharp(b).raw().toBuffer({ resolveWithObject: true });
      const i =
        (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * info.channels;
      return [data[i], data[i + 1], data[i + 2]] as const;
    };
    const [r, g, b] = await centre(avec);
    expect(r).toBeGreaterThan(200);
    expect(g).toBeLessThan(60);
    expect(b).toBeLessThan(60);
    const [r2, g2] = await centre(sans);
    expect((r2 ?? 0) > 200 && (g2 ?? 255) < 60).toBe(false);
    expect(photoPng).toHaveBeenCalledWith(JETON);
  });
});
