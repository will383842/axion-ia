/**
 * @vitest-environment node
 *
 * État `accord_a_renouveler` : fiche `a_valider`, `en_apercu` ou `brouillon` dont l'accord n'est pas le v2.
 * Pré-remplissage depuis la dernière soumission v1 ; un brouillon réel prime ; aucune écriture.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  tm: { findUnique: vi.fn() },
  sub: { findFirst: vi.fn() },
  retrait: vi.fn(),
  brouillon: vi.fn(),
  refus: vi.fn(),
  amelioration: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMember: m.tm, teamQuestionnaireSubmission: m.sub },
}));
vi.mock("@/server/equipe/textes/demander", () => ({ lireEtatAmelioration: m.amelioration }));
vi.mock("../retrait", () => ({ retraitDe: m.retrait }));
vi.mock("../page-equipe-brouillon", () => ({ lireBrouillon: m.brouillon }));
vi.mock("../page-equipe-refus", () => ({ refusActif: m.refus }));
vi.mock("../page-equipe-regles", async (orig) => ({
  ...(await orig<typeof import("../page-equipe-regles")>()),
  peutDemanderSaPage: () => true,
}));

import { lireVuePageEquipeV2 } from "../page-equipe-lecture";

const V1 = "team-publication-apporteur-v1";
const V2 = "team-publication-apporteur-v2";
const fiche = (over: Record<string, unknown> = {}) => ({
  id: "fiche-1",
  status: "a_valider",
  slug: "julie",
  firstName: "Julie",
  photoStoragePath: "originaux/x",
  photoRefusMotif: null,
  withdrawnAt: null,
  publicationConsentVersion: V1,
  afficherVille: true,
  ...over,
});
const lire = () => lireVuePageEquipeV2({ id: "d1", statut: "signe" } as never);

beforeEach(() => {
  vi.resetAllMocks();
  m.retrait.mockResolvedValue(null);
  m.brouillon.mockResolvedValue(null);
  m.refus.mockResolvedValue(null);
  m.amelioration.mockResolvedValue({ etat: "aucune", motif: null, demandeLe: null });
  m.sub.findFirst.mockResolvedValue({
    answers: {
      commun: { prenom: "Julie", langues: ["français"] },
      categorie: { metier_precedent: "Comptable", promesse: "jamais reprise" },
    },
  });
});

describe("accord à renouveler", () => {
  it.each(["a_valider", "en_apercu", "brouillon"])(
    "fiche %s avec l'accord v1 : accord_a_renouveler, réponses v1 remises en forme",
    async (status) => {
      m.tm.findUnique.mockResolvedValue(fiche({ status }));
      const v = await lire();
      expect(v.etat).toBe("accord_a_renouveler");
      expect(v.preRemplissage?.reponses).toMatchObject({
        prenom: "Julie",
        langues: "français",
        etape_1_texte: "Comptable",
      });
      expect(v.preRemplissage?.reponses).not.toHaveProperty("promesse");
      expect(v.preRemplissage?.afficherVille).toBe(true);
      expect(v.preRemplissage?.aUnePhoto).toBe(true);
    },
  );

  it("la lecture se limite aux soumissions v1, les plus récentes d'abord", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    await lire();
    expect(m.sub.findFirst.mock.calls[0]![0]).toMatchObject({
      where: { memberId: "fiche-1", questionnaireVersion: "v1" },
      orderBy: { submittedAt: "desc" },
    });
  });

  it("(b) fiche avec l'accord v2 : pas d'état à renouveler", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ publicationConsentVersion: V2 }));
    expect((await lire()).etat).toBe("en_relecture");
    m.tm.findUnique.mockResolvedValue(
      fiche({ status: "en_apercu", publicationConsentVersion: V2 }),
    );
    expect((await lire()).etat).toBe("apercu_pret");
  });

  describe("état détaillé de l'aperçu (B2c1)", () => {
    const apercu = () =>
      m.tm.findUnique.mockResolvedValue(
        fiche({ status: "en_apercu", publicationConsentVersion: V2 }),
      );
    const il_y_a = (s: number) => new Date(Date.now() - s * 1000);
    it.each([
      ["en_attente", 10, "preparation"],
      ["en_cours", 179, "preparation"],
      ["en_cours", 181, "apercu_repli"],
      ["repli", 5, "apercu_repli"],
      ["eteinte", 5, "apercu_repli"],
      ["terminee", 5, "apercu_pret"],
      ["terminee_partielle", 5, "apercu_pret"],
      ["aucune", 0, "apercu_pret"],
    ])("amélioration %s depuis %i s : %s", async (etat, secondes, attendu) => {
      apercu();
      m.amelioration.mockResolvedValue({ etat, motif: null, demandeLe: il_y_a(secondes) });
      expect((await lire()).etat).toBe(attendu);
    });
  });

  it("fiche publiée : jamais renouvelée par cet écran", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ status: "publie" }));
    expect((await lire()).etat).toBe("en_ligne");
  });

  it("un brouillon existant prime sur les réponses v1", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    m.brouillon.mockResolvedValue({
      reponses: { prenom: "Camille" },
      afficherVille: false,
      aUnePhoto: false,
      photoAvertissement: null,
      majAt: new Date(),
    });
    const v = await lire();
    expect(v.etat).toBe("accord_a_renouveler");
    expect(v.brouillon?.reponses["prenom"]).toBe("Camille");
    expect(v.preRemplissage).toBeNull();
    expect(m.sub.findFirst).not.toHaveBeenCalled();
  });

  it("aucune soumission v1 : formulaire vide, état conservé", async () => {
    m.tm.findUnique.mockResolvedValue(fiche());
    m.sub.findFirst.mockResolvedValue(null);
    const v = await lire();
    expect(v.etat).toBe("accord_a_renouveler");
    expect(v.preRemplissage).toBeNull();
  });
});
