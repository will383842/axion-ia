/**
 * Console des avenants, contrat 2.11 ALLUMÉ (et la preuve qu'éteint, rien ne bouge) : l'avenant proposé (n° 1 ou
 * n° 2) se lit sur la version EN VIGUEUR, la `versionDepart` écrite est cette version, le bon texte et les bonnes
 * empreintes partent, l'e-mail porte la bonne version, et « Proposer à tous » ne mélange jamais les deux avenants.
 *
 * Mutations qui font rougir : lire la version signée au lieu de la version en vigueur (test « 2.6 → 2.8 → 2.11 ») ;
 * oublier le contrôle `numeroAttendu` (test « jamais un mélange ») ; poser `versionCible` dans la charge éteint.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  allume: true,
  apporteurs: [] as Record<string, unknown>[],
  enregistres: new Map<string, unknown[]>(),
  enCours: [] as { apporteurId: string }[],
  declines: [] as { apporteurId: string }[],
  creerProposition: vi.fn(),
  avenantActif: vi.fn(),
  lireAvenantsEnregistres: vi.fn(),
  envoyer: vi.fn(),
  findFirstAvenant: vi.fn(),
  findManyAvenant: vi.fn(),
}));

vi.mock("../pieces", () => ({ piecesDeLAvenantEnregistre: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/r2-storage", () => ({ getObjectBufferR2: vi.fn() }));
vi.mock("../../interrupteur-contrat-2-11", () => ({ contrat2_11Actif: () => h.allume }));
vi.mock("../depot", () => {
  class AvenantErreur extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  }
  return {
    AvenantErreur,
    STATUTS_ACTIFS: ["propose", "accepte", "enregistre"],
    STATUTS_EN_COURS: ["propose", "accepte"],
    avenantActif: (...a: unknown[]) => h.avenantActif(...a),
    creerProposition: (...a: unknown[]) => h.creerProposition(...a),
    lireAvenantsEnregistres: (...a: unknown[]) => h.lireAvenantsEnregistres(...a),
  };
});
vi.mock("../../envois", () => ({ envoyer: (...a: unknown[]) => h.envoyer(...a) }));
vi.mock("../../jeton", () => ({ urlDossier: () => "https://exemple.test/apporteur/dossier/x/J" }));
vi.mock("../../registre-apporteur-actif", () => ({
  entrepriseApporteurBloquee: async () => false,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        h.apporteurs.find((a) => a["id"] === where.id) ?? null,
      findMany: async () => h.apporteurs,
    },
    apporteurAvenant: {
      findFirst: (...a: unknown[]) => h.findFirstAvenant(...a),
      findMany: (...a: unknown[]) => h.findManyAvenant(...a),
      updateMany: vi.fn(),
    },
  },
}));

import {
  enregistrerAcceptationAvenant,
  relancerAvenant,
  lireAvenantPourLaConsole,
  lireEligiblesAvenant,
  proposerAvenant,
  proposerAvenantATous,
} from "../console";
import { piecesDeLAvenantEnregistre } from "../pieces";
import { prisma } from "@/lib/prisma";
import { TEXTE_AVENANT_2_8, TEXTE_AVENANT_SHA256, TEXTE_CONTRAT_SHA256 } from "../console-texte";
import {
  TEXTE_AVENANT_2_11,
  TEXTE_AVENANT_2_11_SHA256,
  TEXTE_CONTRAT_2_11_SHA256,
} from "../texte-avenant-2-11";

const ID_26 = "11111111-1111-4111-8111-111111111111"; // signé 2.6, aucun avenant
const ID_26_N1 = "22222222-2222-4222-8222-222222222222"; // signé 2.6, avenant n° 1 enregistré
const ID_29 = "33333333-3333-4333-8333-333333333333"; // signé 2.9
const ID_210 = "44444444-4444-4444-8444-444444444444"; // signé 2.10

const apporteur = (id: string, version: string) => ({
  id,
  statut: "signe",
  signeParSocieteAt: new Date("2026-10-05T00:00:00Z"),
  resilieAt: null,
  siren: "123456789",
  signatureApporteur: { version },
  prenom: "Camille",
  nom: id.slice(0, 4),
  email: "camille@exemple.fr",
  versionLien: 1,
  creeAt: new Date("2026-01-01T00:00:00Z"),
});

beforeEach(() => {
  vi.clearAllMocks();
  h.allume = true;
  h.apporteurs = [
    apporteur(ID_26, "2.6"),
    apporteur(ID_26_N1, "2.6"),
    apporteur(ID_29, "2.9"),
    apporteur(ID_210, "2.10"),
  ];
  h.enregistres = new Map([
    [
      ID_26_N1,
      [
        {
          apporteurId: ID_26_N1,
          statut: "enregistre",
          versionCible: "2.8",
          enregistreAt: new Date("2026-11-05T09:00:00Z"),
          texteContratSha256: TEXTE_CONTRAT_SHA256,
        },
      ],
    ],
  ]);
  h.enCours = [];
  h.lireAvenantsEnregistres.mockImplementation(async (ids: string[]) => {
    const m = new Map<string, unknown[]>();
    for (const id of ids) if (h.enregistres.has(id)) m.set(id, h.enregistres.get(id) ?? []);
    return m;
  });
  h.declines = [];
  h.findManyAvenant.mockImplementation(async (a: { where?: { statut?: unknown } }) =>
    a?.where?.statut === "decline" ? h.declines : h.enCours,
  );
  h.findFirstAvenant.mockResolvedValue(null);
  h.creerProposition.mockResolvedValue({ id: "L", statut: "propose" });
  h.envoyer.mockResolvedValue("envoye");
});

describe("allumé : l'avenant suit la version en vigueur", () => {
  it("signé 2.6, aucun avenant : avenant n° 1 (2.8), textes du n° 1", async () => {
    expect(await proposerAvenant(ID_26)).toMatchObject({ ok: true });
    expect(h.creerProposition).toHaveBeenCalledWith({
      apporteurId: ID_26,
      versionCible: "2.8",
      versionDepart: "2.6",
      texteAvenant: TEXTE_AVENANT_2_8,
      texteAvenantSha256: TEXTE_AVENANT_SHA256,
      texteContratSha256: TEXTE_CONTRAT_SHA256,
    });
    expect(h.envoyer.mock.calls[0]?.[0].payload).toMatchObject({
      versionSignee: "2.6",
      versionCible: "2.8",
    });
  });

  it("signé 2.6 → 2.8 par l'avenant n° 1 : avenant n° 2 (2.11), départ 2.8, textes du n° 2", async () => {
    expect(await proposerAvenant(ID_26_N1)).toMatchObject({
      ok: true,
      message: expect.stringContaining("n° 2"),
    });
    expect(h.creerProposition).toHaveBeenCalledWith({
      apporteurId: ID_26_N1,
      versionCible: "2.11",
      versionDepart: "2.8",
      texteAvenant: TEXTE_AVENANT_2_11,
      texteAvenantSha256: TEXTE_AVENANT_2_11_SHA256,
      texteContratSha256: TEXTE_CONTRAT_2_11_SHA256,
    });
    const e = h.envoyer.mock.calls[0]?.[0];
    expect(e.gabarit).toBe("apporteur-avenant-propose");
    expect(e.payload).toMatchObject({ versionSignee: "2.8", versionCible: "2.11" });
    expect(e.payload.gabaritRepli).toBe("apporteur-lien-espace");
  });

  it("signé 2.9 : avenant n° 2 ; signé 2.10 : rien, rien n'est écrit ni envoyé", async () => {
    expect(await proposerAvenant(ID_29)).toMatchObject({ ok: true });
    expect(h.creerProposition.mock.calls[0]?.[0]).toMatchObject({
      versionCible: "2.11",
      versionDepart: "2.9",
    });
    h.creerProposition.mockClear();
    h.envoyer.mockClear();
    expect(await proposerAvenant(ID_210)).toMatchObject({ ok: false });
    expect(h.creerProposition).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("la fiche annonce l'avenant à proposer", async () => {
    const v = await lireAvenantPourLaConsole(ID_26_N1);
    expect(v?.aProposer).toEqual({ numero: 2, versionCible: "2.11" });
    expect(v?.eligibilite).toBe(true);
    const v210 = await lireAvenantPourLaConsole(ID_210);
    expect(v210?.aProposer).toBeNull();
    expect(v210?.eligibilite).toBe(false);
  });

  it("une ligne EN COURS : la fiche ne propose rien", async () => {
    h.findFirstAvenant.mockResolvedValue({
      id: "L2",
      statut: "propose",
      versionCible: "2.11",
      proposeAt: new Date(),
      relanceAt: null,
      accepteAt: null,
      enregistreAt: null,
      preuve: null,
      pdfCle: null,
    });
    expect((await lireAvenantPourLaConsole(ID_26_N1))?.aProposer).toBeNull();
  });

  it("n° 1 enregistré et n° 2 proposé : la fiche rend aussi le n° 1 enregistré (version en vigueur réelle)", async () => {
    const propose = {
      id: "L2",
      statut: "propose",
      versionCible: "2.11",
      proposeAt: new Date(),
      relanceAt: null,
      accepteAt: null,
      enregistreAt: null,
      preuve: null,
      pdfCle: null,
    };
    const enregistreAt = new Date("2026-11-05T09:00:00Z");
    h.findFirstAvenant
      .mockResolvedValueOnce(propose)
      .mockResolvedValueOnce({ id: "L1", statut: "enregistre", versionCible: "2.8", enregistreAt });
    const v = await lireAvenantPourLaConsole(ID_26_N1);
    expect(v?.ligne?.versionCible).toBe("2.11");
    expect(v?.precedentEnregistre).toEqual({ versionCible: "2.8", enregistreAt });
    // La lecture du précédent exclut la ligne la plus récente et ne prend que les enregistrées.
    expect(h.findFirstAvenant.mock.calls[1]?.[0]).toMatchObject({
      where: { apporteurId: ID_26_N1, statut: "enregistre", NOT: { id: "L2" } },
    });
  });

  it("ligne la plus récente enregistrée (ou aucune ligne) : pas de précédent à lire", async () => {
    h.findFirstAvenant.mockResolvedValueOnce({
      id: "L1",
      statut: "enregistre",
      versionCible: "2.8",
      proposeAt: new Date(),
      relanceAt: null,
      accepteAt: null,
      enregistreAt: new Date(),
      preuve: null,
      pdfCle: null,
    });
    const v = await lireAvenantPourLaConsole(ID_26_N1);
    expect(v?.precedentEnregistre).toBeNull();
    expect(h.findFirstAvenant).toHaveBeenCalledTimes(1);
  });
});

describe("allumé : « Proposer à tous » ne mélange jamais les deux avenants", () => {
  it("l'aperçu d'un avenant ne liste que ses éligibles, avec la version en vigueur", async () => {
    expect((await lireEligiblesAvenant(1)).map((e) => e.id)).toEqual([ID_26]);
    expect(await lireEligiblesAvenant(2)).toEqual([
      expect.objectContaining({ id: ID_26_N1, versionSignee: "2.8" }),
      expect.objectContaining({ id: ID_29, versionSignee: "2.9" }),
    ]);
    expect(await lireEligiblesAvenant()).toEqual([]);
  });

  it("une ligne en cours exclut ; une ligne enregistrée n'exclut plus", async () => {
    h.enCours = [{ apporteurId: ID_29 }];
    expect((await lireEligiblesAvenant(2)).map((e) => e.id)).toEqual([ID_26_N1]);
  });

  it("un apporteur qui a décliné le n° 2 n'est pas dans « Proposer à tous » ; l'équipe peut le lui proposer seule", async () => {
    h.declines = [{ apporteurId: ID_29 }];
    expect((await lireEligiblesAvenant(2)).map((e) => e.id)).toEqual([ID_26_N1]);
    const r = await proposerAvenantATous(2);
    expect(r).toMatchObject({ ok: true, proposes: 1 });
    expect(h.creerProposition.mock.calls.map(([e]) => e.apporteurId)).toEqual([ID_26_N1]);
    // un par un : toujours possible
    expect(await proposerAvenant(ID_29, 2)).toMatchObject({ ok: true });
  });

  it("le refus du n° 1 n'exclut pas du n° 2 ; « Proposer à tous » du n° 1 est inchangé", async () => {
    // un refus ne porte jamais sur autre chose que sa propre cible (la requête filtre sur 2.11)
    await lireEligiblesAvenant(1);
    expect(h.findManyAvenant.mock.calls.some(([a]) => a?.where?.statut === "decline")).toBe(false);
  });

  it("proposer à tous le n° 2 : seuls des n° 2 sont écrits", async () => {
    const r = await proposerAvenantATous(2);
    expect(r).toMatchObject({ ok: true, proposes: 2, enEchec: 0 });
    for (const [e] of h.creerProposition.mock.calls) expect(e.versionCible).toBe("2.11");
  });

  it("sans numéro : refus, rien n'est écrit", async () => {
    expect(await proposerAvenantATous()).toMatchObject({ ok: false });
    expect(h.creerProposition).not.toHaveBeenCalled();
  });

  it("un apporteur devenu éligible à l'AUTRE avenant entre l'aperçu et le clic : rien n'est écrit pour lui", async () => {
    expect(await proposerAvenant(ID_26, 2)).toMatchObject({ ok: false });
    expect(await proposerAvenant(ID_26_N1, 1)).toMatchObject({ ok: false });
    expect(h.creerProposition).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});

describe("éteint : le chemin d'avant, sans lecture ni champ nouveau", () => {
  beforeEach(() => {
    h.allume = false;
    h.avenantActif.mockResolvedValue(null);
  });
  it("signé 2.6 : avenant 2.8 comme avant ; charge sans `versionCible` ; aucune lecture des avenants enregistrés", async () => {
    expect(await proposerAvenant(ID_26)).toEqual({
      ok: true,
      message: "Avenant proposé, e-mail en file.",
    });
    expect(h.creerProposition.mock.calls[0]?.[0]).toMatchObject({
      versionCible: "2.8",
      versionDepart: "2.6",
    });
    expect(h.envoyer.mock.calls[0]?.[0].payload).not.toHaveProperty("versionCible");
    expect(h.lireAvenantsEnregistres).not.toHaveBeenCalled();
  });
  it("signé 2.6 passé en 2.8, ou 2.9 : rien, comme avant", async () => {
    expect(await proposerAvenant(ID_29)).toMatchObject({
      ok: false,
      message: "Cet apporteur n'est pas éligible à l'avenant 2.8.",
    });
    expect(h.creerProposition).not.toHaveBeenCalled();
  });
  it("la fiche n'a pas de champ `aProposer`", async () => {
    const v = await lireAvenantPourLaConsole(ID_26);
    expect(v).not.toHaveProperty("aProposer");
    expect(v).not.toHaveProperty("precedentEnregistre");
  });
  it("une ligne en cours : une seule lecture d'avenant, comme avant", async () => {
    h.findFirstAvenant.mockResolvedValue({
      id: "L2",
      statut: "propose",
      versionCible: "2.8",
      proposeAt: new Date(),
      relanceAt: null,
      accepteAt: null,
      enregistreAt: null,
      preuve: null,
      pdfCle: null,
    });
    await lireAvenantPourLaConsole(ID_26);
    expect(h.findFirstAvenant).toHaveBeenCalledTimes(1);
  });
  it("« Proposer à tous » : la lecture d'avant, le numéro ignoré", async () => {
    expect((await lireEligiblesAvenant(2)).map((e) => e.id)).toEqual([ID_26, ID_26_N1]);
  });

  describe("une ligne 2.11 déjà écrite, interrupteur éteint", () => {
    const ligne = (statut: string, extra: Record<string, unknown> = {}) => ({
      id: "L9",
      statut,
      versionDepart: "2.9",
      versionCible: "2.11",
      proposeAt: new Date("2026-01-01T00:00:00Z"),
      relanceAt: null,
      accepteAt: null,
      enregistreAt: null,
      pdfCle: "cle.pdf",
      ...extra,
    });
    it("enregistrer un n° 2 accepté : l'e-mail porte la version 2.11, pas 2.8", async () => {
      h.avenantActif.mockResolvedValue(ligne("accepte"));
      vi.mocked(piecesDeLAvenantEnregistre).mockResolvedValue({ ok: true, pieces: [] } as never);
      vi.mocked(prisma.apporteurAvenant.updateMany).mockResolvedValue({ count: 1 } as never);
      expect(await enregistrerAcceptationAvenant(ID_29)).toMatchObject({ ok: true });
      expect(h.envoyer.mock.calls[0]?.[0].payload).toMatchObject({
        versionCible: "2.11",
        versionSignee: "2.9",
      });
    });
    it("une ligne n° 1 garde exactement sa charge d'avant (aucune version)", async () => {
      h.avenantActif.mockResolvedValue(
        ligne("accepte", { versionDepart: "2.6", versionCible: "2.8" }),
      );
      vi.mocked(piecesDeLAvenantEnregistre).mockResolvedValue({ ok: true, pieces: [] } as never);
      vi.mocked(prisma.apporteurAvenant.updateMany).mockResolvedValue({ count: 1 } as never);
      await enregistrerAcceptationAvenant(ID_26);
      expect(h.envoyer.mock.calls[0]?.[0].payload).not.toHaveProperty("versionCible");
    });
    it("relancer un n° 2 proposé : refus clair, rien n'est écrit, rien ne part", async () => {
      h.avenantActif.mockResolvedValue(ligne("propose"));
      const r = await relancerAvenant(ID_29, new Date("2026-03-01T00:00:00Z"));
      expect(r).toMatchObject({ ok: false });
      expect(r.message).toMatch(/2\.11/);
      expect(prisma.apporteurAvenant.updateMany).not.toHaveBeenCalled();
      expect(h.envoyer).not.toHaveBeenCalled();
    });
    it("relancer un n° 1 proposé : comme avant", async () => {
      h.avenantActif.mockResolvedValue(
        ligne("propose", { versionDepart: "2.6", versionCible: "2.8" }),
      );
      vi.mocked(prisma.apporteurAvenant.updateMany).mockResolvedValue({ count: 1 } as never);
      expect(await relancerAvenant(ID_26, new Date("2026-03-01T00:00:00Z"))).toMatchObject({
        ok: true,
      });
      expect(h.envoyer.mock.calls[0]?.[0].payload).not.toHaveProperty("versionCible");
    });
  });
});

describe("la version montrée à l'aperçu doit être celle en vigueur au clic", () => {
  it("« Proposer à tous » n° 2 : interrupteur éteint depuis l'aperçu, rien n'est écrit ni envoyé", async () => {
    h.allume = false;
    const r = await proposerAvenantATous(2);
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("a changé") });
    expect(h.creerProposition).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("proposition à un seul apporteur : la version affichée n'est plus celle qui partirait", async () => {
    // Aperçu : n° 2 (2.11) pour un signé 2.9 ; au clic, l'interrupteur est éteint → l'avenant n° 1 partirait.
    h.allume = false;
    const eteint = await proposerAvenant(ID_26, undefined, new Date(), "2.11");
    expect(eteint).toMatchObject({ ok: false, message: expect.stringContaining("a changé") });
    // Aperçu : n° 1 (2.8) pour un signé 2.6 ; au clic, allumé et la version en vigueur donne le n° 2.
    h.allume = true;
    const autre = await proposerAvenant(ID_26_N1, undefined, new Date(), "2.8");
    expect(autre).toMatchObject({ ok: false, message: expect.stringContaining("a changé") });
    expect(h.creerProposition).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
    // Même version : la proposition passe.
    expect(await proposerAvenant(ID_29, undefined, new Date(), "2.11")).toMatchObject({ ok: true });
  });

  it("renvoi : la ligne relue n'a plus la version affichée, aucun envoi", async () => {
    h.avenantActif.mockResolvedValue({
      id: "L3",
      statut: "propose",
      versionCible: "2.11",
      versionDepart: "2.9",
      proposeAt: new Date("2026-01-01T00:00:00Z"),
      relanceAt: null,
    });
    const r = await relancerAvenant(ID_29, new Date("2026-03-01T00:00:00Z"), "2.8");
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("a changé") });
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});
