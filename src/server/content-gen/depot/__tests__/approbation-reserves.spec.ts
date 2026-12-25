import { describe, expect, it, vi } from "vitest";
import {
  approuverJobDepose,
  entreeJournalApprobation,
  type JobAApprouver,
  type PortsApprobation,
  type Validateur,
} from "../approbation";
import { lireArguments } from "../approuver";
import { CREATEUR_DEPOT } from "../depot";
import { SUJET } from "./outils";

const MOTIF =
  "Relu à la main : sources vues sur le site officiel, phrases gardées en connaissance.";
const AVEC_RESERVE = {
  title: "T",
  bodyHtml: "<p>Texte.</p>",
  barrieresRelecture: [
    {
      code: "fact-check-claude",
      libelle: "x",
      detail: {
        contredites: 0,
        non_verifiees: 1,
        constats: [{ statut: "non-verifiee", affirmation: "Une phrase non vérifiée." }],
      },
    },
  ],
};
const JOB: JobAApprouver = {
  id: "j1",
  status: "needs_review",
  createdBy: CREATEUR_DEPOT,
  contentType: "blog_from_title",
  sortie: AVEC_RESERVE,
  articleExiste: false,
  qualityScore: 80,
  review: { id: "r1", status: "pending" },
};
const SUPER: Validateur = {
  id: "u1",
  email: "will@axion-ia.com",
  role: "super_admin",
  actif: true,
};

function ports(s: Partial<PortsApprobation> = {}): PortsApprobation {
  return {
    chargerJob: vi.fn(async () => JOB),
    trouverValidateur: vi.fn(async () => SUPER),
    seuilBoucle: async () => 75,
    fileDisponible: () => true,
    faitDementi: vi.fn(async () => null),
    approuver: vi.fn(async () => true),
    enfiler: vi.fn(async () => "enfile" as const),
    journaliser: vi.fn(async () => undefined),
    ...s,
  };
}
const E = { id: "E01", par: "will@axion-ia.com", ecrire: true, malgreReserves: { motif: MOTIF } };
const go = (p: PortsApprobation, e: Record<string, unknown> = {}) =>
  approuverJobDepose(p, [SUJET], { ...E, ...e } as never);

describe("approuver.ts --malgre-reserves --motif", () => {
  it("lireArguments : le motif est obligatoire avec --malgre-reserves, interdit sans", () => {
    expect(lireArguments(["--id", "E01", "--par", "a@b.c", "--malgre-reserves"])).toMatch(/motif/);
    expect(lireArguments(["--id", "E01", "--par", "a@b.c", "--motif", "x"])).toMatch(/motif/);
    expect(
      lireArguments(["--id", "E01", "--par", "a@b.c", "--malgre-reserves", "--motif", MOTIF]),
    ).toMatchObject({ malgreReserves: { motif: MOTIF }, ecrire: false });
    expect(lireArguments(["--id", "E01", "--par", "a@b.c"])).not.toHaveProperty("malgreReserves");
  });
  it("cas nominal : marqueur posé avec l'approbation, preuve des faits jamais simulée", async () => {
    const p = ports();
    const r = await go(p);
    expect(r.issue).toBe("approuve");
    const appel = (p.approuver as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(appel[0]).toBe("r1");
    expect(appel[1]).toBe("u1");
    const opts = appel[2] as { derogation: Record<string, unknown>; notes: string };
    expect(opts.derogation).toMatchObject({ par: "u1", motif: MOTIF });
    expect(JSON.stringify(opts)).not.toContain("factCheckClaudePasse");
    expect(opts.notes).toMatch(/malgré les réserves/i);
    expect(p.journaliser).toHaveBeenCalledWith(
      expect.objectContaining({
        derogation: expect.objectContaining({
          motif: MOTIF,
          phrases: ["Une phrase non vérifiée."],
        }),
      }),
    );
  });
  it("rôle insuffisant (admin, editor) : refus, rien d'écrit", async () => {
    for (const role of ["admin", "editor"]) {
      const p = ports({ trouverValidateur: vi.fn(async () => ({ ...SUPER, role })) });
      const r = await go(p);
      expect(r.issue).toBe("refuse");
      expect(r.motifs.join(" ")).toMatch(/super_admin/);
      expect(p.approuver).not.toHaveBeenCalled();
    }
  });
  it("motif absent ou trop court : refus", async () => {
    for (const motif of ["", "court"]) {
      const p = ports();
      const r = await go(p, { malgreReserves: { motif } });
      expect(r.issue).toBe("refuse");
      expect(p.approuver).not.toHaveBeenCalled();
    }
  });
  it("contredite, vérification absente : refus", async () => {
    const contredite = JSON.parse(JSON.stringify(AVEC_RESERVE));
    contredite.barrieresRelecture[0].detail.contredites = 1;
    for (const sortie of [contredite, { title: "x" }, null]) {
      const p = ports({ chargerJob: vi.fn(async () => ({ ...JOB, sortie })) });
      const r = await go(p);
      expect(r.issue).toBe("refuse");
      expect(p.approuver).not.toHaveBeenCalled();
    }
  });
  it("essai à blanc : n'écrit rien", async () => {
    const p = ports();
    const r = await go(p, { ecrire: false });
    expect(r.issue).toBe("essai");
    expect(p.approuver).not.toHaveBeenCalled();
  });
  it("le journal garde l'action d'approbation et ajoute motif, phrases, personne, date", () => {
    const e = entreeJournalApprobation({
      reviewId: "r1",
      validateurId: "u1",
      jobId: "j1",
      cle: "c",
      derogation: {
        par: "u1",
        parEmail: "will@axion-ia.com",
        motif: MOTIF,
        le: "2026-12-06T10:00:00.000Z",
        nonVerifiees: 1,
        phrases: ["P"],
        empreinte: "e",
        empreinteReserves: "r",
      },
    });
    expect(e.entree.action).toBe("content-gen.review.approve-malgre-reserves");
    expect(e.entree.changes).toMatchObject({
      motif: MOTIF,
      phrasesNonVerifiees: ["P"],
      derogationLe: "2026-12-06T10:00:00.000Z",
      validateurId: "u1",
    });
  });
});
