import { beforeEach, describe, expect, it, vi } from "vitest";

const { verifierPlafonds, enregistrerCout, lireTextesEnVigueur } = vi.hoisted(() => ({
  verifierPlafonds: vi.fn(),
  enregistrerCout: vi.fn(),
  lireTextesEnVigueur: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/equipe/textes/plafonds", () => ({ verifierPlafonds, enregistrerCout }));
vi.mock("@/server/equipe/textes/lecture", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/equipe/textes/lecture")>()),
  lireTextesEnVigueur,
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  interrupteurEquipeActif: vi.fn(),
  CLES_EQUIPE: { redactionV3: "equipe.redaction_v3" },
}));

import { createHash } from "node:crypto";
import { interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { executerAmelioration, type DepsAmelioration } from "../ameliorer";

const ORIGINE = "Je présente la Journée IA aux artisans de Nantes avec un chatbot et la veille.";
const AMELIORE = "Je présente la Journée IA aux artisans de Nantes, avec un chatbot et la veille.";
const EXEMPLES = ["chatbot de service client le soir", "veille des appels d'offres publics"];

function fabrique(voisins: Array<{ id: string; slug: string }>) {
  const db = {
    teamPageAmelioration: {
      findUnique: vi.fn().mockResolvedValue({ id: "a1", memberId: "m1", etat: "en_attente" }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn().mockResolvedValue({}),
    },
    teamMember: {
      findUnique: vi.fn().mockResolvedValue({
        id: "m1",
        slug: "thomas",
        firstName: "Thomas",
        category: "apporteur",
        citySlug: "nantes",
        departmentCode: "44",
        locationLabel: "Nantes",
        afficherVille: true,
        status: "brouillon",
        jobTitle: "",
        bioMd: null,
        categoryAnswers: {
          commun: { presenteeComme: "collaborateur" },
          categorie: { chemin_ia: ORIGINE },
        },
      }),
      findMany: vi.fn().mockResolvedValue(voisins),
      update: vi.fn().mockResolvedValue({}),
    },
    teamMemberTexte: { create: vi.fn().mockResolvedValue({ id: "t" }) },
    teamMemberEvent: { create: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn(),
  };
  db.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(db));
  const modele = vi
    .fn()
    .mockResolvedValueOnce({
      texte: JSON.stringify({ sections: { chemin_ia: AMELIORE } }),
      jetonsEntree: 100,
      jetonsSortie: 50,
    })
    .mockResolvedValueOnce({
      texte: JSON.stringify({ sections: { chemin_ia: { fidele: true, constats: [] } } }),
      jetonsEntree: 100,
      jetonsSortie: 50,
    });
  const tirerExemples = vi.fn((slug: string) =>
    slug === "thomas" || slug === "jumeau" ? EXEMPLES : ["tableau de bord central des chantiers"],
  );
  const deps = {
    db,
    appelerModele: modele,
    interrupteurActif: vi.fn().mockResolvedValue(true),
    interrupteurRedactionChoix: async () => false,
    tirerExemples,
  } as unknown as DepsAmelioration;
  return { db, modele, deps, tirerExemples };
}

beforeEach(() => {
  vi.clearAllMocks();
  verifierPlafonds.mockResolvedValue({ ok: true });
  enregistrerCout.mockResolvedValue(undefined);
  lireTextesEnVigueur.mockResolvedValue({});
  vi.mocked(interrupteurEquipeActif).mockImplementation(
    async (cle: string) => cle === "equipe.redaction_v3",
  );
});

describe("amélioration v3 (lot D)", () => {
  it("transmet tirerExemples(slug) à la consigne et trace version + empreinte", async () => {
    const { db, modele, deps, tirerExemples } = fabrique([]);
    expect(await executerAmelioration("a1", deps)).toBe("terminee");
    expect(tirerExemples).toHaveBeenCalledWith("thomas");
    const systeme: string = modele.mock.calls[0]![0].systeme;
    expect(systeme).toContain("<exemples>");
    expect(systeme).toContain("chatbot de service client le soir");
    const trace = db.teamMemberEvent.create.mock.calls
      .map((c) => c[0].data)
      .find((d) => d.action === "texte_ameliore");
    expect(trace.details.version_consigne).toBe("pc-redaction-v3.1");
    expect(trace.details.empreinte_consigne).toBe(
      createHash("sha256").update(systeme).digest("hex"),
    );
  });
  it("alerte de diversité : constat consigné, rien de bloqué", async () => {
    const { db, deps } = fabrique([
      { id: "m2", slug: "autre" },
      { id: "m3", slug: "jumeau" },
    ]);
    expect(await executerAmelioration("a1", deps)).toBe("terminee");
    expect(db.teamMember.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          departmentCode: "44",
          id: { not: "m1" },
          erasureRequestedAt: null,
          status: { in: ["publie", "a_valider"] },
        },
      }),
    );
    const alertes = db.teamMemberEvent.create.mock.calls
      .map((c) => c[0].data)
      .filter((d) => d.action === "alerte_diversite_exemples");
    expect(alertes).toHaveLength(1);
    expect(alertes[0].details).toMatchObject({ voisin: "m3", similarite: 1 });
    expect(db.teamMemberTexte.create).toHaveBeenCalledTimes(1);
  });
  it("une panne de la comparaison ne bloque rien", async () => {
    const { db, deps } = fabrique([{ id: "m3", slug: "jumeau" }]);
    db.teamMember.findMany.mockRejectedValue(new Error("base"));
    expect(await executerAmelioration("a1", deps)).toBe("terminee");
  });
  it("pas de voisin semblable : aucune alerte", async () => {
    const { db, deps } = fabrique([{ id: "m2", slug: "autre" }]);
    await executerAmelioration("a1", deps);
    expect(
      db.teamMemberEvent.create.mock.calls.some(
        (c) => c[0].data.action === "alerte_diversite_exemples",
      ),
    ).toBe(false);
  });
});
