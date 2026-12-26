/**
 * Lot 1-F : retirer sa photo reste toujours possible (nouvel espace éteint, compteur technique en panne), et le bouton
 * de l'espace actuel n'apparaît que pour l'apporteur, sur SA photo. Le limiteur est le VRAI, sur un Redis en panne.
 * Données fictives.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID_A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ID_B = "7a2d3b4c-5e6f-4071-9b8c-0d1e2f3a4b5c";
const BASE = `/apporteur/dossier/${ID_A}/jeton-a`;

const m = vi.hoisted(() => ({
  dossier: vi.fn(),
  retirer: vi.fn(),
  v10: vi.fn(() => false),
  fiche: vi.fn(),
  photo: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECT:${u}`);
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Pour: m.v10,
}));
vi.mock("@/features/apporteurs-reseau/signature-regles", () => ({
  etatDeLaPage: (s: string) => (s === "contrat_signe" ? "signe" : "autre"),
}));
vi.mock("@/lib/redis", () => ({
  redis: new Proxy(
    {},
    {
      get: () => () => {
        throw new Error("Redis en panne");
      },
    },
  ),
}));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: vi.fn() }));
vi.mock("@/server/equipe/photo-auto/circuit", () => ({ retirerPhotoParLaPersonne: m.retirer }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMember: { findUnique: m.fiche }, teamMemberPhoto: { findFirst: m.photo } },
}));

import { BoutonRetirerPhoto } from "../BoutonRetirerPhoto";
import { retirerPhotoCommuneAction } from "../retirer-photo-action";

const fd = (id: string, jeton: string) => {
  const f = new FormData();
  f.set("id", id);
  f.set("jeton", jeton);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  m.v10.mockReturnValue(false);
  m.dossier.mockImplementation(async (id: string, jeton: string) =>
    id === ID_A && jeton === "jeton-a"
      ? { id: ID_A, statut: "contrat_signe", prenom: "Camille", nom: "X" }
      : null,
  );
  m.retirer.mockResolvedValue({ etat: "retiree_par_moi", message: "" });
  m.photo.mockResolvedValue(null);
});

describe("retirerPhotoCommuneAction", () => {
  it("nouvel espace éteint et compteur en panne : la photo est retirée, retour à « Mes documents »", async () => {
    await expect(retirerPhotoCommuneAction(fd(ID_A, "jeton-a"))).rejects.toThrow(
      `REDIRECT:${BASE}/documents`,
    );
    expect(m.retirer.mock.calls).toEqual([
      [
        {
          dossier: { id: ID_A, prenom: "Camille", nom: "X" },
        },
      ],
    ]);
  });

  it("deux apporteurs : le lien de l'un ne retire pas la photo de l'autre", async () => {
    for (const [id, jeton] of [
      [ID_B, "jeton-a"],
      [ID_A, "jeton-b"],
    ] as const) {
      await expect(retirerPhotoCommuneAction(fd(id, jeton))).rejects.toThrow(
        "REDIRECT:/apporteur/dossier/retrouver",
      );
    }
    expect(m.retirer).not.toHaveBeenCalled();
  });
});

describe("BoutonRetirerPhoto", () => {
  const ctx = { mode: "apporteur", id: ID_A, jeton: "jeton-a", base: BASE } as const;
  const rendre = async () => {
    const el = await BoutonRetirerPhoto({ ctx, dossierId: ID_A, sousContrat: true });
    return el ? renderToStaticMarkup(el) : "";
  };
  const fiche = { id: "m1", status: "publie", photoEffaceeAt: null, erasureRequestedAt: null };

  it("avec une photo : le bouton est là, lu sur la fiche de CE dossier", async () => {
    m.fiche.mockResolvedValue({ ...fiche, photoUrl256: "/api/equipe/photo/abc/256" });
    expect(await rendre()).toContain("Retirer ma photo");
    expect(m.fiche.mock.calls[0]![0].where).toEqual({ apporteurReseauId: ID_A });
  });

  it("sans photo, sans fiche, ou lecture en échec : rien", async () => {
    m.fiche.mockResolvedValue({ ...fiche, photoUrl256: null });
    expect(await rendre()).toBe("");
    m.fiche.mockResolvedValue(null);
    expect(await rendre()).toBe("");
    m.fiche.mockRejectedValue(new Error("base"));
    expect(await rendre()).toBe("");
  });

  it("juste après le retrait : la page le confirme", async () => {
    m.fiche.mockResolvedValue({ ...fiche, photoUrl256: null });
    m.photo.mockResolvedValue({ id: "p1" });
    expect(await rendre()).toContain("Votre photo est retirée.");
  });

  it("en console : jamais de bouton, aucune lecture", async () => {
    const el = await BoutonRetirerPhoto({
      ctx: { mode: "console", id: ID_A, base: "/fr/x" },
      dossierId: ID_A,
      sousContrat: true,
    });
    expect(el).toBeNull();
    expect(m.fiche).not.toHaveBeenCalled();
  });
});
