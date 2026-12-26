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
  emprunt: vi.fn(async (..._a: unknown[]) => false),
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
vi.mock("@/features/apporteurs-reseau/emprunt/garde-acte", () => ({
  refusActeEnEmprunt: m.emprunt,
}));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  avenantActif: async () => null,
  avenantsAcceptes: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-11", () => ({
  contrat2_11Actif: () => false,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => false,
}));
vi.mock("@/features/apporteurs-reseau/documents-prives", async (orig) => ({
  ...(await orig<typeof import("@/features/apporteurs-reseau/documents-prives")>()),
  lireLivret: async () => null,
}));
vi.mock("@/lib/r2-storage", () => ({ getSignedUrlR2: vi.fn(), isR2Configured: () => false }));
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

import MesDocumentsPage from "../../documents/page";
import { BoutonRetirerPhoto } from "../BoutonRetirerPhoto";
import { retirerPhotoCommuneAction } from "../retirer-photo-action";
import { VueDocuments } from "../../_vues/VueDocuments";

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
  m.emprunt.mockResolvedValue(false);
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

  it.each([
    ["dossier en mode restreint", { restreint: true, statut: "contrat_signe" }],
    ["contrat non signé", { restreint: false, statut: "a_completer" }],
  ])("%s : renvoi vers « Retrouver », aucun retrait", async (_cas, sur) => {
    m.dossier.mockResolvedValue({ id: ID_A, prenom: "Camille", nom: "X", ...sur });
    await expect(retirerPhotoCommuneAction(fd(ID_A, "jeton-a"))).rejects.toThrow(
      "REDIRECT:/apporteur/dossier/retrouver",
    );
    expect(m.retirer).not.toHaveBeenCalled();
  });

  it("échec du retrait : « Mes documents » le dit", async () => {
    m.retirer.mockResolvedValue({ etat: "verification_indisponible", message: "" });
    await expect(retirerPhotoCommuneAction(fd(ID_A, "jeton-a"))).rejects.toThrow(
      `REDIRECT:${BASE}/documents?photo=echec`,
    );
    m.retirer.mockRejectedValue(new Error("base"));
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
    await expect(retirerPhotoCommuneAction(fd(ID_A, "jeton-a"))).rejects.toThrow(
      `REDIRECT:${BASE}/documents?photo=echec`,
    );
  });

  it("en emprunt : refus annoncé, aucun retrait", async () => {
    m.emprunt.mockResolvedValue(true);
    await expect(retirerPhotoCommuneAction(fd(ID_A, "jeton-a"))).rejects.toThrow(
      `REDIRECT:${BASE}/documents?photo=emprunt`,
    );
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

describe("la page « Mes documents »", () => {
  it("transmet « ?photo=echec » de l'adresse à la vue", async () => {
    m.fiche.mockResolvedValue({
      id: "m1",
      status: "publie",
      photoEffaceeAt: null,
      erasureRequestedAt: null,
      photoUrl256: "/api/equipe/photo/abc/256",
    });
    const html = renderToStaticMarkup(
      await MesDocumentsPage({
        params: Promise.resolve({ id: ID_A, jeton: "jeton-a" }),
        searchParams: Promise.resolve({ photo: "echec" }),
      }),
    );
    expect(html).toContain("Votre photo n&#x27;a pas pu être retirée.");
  });
});

describe("« Mes documents »", () => {
  const ctx = { mode: "apporteur", id: ID_A, jeton: "jeton-a", base: BASE } as const;
  const fiche = { id: "m1", status: "publie", photoEffaceeAt: null, erasureRequestedAt: null };
  const rendre = async (echecPhoto?: string) =>
    renderToStaticMarkup(
      await VueDocuments({
        ctx,
        dossierId: ID_A,
        sousContrat: true,
        aContratSigne: true,
        ...(echecPhoto !== undefined ? { echecPhoto } : {}),
      }),
    );

  it("avec une photo : le bouton est sur la page ; sans photo : il n'y est pas", async () => {
    m.fiche.mockResolvedValue({ ...fiche, photoUrl256: "/api/equipe/photo/abc/256" });
    expect(await rendre()).toContain("Oui, retirer ma photo");
    m.fiche.mockResolvedValue({ ...fiche, photoUrl256: null });
    expect(await rendre()).not.toContain("retirer ma photo");
  });

  it.each([
    ["echec", "Votre photo n&#x27;a pas pu être retirée."],
    ["emprunt", "Seul l&#x27;apporteur peut retirer sa photo."],
  ])("retour « %s » : message annoncé au-dessus du bouton", async (code, message) => {
    m.fiche.mockResolvedValue({ ...fiche, photoUrl256: "/api/equipe/photo/abc/256" });
    const html = await rendre(code);
    expect(html).toContain('role="alert"');
    expect(html.indexOf(message)).toBeGreaterThan(-1);
    expect(html.indexOf(message)).toBeLessThan(html.indexOf("Oui, retirer ma photo"));
  });

  it("valeur inconnue dans l'adresse : aucun message", async () => {
    m.fiche.mockResolvedValue({ ...fiche, photoUrl256: "/api/equipe/photo/abc/256" });
    expect(await rendre("autre")).not.toContain('role="alert"');
  });
});
