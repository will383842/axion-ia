/**
 * [CON-1c] Aperçu réel de la page dans la console : route admin protégée, jamais indexable, sans iframe,
 * avec les boutons d'amélioration de RED-3 (composant EtatAmelioration, pas une copie).
 */
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const etatMock = vi.hoisted(() => ({
  v: { etat: "repli", motif: "delai", demandeLe: new Date() } as Record<string, unknown>,
}));
const garde = vi.fn();
vi.mock("@/features/dossier-client/acces", () => ({
  gardeLectureEchanges: (...a: unknown[]) => garde(...a),
}));
vi.mock("@/components/admin/ui/AccesRefuse", () => ({
  AccesRefuse: ({ motif }: { motif: string }) => <p data-refus>{motif}</p>,
}));
const trouver = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMember: { findUnique: (...a: unknown[]) => trouver(...a) } },
}));
vi.mock("@/server/equipe/textes/lecture", () => ({
  lireTextesEnVigueur: async () => ({ presentation: { texte: "Texte en vigueur" } }),
  lireToutesVersions: async () => ({
    presentation: [
      {
        id: "t1",
        version: "amelioree",
        statut: "proposition",
        texte: "Proposition X",
        creeLe: new Date(),
      },
    ],
  }),
}));
vi.mock("@/server/equipe/textes/demander", () => ({
  lireEtatAmelioration: async () => etatMock.v,
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { redactionAuto: "redaction_auto" },
  interrupteurEquipeActif: async () => true,
}));
vi.mock("@/server/actions/equipe/ameliorations", () => ({
  relancerAmeliorationAction: vi.fn(),
  ameliorerEncoreAction: vi.fn(),
  garderPropositionAction: vi.fn(),
  ecarterPropositionAction: vi.fn(),
}));
const photoDemandee = vi.fn();
vi.mock("@/features/apporteurs-reseau/page-equipe-apercu", () => ({
  ficheApercuDepuisMembre: (_m: unknown, _t: unknown, photo: string) => {
    photoDemandee(photo);
    return { fiche: { slug: "x" }, contenu: {} };
  },
}));
vi.mock("@/components/equipe/FicheAvecPalette", () => ({
  FicheAvecPalette: ({ children }: { children: ReactElement }) => <div>{children}</div>,
}));
vi.mock("@/components/equipe/ProfilCollaborateur", () => ({
  ProfilCollaborateur: ({ indexable }: { indexable: boolean }) => (
    <article data-profil data-indexable={String(indexable)}>
      Profil
    </article>
  ),
}));

import Page, { metadata } from "../page";

const ID = "0b9f6c3e-5a4d-4e0a-9d8c-1f2e3a4b5c6d";
const params = Promise.resolve({ locale: "fr" as const, adminPrefix: "p", id: ID });
const rendre = async () => renderToStaticMarkup((await Page({ params })) as ReactElement);

describe("[CON-1c] aperçu de la page dans la console", () => {
  beforeEach(() => {
    garde.mockReset();
    trouver.mockReset();
    photoDemandee.mockReset();
    garde.mockResolvedValue({ autorise: true, role: "admin" });
    trouver.mockResolvedValue({ id: ID, category: "apporteur", questionnaireVersion: "v2" });
  });

  it("refuse sans droit : aucune lecture de base", async () => {
    garde.mockResolvedValue({ autorise: false, motif: "refus" });
    const html = await rendre();
    expect(html).toContain("data-refus");
    expect(html).not.toContain("data-profil");
    expect(trouver).not.toHaveBeenCalled();
  });

  it("n'est jamais indexable", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("rend la fiche non indexable, la photo par la route admin, sans iframe", async () => {
    const html = await rendre();
    expect(html).toContain('data-indexable="false"');
    expect(photoDemandee).toHaveBeenCalledWith(`/api/admin/equipe/photo/${ID}`);
    expect(html).not.toMatch(/<iframe/i);
  });

  it("pose au-dessus de l'aperçu les boutons de RED-3 (EtatAmelioration)", async () => {
    const html = await rendre();
    for (const l of ["Relancer", "Améliorer encore", "Garder cette version", "Écarter"]) {
      expect(html).toContain(l);
    }
    expect(html.indexOf("Améliorer encore")).toBeLessThan(html.indexOf("data-profil"));
  });

  it("« Textes améliorés le … » : la date de fin et les sections gardées sont affichées", async () => {
    etatMock.v = {
      etat: "terminee_partielle",
      motif: null,
      demandeLe: new Date("2026-12-07T10:00:00Z"),
      termineLe: new Date("2026-12-08T10:00:00Z"),
      sectionsGardees: 2,
    };
    try {
      const html = await rendre();
      expect(html).toContain("Textes améliorés le 08/12/2026 ; 2 section(s) gardée(s)");
      expect(html).not.toMatch(/Textes améliorés le ;/);
    } finally {
      etatMock.v = { etat: "repli", motif: "delai", demandeLe: new Date() };
    }
  });

  it("fiche introuvable : 404", async () => {
    trouver.mockResolvedValue(null);
    await expect(rendre()).rejects.toThrow();
  });
});
