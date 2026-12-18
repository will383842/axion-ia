// Lot A : la carte d'un doublon dit « votre demande du … » grâce à `avecOrigineDesDoublons`, qui retrouve la vraie offre
// plus ancienne du même SIREN (et seulement elle). `avecGardes` doit l'appliquer à la lecture.
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lignes: {} as Record<string, Record<string, unknown>> }));

vi.mock("server-only", () => ({}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "equipe.garde_demandes" },
  interrupteurEquipeActif: async () => true,
}));
vi.mock("@/server/equipe/demandes/garde-repository", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/demandes/garde-repository")>()),
  lireGarde: async (id: string) => h.lignes[id] ?? null,
}));

import { avecGardes, avecOrigineDesDoublons } from "../garde-lecture";
import type { DemandeEspace } from "../types";

const PROMESSE = new Date("2026-12-20T10:00:00Z");
const garde = (id: string, p: Record<string, unknown> = {}) => ({
  id,
  majAt: new Date(),
  regime: "garde_v3",
  gardeJusquAt: new Date("2026-12-22T17:00:00Z"),
  promesseClientAt: PROMESSE,
  rappelPersonneAt: null,
  rappelPersonneIssue: null,
  repriseAt: null,
  repriseMotif: null,
  siren: "123456789",
  ...p,
});
const demande = (id: string, creeAt: string, g: Record<string, unknown>): DemandeEspace =>
  ({ id, creeAt: new Date(creeAt), garde: g }) as unknown as DemandeEspace;

const OFFRE = demande("offre", "2026-12-16T09:00:00Z", garde("offre"));
const DOUBLON = demande(
  "doublon",
  "2026-12-16T11:00:00Z",
  garde("doublon", { promesseClientAt: null }),
);
const origine = (d: DemandeEspace[], id: string) =>
  d.find((x) => x.id === id)!.garde!.origineRecueAt;

describe("avecOrigineDesDoublons", () => {
  it("même SIREN, vraie offre plus ancienne → sa date", () => {
    expect(origine(avecOrigineDesDoublons([OFFRE, DOUBLON]), "doublon")).toEqual(OFFRE.creeAt);
  });

  it("l'offre elle-même ne reçoit aucune date", () => {
    expect(origine(avecOrigineDesDoublons([OFFRE, DOUBLON]), "offre")).toBeUndefined();
  });

  it("un autre doublon n'est pas une origine", () => {
    const autre = demande(
      "autre",
      "2026-12-16T08:00:00Z",
      garde("autre", { promesseClientAt: null }),
    );
    expect(origine(avecOrigineDesDoublons([autre, DOUBLON]), "doublon")).toBeUndefined();
  });

  it("une offre plus récente n'est pas une origine", () => {
    const recente = demande("recente", "2026-12-16T15:00:00Z", garde("recente"));
    expect(origine(avecOrigineDesDoublons([recente, DOUBLON]), "doublon")).toBeUndefined();
  });

  it("une offre d'un autre SIREN n'est pas une origine", () => {
    const ailleurs = demande(
      "ailleurs",
      "2026-12-16T09:00:00Z",
      garde("ailleurs", { siren: "987654321" }),
    );
    expect(origine(avecOrigineDesDoublons([ailleurs, DOUBLON]), "doublon")).toBeUndefined();
  });

  it("plusieurs offres plus anciennes → la plus récente d'entre elles", () => {
    const vieille = demande("vieille", "2026-12-15T09:00:00Z", garde("vieille"));
    expect(origine(avecOrigineDesDoublons([vieille, OFFRE, DOUBLON]), "doublon")).toEqual(
      OFFRE.creeAt,
    );
  });
});

describe("avecGardes applique l'origine des doublons à la lecture", () => {
  it("le doublon lu porte la date de la demande d'origine", async () => {
    h.lignes = { offre: garde("offre"), doublon: garde("doublon", { promesseClientAt: null }) };
    const brut = [OFFRE, DOUBLON].map(
      ({ garde: _g, ...d }) => ({ ...d, regimeOffre: true }) as DemandeEspace,
    );
    const lues = await avecGardes(brut);
    expect(origine(lues, "doublon")).toEqual(OFFRE.creeAt);
  });
});
