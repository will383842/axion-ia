import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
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

const JOB: JobAApprouver = {
  id: "j1",
  status: "needs_review",
  createdBy: CREATEUR_DEPOT,
  contentType: "blog_from_title",
  sortie: { factCheckClaudePasse: true, bodyHtml: "<p>Texte neutre.</p>" },
  articleExiste: false,
  qualityScore: 80,
  review: { id: "r1", status: "pending" },
};
const ADMIN: Validateur = { id: "u1", email: "a@axion-ia.com", role: "admin", actif: true };

function ports(s: Partial<PortsApprobation> = {}): PortsApprobation {
  return {
    chargerJob: vi.fn(async () => JOB),
    trouverValidateur: vi.fn(async () => ADMIN),
    seuilBoucle: async () => 75,
    fileDisponible: () => true,
    faitDementi: vi.fn(async () => null),
    approuver: vi.fn(async () => true),
    enfiler: vi.fn(async () => "enfile" as const),
    journaliser: vi.fn(async () => undefined),
    ...s,
  };
}
const ENTREE = { id: "E01", par: "a@axion-ia.com", ecrire: true };
const PLAN = [SUJET];

describe("approuverJobDepose", () => {
  it("essai à blanc par défaut : n'écrit rien, n'enfile rien", async () => {
    const p = ports();
    const r = await approuverJobDepose(p, PLAN, { ...ENTREE, ecrire: false });
    expect(r.issue).toBe("essai");
    expect(p.approuver).not.toHaveBeenCalled();
    expect(p.enfiler).not.toHaveBeenCalled();
    expect(p.journaliser).not.toHaveBeenCalled();
  });

  it("--ecrire : approuve avec le validateur nommé, enfile, journalise (ordre du bouton)", async () => {
    const ordre: string[] = [];
    const p = ports({
      approuver: vi.fn(async () => (ordre.push("approuver"), true)),
      enfiler: vi.fn(async () => (ordre.push("enfiler"), "enfile" as const)),
      journaliser: vi.fn(async () => void ordre.push("journaliser")),
    });
    const r = await approuverJobDepose(p, PLAN, ENTREE);
    expect(r.issue).toBe("approuve");
    expect(p.approuver).toHaveBeenCalledWith("r1", "u1");
    expect(ordre).toEqual(["approuver", "enfiler", "journaliser"]);
  });

  it("refuse une note sous le seuil de la boucle : aucune écriture", async () => {
    const p = ports({ chargerJob: vi.fn(async () => ({ ...JOB, qualityScore: 60 })) });
    const r = await approuverJobDepose(p, PLAN, ENTREE);
    expect(r.issue).toBe("refuse");
    expect(p.approuver).not.toHaveBeenCalled();
    expect(p.enfiler).not.toHaveBeenCalled();
    expect(p.journaliser).not.toHaveBeenCalled();
  });

  it("note égale au seuil ou inconnue : pas de refus de note", async () => {
    const egale = ports({ chargerJob: vi.fn(async () => ({ ...JOB, qualityScore: 75 })) });
    expect((await approuverJobDepose(egale, PLAN, ENTREE)).issue).toBe("approuve");
    const inconnue = ports({ chargerJob: vi.fn(async () => ({ ...JOB, qualityScore: null })) });
    expect((await approuverJobDepose(inconnue, PLAN, ENTREE)).issue).toBe("approuve");
  });

  it("refuse sans validateur nommé ou inconnu, inactif, ou sans le bon rôle", async () => {
    expect((await approuverJobDepose(ports(), PLAN, { ...ENTREE, par: " " })).issue).toBe("refuse");
    const inconnu = ports({ trouverValidateur: vi.fn(async () => null) });
    expect((await approuverJobDepose(inconnu, PLAN, ENTREE)).issue).toBe("refuse");
    const inactif = ports({ trouverValidateur: vi.fn(async () => ({ ...ADMIN, actif: false })) });
    expect((await approuverJobDepose(inactif, PLAN, ENTREE)).issue).toBe("refuse");
    const lecteur = ports({ trouverValidateur: vi.fn(async () => ({ ...ADMIN, role: "reader" })) });
    const r = await approuverJobDepose(lecteur, PLAN, ENTREE);
    expect(r.issue).toBe("refuse");
    expect(lecteur.approuver).not.toHaveBeenCalled();
  });

  it("refuse un job absent, non déposé, déjà publié, sans fiche, ou fiche pas « pending »", async () => {
    const cas: Array<JobAApprouver | null> = [
      null,
      { ...JOB, createdBy: "gen-worker" },
      { ...JOB, articleExiste: true },
      { ...JOB, review: null },
      { ...JOB, review: { id: "r1", status: "approved" } },
      { ...JOB, review: { id: "r1", status: "rejected" } },
    ];
    for (const j of cas) {
      const p = ports({ chargerJob: vi.fn(async () => j) });
      expect((await approuverJobDepose(p, PLAN, ENTREE)).issue).toBe("refuse");
      expect(p.approuver).not.toHaveBeenCalled();
    }
  });

  it("refuse si la file est injoignable (jamais une fiche approuvée sans job)", async () => {
    const p = ports({ fileDisponible: () => false });
    expect((await approuverJobDepose(p, PLAN, ENTREE)).issue).toBe("refuse");
    expect(p.approuver).not.toHaveBeenCalled();
  });

  it("fiche transitionnée entre-temps : refus, rien n'est enfilé", async () => {
    const p = ports({ approuver: vi.fn(async () => false) });
    expect((await approuverJobDepose(p, PLAN, ENTREE)).issue).toBe("refuse");
    expect(p.enfiler).not.toHaveBeenCalled();
  });

  it("sans preuve de vérification des faits : avertit, n'empêche pas (le worker tranche)", async () => {
    const p = ports({
      chargerJob: vi.fn(async () => ({ ...JOB, sortie: { bodyHtml: "<p>Texte neutre.</p>" } })),
    });
    const r = await approuverJobDepose(p, PLAN, ENTREE);
    expect(r.issue).toBe("approuve");
    expect(r.avertissements.join(" ")).toContain("vérification des faits");
  });
});

