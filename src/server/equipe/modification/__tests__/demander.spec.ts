import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { nettoyerDemande, demanderModification } from "../demander";

const SECTIONS = new Set(["presentation", "chemin_ia", "pourquoi_axion"]);
const MAINTENANT = new Date("2026-12-15T10:00:00Z");

function faux(
  o: {
    fiche?: Record<string, unknown> | null;
    ceMois?: number;
    derniere?: Date | null;
    enCours?: unknown;
  } = {},
) {
  const tx = {
    teamMemberTexte: { create: vi.fn().mockResolvedValue({ id: "t1" }) },
    teamPageAmelioration: { create: vi.fn().mockResolvedValue({ id: "chef1" }) },
    teamMemberEvent: { create: vi.fn().mockResolvedValue({}) },
  };
  const db = {
    teamMember: {
      findUnique: vi
        .fn()
        .mockResolvedValue(
          o.fiche === undefined
            ? { id: "m1", status: "publie", erasureRequestedAt: null }
            : o.fiche,
        ),
    },
    teamMemberTexte: {
      count: vi.fn().mockResolvedValue(o.ceMois ?? 0),
      findFirst: vi.fn().mockResolvedValue(o.derniere ? { creeLe: o.derniere } : null),
    },
    teamPageAmelioration: {
      findFirst: vi.fn().mockResolvedValue(o.enCours ?? null),
      update: vi.fn().mockResolvedValue({}),
    },
    $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  return { db: db as never, raw: db, tx };
}

let queue: { add: ReturnType<typeof vi.fn> };
beforeEach(() => {
  queue = { add: vi.fn().mockResolvedValue({}) };
});

const ENTREE = {
  apporteurId: "d1",
  nature: "mot",
  sections: ["presentation"],
  texte: "Je voudrais changer un mot dans ma présentation.",
};
const deps = (f: ReturnType<typeof faux>, actif = true) => ({
  db: f.db,
  actif: async () => actif,
  queue,
  maintenant: () => MAINTENANT,
  sectionsPermises: () => SECTIONS,
});

describe("demanderModification (lot 7)", () => {
  it("interrupteur éteint : rien lu, rien écrit, aucune tâche", async () => {
    const f = faux();
    const r = await demanderModification(ENTREE, deps(f, false));
    expect(r).toEqual({ ok: false, motif: "eteint" });
    expect(f.raw.teamMember.findUnique).not.toHaveBeenCalled();
    expect(f.raw.$transaction).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("la fiche est cherchée par le dossier de l'apporteur, jamais par un identifiant du formulaire", async () => {
    const f = faux();
    await demanderModification({ ...ENTREE, apporteurId: "dossier-de-A" }, deps(f));
    expect(f.raw.teamMember.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { apporteurReseauId: "dossier-de-A" } }),
    );
    // Rien d'autre que le dossier n'entre dans la requête : pas de `memberId` fourni par l'appelant.
    expect(Object.keys(ENTREE)).not.toContain("memberId");
  });

  it("dossier sans fiche : refus, rien écrit", async () => {
    const f = faux({ fiche: null });
    const r = await demanderModification(ENTREE, deps(f));
    expect(r).toEqual({ ok: false, motif: "fiche_absente" });
    expect(f.raw.$transaction).not.toHaveBeenCalled();
  });

  it("seule une page EN LIGNE peut être modifiée", async () => {
    for (const status of ["en_apercu", "a_valider", "retire", "brouillon"]) {
      const f = faux({ fiche: { id: "m1", status, erasureRequestedAt: null } });
      expect(await demanderModification(ENTREE, deps(f))).toEqual({
        ok: false,
        motif: "pas_en_ligne",
      });
      expect(f.raw.$transaction).not.toHaveBeenCalled();
    }
  });

  it("la page reste en ligne : aucune écriture sur la fiche (statut jamais touché)", async () => {
    const f = faux();
    const r = await demanderModification(ENTREE, deps(f));
    expect(r).toEqual({ ok: true, id: "chef1", photo: false });
    expect(Object.keys(f.tx)).not.toContain("teamMember");
    expect(f.raw.teamMember).not.toHaveProperty("update");
    expect(f.raw.teamMember).not.toHaveProperty("updateMany");
  });

  it("le texte n'est écrit que dans sa ligne (proposition, version personne) : jamais dans les constats ni les événements", async () => {
    const f = faux();
    await demanderModification(ENTREE, deps(f));
    expect(f.tx.teamMemberTexte.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        section: "demande_modification",
        version: "personne",
        statut: "proposition",
        texte: ENTREE.texte,
      }),
      select: { id: true },
    });
    const ligne = f.tx.teamPageAmelioration.create.mock.calls[0]![0].data;
    const evenement = f.tx.teamMemberEvent.create.mock.calls[0]![0].data;
    for (const trace of [ligne, evenement]) {
      expect(JSON.stringify(trace)).not.toContain("changer un mot");
    }
    expect(ligne.constats).toEqual({ demande: "t1", nature: "mot", sections: ["presentation"] });
    expect(ligne.origineDemande).toBe("modification_page");
    expect(queue.add).toHaveBeenCalledWith(
      "chef",
      { tache: "chef", ameliorationId: "chef1" },
      { jobId: "equipe-chef-chef1" },
    );
  });

  it("3 demandes par mois : la quatrième est refusée", async () => {
    const f = faux({ ceMois: 3 });
    expect(await demanderModification(ENTREE, deps(f))).toEqual({ ok: false, motif: "limite" });
    expect(f.raw.$transaction).not.toHaveBeenCalled();
    const ok = faux({ ceMois: 2 });
    expect((await demanderModification(ENTREE, deps(ok))).ok).toBe(true);
  });

  it("10 minutes d'écart entre deux demandes", async () => {
    const trop = faux({ derniere: new Date(MAINTENANT.getTime() - 9 * 60_000) });
    expect(await demanderModification(ENTREE, deps(trop))).toEqual({ ok: false, motif: "attente" });
    const assez = faux({ derniere: new Date(MAINTENANT.getTime() - 11 * 60_000) });
    expect((await demanderModification(ENTREE, deps(assez))).ok).toBe(true);
  });

  it("une demande déjà en cours bloque la suivante", async () => {
    const f = faux({ enCours: { id: "x" } });
    expect(await demanderModification(ENTREE, deps(f))).toEqual({
      ok: false,
      motif: "deja_en_cours",
    });
  });

  it("choix fermés : nature inconnue, section inconnue, trop de sections, texte trop court → refus", async () => {
    for (const e of [
      { ...ENTREE, nature: "hack" },
      { ...ENTREE, sections: ["inconnue"] },
      { ...ENTREE, sections: [] },
      { ...ENTREE, sections: ["presentation", "chemin_ia", "pourquoi_axion", "autre"] },
      { ...ENTREE, texte: "ok" },
    ]) {
      const f = faux();
      const r = await demanderModification(e, {
        ...deps(f),
        sectionsPermises: () => new Set([...SECTIONS, "autre"]),
      });
      expect(r).toEqual({ ok: false, motif: "demande_invalide" });
      expect(f.raw.$transaction).not.toHaveBeenCalled();
    }
  });

  it("photo : aucune ligne, aucun passage par le chef (validation de photo existante)", async () => {
    const f = faux();
    const r = await demanderModification({ ...ENTREE, nature: "photo", texte: "" }, deps(f));
    expect(r).toEqual({ ok: true, id: null, photo: true });
    expect(f.raw.$transaction).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("file absente : la ligne passe en repli, la demande échoue proprement", async () => {
    const f = faux();
    const r = await demanderModification(ENTREE, { ...deps(f), queue: null });
    expect(r).toEqual({ ok: false, motif: "indisponible" });
    expect(f.raw.teamPageAmelioration.update).toHaveBeenCalled();
  });

  it("nettoyerDemande : bornes et retours à la ligne", () => {
    expect(nettoyerDemande("  abc  ")).toBeNull();
    expect(nettoyerDemande("a\r\nb c d")).toBe("a\nb c d");
    expect(nettoyerDemande("x".repeat(801))).toBeNull();
  });
});
