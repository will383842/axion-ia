import { beforeEach, describe, expect, it, vi } from "vitest";

// ─── Mocks hoistés ─────────────────────────────────────────────────────────

const findManyMock = vi.fn();
const createMock = vi.fn();
const revalidatePathMock = vi.fn();
const requireAdminWriteRateLimitedMock = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contenuBesoin: {
      findMany: (args: unknown) => findManyMock(args),
      create: (args: unknown) => createMock(args),
    },
    // La réserve écrit dans une transaction interactive : le client de transaction
    // expose le même `create` simulé.
    $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        contenuBesoin: { create: (args: unknown) => createMock(args) },
      }),
  },
}));

vi.mock("next/cache", () => ({
  revalidatePath: (chemin: string, type?: string) => revalidatePathMock(chemin, type),
}));

vi.mock("../_auth", () => ({
  requireAdminWriteRateLimited: (actionId: string) => requireAdminWriteRateLimitedMock(actionId),
}));

import { ajouterQuestionDirigeant } from "../besoins";

const ADMIN = { userId: "u1", email: "admin@axion-ia.com", role: "admin" };
// Le nom de la ville du siège n'est jamais écrit en clair : il est construit ici.
const VILLE = ["Gre", "noble"].join("");

beforeEach(() => {
  findManyMock.mockReset();
  createMock.mockReset();
  revalidatePathMock.mockReset();
  requireAdminWriteRateLimitedMock.mockReset();
  requireAdminWriteRateLimitedMock.mockResolvedValue(ADMIN);
});

describe("ajouterQuestionDirigeant", () => {
  it("valide, écrit une ligne neuve et revalide la console", async () => {
    findManyMock.mockResolvedValueOnce([]);
    createMock.mockResolvedValueOnce({ id: "besoin-1" });

    const r = await ajouterQuestionDirigeant({
      question: "Comment automatiser les notes de frais dans une PME ?",
    });

    expect(requireAdminWriteRateLimitedMock).toHaveBeenCalledWith("chaine-question-dirigeant");
    expect(r).toEqual({ ok: true, id: "besoin-1" });
    expect(createMock).toHaveBeenCalledWith({
      data: {
        question: "Comment automatiser les notes de frais dans une PME ?",
        intention: null,
        source: "dirigeant-pme",
        sourceRef: "saisie manuelle",
        forceSignal: null,
        statut: "nouveau",
        urlCouverte: null,
        observeLe: expect.any(Date),
      },
    });
    expect(revalidatePathMock).toHaveBeenCalledWith(
      "/[locale]/(admin)/[adminPrefix]/content-gen/chaine-editoriale",
      "page",
    );
  });

  it("refuse une question vide sans écrire", async () => {
    expect(await ajouterQuestionDirigeant({ question: "   " })).toEqual({
      ok: false,
      raison: "vide",
    });
    expect(createMock).not.toHaveBeenCalled();
  });

  it("refuse une donnée personnelle sans écrire (RGPD)", async () => {
    expect(
      await ajouterQuestionDirigeant({
        question: "Écrivez à jean@exemple.fr pour automatiser les notes de frais",
      }),
    ).toEqual({ ok: false, raison: "donnee_personnelle" });
    expect(createMock).not.toHaveBeenCalled();
  });

  it("refuse une question qui viole les règles de marque sans écrire", async () => {
    expect(
      await ajouterQuestionDirigeant({
        question: `Comment se former à l'IA uniquement à ${VILLE} ?`,
      }),
    ).toEqual({ ok: false, raison: "regle_de_marque" });
    expect(createMock).not.toHaveBeenCalled();
  });

  it("ne crée pas de doublon : la même question normalisée est refusée", async () => {
    findManyMock.mockResolvedValueOnce([
      { question: "comment automatiser les notes de frais dans une pme" },
    ]);
    expect(
      await ajouterQuestionDirigeant({
        question: "Comment automatiser les notes de frais dans une PME ?",
      }),
    ).toEqual({ ok: false, raison: "deja_presente" });
    expect(createMock).not.toHaveBeenCalled();
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("rejet de la garde admin : aucune écriture, aucune revalidation", async () => {
    requireAdminWriteRateLimitedMock.mockRejectedValueOnce(new Error("accès refusé"));
    await expect(
      ajouterQuestionDirigeant({
        question: "Comment automatiser les notes de frais dans une PME ?",
      }),
    ).rejects.toThrow("accès refusé");
    expect(findManyMock).not.toHaveBeenCalled();
    expect(createMock).not.toHaveBeenCalled();
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("question d'au moins 8 caractères faite uniquement de mots vides : non insérée", async () => {
    findManyMock.mockResolvedValueOnce([]);
    expect(await ajouterQuestionDirigeant({ question: "le la les un une des" })).toEqual({
      ok: false,
      raison: "non_inseree",
    });
    expect(createMock).not.toHaveBeenCalled();
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("saisie contenant un prix en euros : refusée par la règle de marque", async () => {
    expect(
      await ajouterQuestionDirigeant({
        question: "Combien coûte une formation IA à 1 490 € pour une PME ?",
      }),
    ).toEqual({ ok: false, raison: "regle_de_marque" });
    expect(findManyMock).not.toHaveBeenCalled();
    expect(createMock).not.toHaveBeenCalled();
  });

  it("échec de l'écriture : renvoie erreur_ecriture au lieu de laisser remonter", async () => {
    findManyMock.mockResolvedValueOnce([]);
    createMock.mockRejectedValueOnce(new Error("écriture impossible"));
    expect(
      await ajouterQuestionDirigeant({
        question: "Comment automatiser les notes de frais dans une PME ?",
      }),
    ).toEqual({ ok: false, raison: "erreur_ecriture" });
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });
});
