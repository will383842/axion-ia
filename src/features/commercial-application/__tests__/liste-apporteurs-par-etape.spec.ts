// La liste des candidats apporteurs PAR ÉTAPE : on compte par groupe, on filtre
// AVANT de découper en pages, « À envoyer » se lit du plus ancien au plus récent,
// et une lecture accessoire qui échoue est DITE, pas masquée.

import { beforeEach, describe, expect, it, vi } from "vitest";

const personnes = vi.fn();
const suivis = vi.fn();
const dossiers = vi.fn();
const motifs = vi.fn();
const retenusSansFiche = vi.fn();

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/partners-sync/config", () => ({ canalPartnersOuvert: () => false }));
vi.mock("@/features/admin-submissions/reads", () => ({
  listerPersonnesApporteurs: (...a: unknown[]) => personnes(...a),
}));
vi.mock("../invitation-apporteur", () => ({
  lireSuiviInvitationListe: (...a: unknown[]) => suivis(...a),
}));
vi.mock("../etape-apporteur-liste", () => ({
  lireDossiersApporteurListe: (...a: unknown[]) => dossiers(...a),
  lireMotifsSansLien: (...a: unknown[]) => motifs(...a),
}));

vi.mock("../retenus-sans-fiche", () => ({
  lireRetenusSansFiche: (...a: unknown[]) => retenusSansFiche(...a),
}));

import { listerApporteursParEtape } from "../liste-apporteurs-par-etape";
import { CANDIDATURE_COMMERCIALE_SUBTYPE } from "@/lib/commercial-application/model";
import type { SuiviInvitation } from "@/lib/commercial-application/relance-invitation";

function personne(id: string, jour: number) {
  return {
    id,
    unifiedType: "recrutement",
    subType: CANDIDATURE_COMMERCIALE_SUBTYPE,
    sansSuiteAt: null,
    submittedAt: new Date(`2026-11-${String(jour).padStart(2, "0")}T10:00:00Z`),
  };
}

const retenu = (le: string): SuiviInvitation => ({
  invitation: new Date("2026-10-01T10:00:00Z"),
  relances: [],
  echange: "reserve",
  echangeLe: new Date("2026-10-02T10:00:00Z"),
  decision: { type: "retenu", le: new Date(le) },
  echangeRetenuId: "evt",
});

const MAINTENANT = new Date("2026-12-07T10:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  personnes.mockResolvedValue([
    personne("a", 1),
    personne("b", 2),
    personne("c", 3),
    personne("d", 4),
  ]);
  suivis.mockResolvedValue(
    new Map<string, SuiviInvitation>([
      ["a", retenu("2026-11-20T10:00:00Z")],
      ["b", retenu("2026-11-05T10:00:00Z")],
      [
        "c",
        {
          invitation: new Date("2026-11-03T10:00:00Z"),
          relances: [],
          echange: null,
        },
      ],
    ]),
  );
  dossiers.mockResolvedValue(new Map());
  motifs.mockResolvedValue(new Map());
  retenusSansFiche.mockResolvedValue([]);
});

describe("listerApporteursParEtape", () => {
  it("compte chaque personne dans un groupe, tous les groupes présents", async () => {
    const r = await listerApporteursParEtape({}, null, MAINTENANT);
    expect(r.compteurs["a-envoyer"]).toBe(2);
    expect(r.compteurs["avant-echange"]).toBe(2);
    expect(r.compteurs["clos"]).toBe(0);
    expect(Object.values(r.compteurs).reduce((x, y) => x + y, 0)).toBe(4);
    expect(r.total).toBe(4);
    expect(r.compteursIncomplets).toBe(false);
  });

  it("filtre AVANT de découper : l'onglet montre tous ses retenus, pas la tranche de la page 1", async () => {
    const r = await listerApporteursParEtape({ pageSize: 10 }, "a-envoyer", MAINTENANT);
    expect(r.items.map((i) => i.id)).toEqual(["b", "a"]);
    expect(r.total).toBe(2);
    // Les compteurs restent ceux de TOUTE la vue, pas du filtre.
    expect(r.compteurs["avant-echange"]).toBe(2);
  });

  it("« À envoyer » : le plus ancien d'abord (date de la décision)", async () => {
    const r = await listerApporteursParEtape({}, "a-envoyer", MAINTENANT);
    expect(r.items[0]!.id).toBe("b");
  });

  it("pagine après le filtre", async () => {
    const r = await listerApporteursParEtape(
      { pageSize: 10, page: 2 },
      "avant-echange",
      MAINTENANT,
    );
    expect(r.items).toEqual([]);
    expect(r.totalPages).toBe(1);
  });

  it("une valeur d'étape inconnue côté page donne « tous » (lireGroupeEtape) : ici, null = tout", async () => {
    const r = await listerApporteursParEtape({}, null, MAINTENANT);
    expect(r.items).toHaveLength(4);
  });

  it("une lecture accessoire en échec ne fait pas tomber la liste : « compteurs incomplets »", async () => {
    dossiers.mockRejectedValue(new Error("base lente"));
    const r = await listerApporteursParEtape({}, null, MAINTENANT);
    expect(r.compteursIncomplets).toBe(true);
    expect(r.items).toHaveLength(4);
  });

  it("les « Retenus sans fiche » sont rendus à part et comptés dans « À envoyer »", async () => {
    retenusSansFiche.mockResolvedValue([
      {
        eventId: "e1",
        nomAffiche: "ANDELE",
        debut: null,
        retenuLe: new Date(),
        source: "api_poll",
      },
    ]);
    const r = await listerApporteursParEtape({}, null, MAINTENANT);
    expect(r.retenusSansFiche).toHaveLength(1);
    expect(r.compteurs["a-envoyer"]).toBe(3); // 2 fiches + 1 retenu sans fiche
    expect(r.total).toBe(4); // la pagination ne compte que les fiches
    expect(r.compteursIncomplets).toBe(false);
  });

  it("lecture des retenus sans fiche en échec : « compteurs incomplets », la liste tient", async () => {
    retenusSansFiche.mockRejectedValue(new Error("base lente"));
    const r = await listerApporteursParEtape({}, null, MAINTENANT);
    expect(r.compteursIncomplets).toBe(true);
    expect(r.retenusSansFiche).toEqual([]);
    expect(r.items).toHaveLength(4);
  });
});
