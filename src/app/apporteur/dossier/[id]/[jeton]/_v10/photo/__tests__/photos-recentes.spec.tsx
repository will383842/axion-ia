// DS-25 : « Photos récentes » (même gabarit que « Ma photo »). Liste, état vide propre, textes sobres, lecture de SA fiche.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ fiche: vi.fn(), histo: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findUnique: m.fiche } } }));
vi.mock("@/server/equipe/photo-auto/circuit", () => ({ lireHistoriquePhotos: m.histo }));
vi.mock("../actions-photo", () => ({
  enregistrerPhotoAction: vi.fn(),
  retirerPhotoAction: vi.fn(),
  revenirPhotoAction: vi.fn(),
}));
vi.mock("../FeuillePhoto", () => ({ FeuillePhoto: () => null }));
vi.mock("../../../EspaceCadre", () => ({
  EspaceCadre: ({ titre, children }: { titre: string; children: React.ReactNode }) => (
    <main>
      <h1>{titre}</h1>
      {children}
    </main>
  ),
}));

import { TEXTES_PHOTOS_RECENTES_V10 as T } from "../../textes-v10/photo";
import { lirePhotosRecentes, type PhotoRecente } from "../lecture";
import { VuePhotoV10 } from "../VuePhotoV10";
import { VuePhotosRecentesV10 } from "../VuePhotosRecentesV10";

const D = { id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b", prenom: "Camille" };
const rendre = (photos: PhotoRecente[]) =>
  renderToStaticMarkup(<VuePhotosRecentesV10 dossier={D} jeton="jeton-a" photos={photos} />);
const INTERDITS = [/!/, /Grenoble/i, /Aucun gain garanti/i, /il vous reste/i];

beforeEach(() => vi.clearAllMocks());

describe("Photos récentes", () => {
  it("liste : un libellé et une date par photo, lien de retour vers Ma photo", () => {
    const html = rendre([
      { rang: 0, etat: "publiee", date: new Date("2026-12-10T10:00:00Z") },
      { rang: 1, etat: "precedente", date: new Date("2026-12-01T10:00:00Z") },
    ]);
    expect(html).toContain(T.etats.publiee);
    expect(html).toContain(T.etats.precedente);
    expect(html).toContain("10 décembre 2026");
    expect(html).toContain('href="/apporteur/dossier/' + D.id + '/jeton-a/photo"');
    for (const re of INTERDITS) expect(html.replace(/<[^>]+>/g, " ")).not.toMatch(re);
  });
  it("aucune photo : état vide propre, pas de liste", () => {
    const html = rendre([]);
    expect(html).toContain(T.vide.replace(/'/g, "&#x27;"));
    expect(html).not.toContain("<ul");
    for (const re of INTERDITS) expect(html.replace(/<[^>]+>/g, " ")).not.toMatch(re);
  });
  it("aucun texte sous 18 px", () => {
    expect(rendre([{ rang: 0, etat: "retiree", date: new Date() }])).not.toMatch(
      /text-\[(1[0-7]|[0-9])px\]/,
    );
  });
});

describe("lecture", () => {
  it("pas de fiche : liste vide, historique non lu", async () => {
    m.fiche.mockResolvedValue(null);
    expect(await lirePhotosRecentes(D.id)).toEqual([]);
    expect(m.histo).not.toHaveBeenCalled();
    expect(m.fiche.mock.calls[0]![0].where).toEqual({ apporteurReseauId: D.id });
  });
  it("état inconnu : « Enregistrée » ; au plus 10 lignes ; date de retrait sinon de publication", async () => {
    m.fiche.mockResolvedValue({ id: "f1" });
    const creeAt = new Date("2026-12-01T00:00:00Z");
    const retireeAt = new Date("2026-12-05T00:00:00Z");
    m.histo.mockResolvedValue(
      Array.from({ length: 12 }, (_, i) => ({
        etat: i === 0 ? "bizarre" : "retiree",
        creeAt,
        publieeAt: null,
        retireeAt: i === 1 ? retireeAt : null,
      })),
    );
    const r = await lirePhotosRecentes(D.id);
    expect(r).toHaveLength(10);
    expect(r[0]!.etat).toBe("autre");
    expect(r[1]!.date).toEqual(retireeAt);
    expect(r[2]!.date).toEqual(creeAt);
  });
});

describe("Ma photo : la page ne parle d'une photo actuelle qu'à qui en a une", () => {
  it.each([true, false])("photo présente : %s", (aPhoto) => {
    const html = renderToStaticMarkup(
      <VuePhotoV10
        dossier={D}
        jeton="jeton-a"
        vue={{
          aFiche: true,
          aPhoto,
          etat: "a_refaire",
          aPrecedente: false,
          pagePubliee: false,
          retireeParAxionRemise: false,
          changementOuvert: true,
        }}
        resultat={{ etat: "a_refaire", motif: "floue", note: null }}
      />,
    );
    expect(html.includes("reste en place")).toBe(aPhoto);
  });
});