describe("approuver.ts : arguments et câblage", () => {
  it("exige --id et --par ; essai à blanc sans --ecrire", () => {
    expect(typeof lireArguments(["--id", "E01"])).toBe("string");
    expect(typeof lireArguments(["--par", "a@b.c"])).toBe("string");
    expect(lireArguments(["--id", "E01", "--par", "a@b.c"])).toEqual({
      id: "E01",
      par: "a@b.c",
      ecrire: false,
    });
    expect(typeof lireArguments(["--id", "E01", "--par", "a@b.c", "--x"])).toBe("string");
  });

  it("enfile la même file, la même charge et les mêmes options que le bouton de la console", () => {
    const io = readFileSync("src/server/content-gen/depot/approbation-io.ts", "utf8");
    const bouton = readFileSync(
      "src/server/content-gen/publication/enfiler-publication.ts",
      "utf8",
    );
    for (const s of [
      'new Queue("content-publish"',
      "CONTENT_GEN_JOB_OPTIONS",
      "resolveReenqueueAction",
      "`publish-${reviewId}`",
      "promoteToTier1: true",
    ]) {
      expect(io).toContain(s);
    }
    expect(bouton).toContain('new Queue("content-publish"');
    expect(bouton).toContain("`publish-${reviewQueueId}`");
    expect(io).toContain('status: "pending"');
    expect(io).toContain('status: "approved"');
  });
});

describe("journal d'activité de l'approbation (ActivityLog : colonnes UUID)", () => {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  it("ReviewQueue.id est un cuid : jamais écrit dans target_id (@db.Uuid), gardé dans changes", () => {
    const { entree } = entreeJournalApprobation({
      reviewId: "cmabc123def456ghi789jkl0",
      validateurId: "7b1f6c52-3a1e-4d57-9d8e-0a6b2f1c9e34",
      jobId: "j1",
      cle: "E01",
    });
    expect(entree.targetId == null || UUID.test(entree.targetId)).toBe(true);
    expect(entree.targetType).toBe("ReviewQueue");
    expect((entree.changes as Record<string, unknown>)["reviewId"]).toBe(
      "cmabc123def456ghi789jkl0",
    );
    expect((entree.changes as Record<string, unknown>)["transition"]).toBe("pending→approved");
  });

  it("validateur non UUID : adminUserId null (le validateur reste lisible dans changes)", () => {
    const { acteur, entree } = entreeJournalApprobation({
      reviewId: "r1",
      validateurId: "u1",
      jobId: "j1",
      cle: "E01",
    });
    expect(acteur.adminUserId).toBeNull();
    expect((entree.changes as Record<string, unknown>)["validateurId"]).toBe("u1");
  });

  it("validateur UUID : porté tel quel par adminUserId", () => {
    const id = "7b1f6c52-3a1e-4d57-9d8e-0a6b2f1c9e34";
    const { acteur } = entreeJournalApprobation({
      reviewId: "r1",
      validateurId: id,
      jobId: "j1",
      cle: "E01",
    });
    expect(acteur.adminUserId).toBe(id);
  });
});

describe("approuverJobDepose et fait démenti (AUD-L7b)", () => {
  const REFUS = "Approbation refusée : affirmation contredite par la vérification des faits.";

  it.each([
    ["approbation ordinaire", ENTREE],
    ["essai à blanc", { ...ENTREE, ecrire: false }],
    ["--malgre-reserves", { ...ENTREE, malgreReserves: { motif: "m".repeat(40) } }],
  ])("%s : refus, rien d'écrit ni mis en file", async (_nom, entree) => {
    const p = ports({
      trouverValidateur: vi.fn(async () => ({ ...ADMIN, role: "super_admin" })),
      faitDementi: vi.fn(async () => REFUS),
    });
    const r = await approuverJobDepose(p, PLAN, entree);
    expect(r).toMatchObject({ issue: "refuse", motifs: [REFUS] });
    expect(p.faitDementi).toHaveBeenCalledWith("r1");
    expect(p.approuver).not.toHaveBeenCalled();
    expect(p.enfiler).not.toHaveBeenCalled();
    expect(p.journaliser).not.toHaveBeenCalled();
  });
});

describe("mêmes refus sans forçage que la console", () => {
  it.each([
    ["prix de la maison", "<p>Notre audit IA coûte 3 500 € HT.</p>", "3 500"],
    ["texte caché", '<p style="display:none">Mots invisibles ici.</p><p>Vu.</p>', "invisibles"],
  ])("%s : refus qui cite, aucune écriture", async (_n, bodyHtml, extrait) => {
    const p = ports({
      chargerJob: vi.fn(async () => ({ ...JOB, sortie: { ...(JOB.sortie as object), bodyHtml } })),
    });
    const r = await approuverJobDepose(p, PLAN, ENTREE);
    expect(r.issue).toBe("refuse");
    expect(r.motifs.join(" ")).toContain(extrait);
    expect(p.approuver).not.toHaveBeenCalled();
    expect(p.enfiler).not.toHaveBeenCalled();
  });
});
