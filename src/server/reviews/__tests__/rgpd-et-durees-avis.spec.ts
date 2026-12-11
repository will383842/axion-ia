// L12 — RGPD des avis : export (3 tables, séparées), neutralisation sans suppression, durées de
// conservation, et surtout : une purge ne supprime JAMAIS un avis publié.
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => {
  const m = () => ({
    findMany: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
    delete: vi.fn(),
    count: vi.fn(),
  });
  return {
    customerReview: m(),
    collaboratorReview: m(),
    reviewInvitation: m(),
    activityLog: { create: vi.fn() },
  };
});
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/server/careers/cv-storage", () => ({ deleteCv: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string) => v.replace(/^enc:/, ""),
}));
vi.mock("@/lib/security/email-hash", () => ({
  normalizeEmail: (e: string) => e.trim().toLowerCase(),
  hashEmailForLookup: (e: string) => `h(${e.trim().toLowerCase()})`,
}));
const sess = vi.hoisted(() => ({ cur: null as null | { user: Record<string, unknown> } }));
vi.mock("@/auth", () => ({ auth: async () => sess.cur }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

import { exporterAvisPour, neutraliserAvisDe } from "@/lib/rgpd-avis";
import { apercuAvisPersonneAction, neutraliserAvisPersonneAction } from "../rgpd-actions";
import { purgerAvis, PURGE_AVIS_MAX_PAR_REGLE } from "../purge";
import { aArchiverApresCinqAns, limiteEcheance, moinsMois } from "@/lib/reviews/durees";

const MAINTENANT = new Date("2026-12-05T10:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  for (const t of [db.customerReview, db.collaboratorReview, db.reviewInvitation]) {
    t.findMany.mockResolvedValue([]);
    t.updateMany.mockResolvedValue({ count: 0 });
    t.deleteMany.mockResolvedValue({ count: 0 });
    t.count.mockResolvedValue(0);
  }
  sess.cur = { user: { id: "u", email: "s@x.fr", role: "super_admin" } };
});

describe("durées (pures)", () => {
  it("moinsMois respecte la fin de mois", () => {
    expect(moinsMois(new Date("2026-08-31T00:00:00Z"), 6).toISOString()).toBe(
      "2026-02-28T00:00:00.000Z",
    );
    expect(limiteEcheance(MAINTENANT, 12).toISOString()).toBe("2025-12-05T10:00:00.000Z");
  });
  it("archivage à 5 ans : date inconnue ⇒ on garde", () => {
    expect(aArchiverApresCinqAns(null, MAINTENANT)).toBe(false);
    expect(aArchiverApresCinqAns(new Date("2021-11-01"), MAINTENANT)).toBe(true);
    expect(aArchiverApresCinqAns(new Date("2021-12-06"), MAINTENANT)).toBe(false);
  });
});

describe("export", () => {
  it("rend les avis et invitations d'une personne sous trois clés séparées, sans secret", async () => {
    db.reviewInvitation.findMany
      .mockResolvedValueOnce([
        { id: "i1", avisClient: { id: "c1" }, avisCollaborateur: null },
        { id: "i2", avisClient: null, avisCollaborateur: { id: "k1" } },
      ])
      .mockResolvedValueOnce([
        { publicCible: "client", motif: "manuel", prenomEnc: "enc:Marie", creeAt: MAINTENANT },
      ]);
    db.customerReview.findMany
      .mockResolvedValueOnce([{ id: "c9", contactEmailEnc: "enc:Marie@Exemple.fr" }]) // balayage
      .mockResolvedValueOnce([{ slug: "a", comment: "texte" }]);
    db.collaboratorReview.findMany
      .mockResolvedValueOnce([]) // balayage
      .mockResolvedValueOnce([{ slug: "k", commentaire: "texte" }]);

    const r = await exporterAvisPour("marie@exemple.fr");
    expect(r.avisClients).toHaveLength(1);
    expect(r.avisCollaborateurs).toHaveLength(1);
    expect(r.invitations[0]).toMatchObject({ prenom: "Marie" });
    expect(r.invitations[0]).not.toHaveProperty("prenomEnc");
    const ids = db.customerReview.findMany.mock.calls[1]![0].where.id.in;
    expect(ids.sort()).toEqual(["c1", "c9"]); // via invitation ET via l'adresse de contact
    for (const [arg] of [
      ...db.customerReview.findMany.mock.calls.slice(1),
      ...db.collaboratorReview.findMany.mock.calls.slice(1),
    ]) {
      expect(arg.select).not.toHaveProperty("contactEmailEnc");
      expect(arg.select).not.toHaveProperty("ipHash");
    }
  });

  it("invitation purgée (email_hash vidé) : l'avis collaborateur reste exporté ET masquable par son adresse", async () => {
    db.reviewInvitation.findMany.mockResolvedValue([]); // plus d'empreinte à retrouver après 6 mois
    db.collaboratorReview.findMany
      .mockResolvedValueOnce([
        { id: "k7", contactEmailEnc: "enc:Paul@Exemple.fr" },
        { id: "k8", contactEmailEnc: "enc:autre@exemple.fr" },
      ]) // balayage
      .mockResolvedValueOnce([{ slug: "k", commentaire: "texte" }]); // export
    const r = await exporterAvisPour("paul@exemple.fr");
    expect(r.avisCollaborateurs).toHaveLength(1);
    expect(db.collaboratorReview.findMany.mock.calls[1]![0].where.id.in).toEqual(["k7"]);

    db.collaboratorReview.findMany.mockReset();
    db.collaboratorReview.findMany.mockResolvedValueOnce([
      { id: "k7", contactEmailEnc: "enc:Paul@Exemple.fr" },
    ]);
    db.collaboratorReview.updateMany.mockResolvedValue({ count: 1 });
    const b = await neutraliserAvisDe("paul@exemple.fr", MAINTENANT);
    expect(b.avisCollaborateursNeutralises).toBe(1);
    expect(b.avisPublieMasques).toBe(1);
    expect(db.collaboratorReview.updateMany.mock.calls[0]![0].where.id.in).toEqual(["k7"]);
  });

  it("une lecture qui échoue est DITE, pas présentée comme vide", async () => {
    db.reviewInvitation.findMany.mockRejectedValue(new Error("down"));
    const r = await exporterAvisPour("a@b.fr");
    expect(r.avertissements.join(" ")).toMatch(/invitations/);
  });
});

describe("neutralisation", () => {
  it("vide les données de personne, masque (jamais supprime) un avis publié", async () => {
    db.reviewInvitation.findMany.mockResolvedValue([
      { id: "i1", avisClient: { id: "c1" }, avisCollaborateur: { id: "k1" } },
    ]);
    db.reviewInvitation.updateMany.mockResolvedValue({ count: 1 });
    db.customerReview.updateMany.mockResolvedValue({ count: 1 });
    db.collaboratorReview.updateMany.mockResolvedValue({ count: 1 });

    const b = await neutraliserAvisDe("a@b.fr", MAINTENANT);
    expect(b).toMatchObject({ invitationsVidees: 1, avisPublieMasques: 2 });
    expect(db.reviewInvitation.updateMany.mock.calls[0]![0].data).toMatchObject({
      emailEnc: "",
      emailHash: expect.any(String), // empreinte remplacée par une valeur neutre (jamais l'originale)
      prenomEnc: null,
      entreprise: null,
    });
    expect(db.reviewInvitation.delete).not.toHaveBeenCalled();
    const cr = db.customerReview.updateMany.mock.calls.map((c) => c[0].data);
    expect(cr).toContainEqual({ contactEmailEnc: null, ipHash: null });
    expect(cr).toContainEqual(expect.objectContaining({ status: "hidden" }));
    for (const t of [db.customerReview, db.collaboratorReview, db.reviewInvitation]) {
      expect(t.deleteMany).not.toHaveBeenCalled();
    }
  });

  const VU = {
    invitationIds: [] as string[],
    clientIds: [] as string[],
    collaborateurIds: [] as string[],
  };

  it("l'action exige super_admin ET la confirmation mot pour mot", async () => {
    sess.cur = { user: { id: "u", email: "s@x.fr", role: "admin" } };
    expect(
      (
        await neutraliserAvisPersonneAction({
          email: "a@b.fr",
          ...VU,
          confirmation: "EFFACER LES AVIS",
        })
      ).ok,
    ).toBe(false);
    sess.cur = { user: { id: "u", email: "s@x.fr", role: "super_admin" } };
    expect(
      (
        await neutraliserAvisPersonneAction({
          email: "a@b.fr",
          ...VU,
          confirmation: "oui" as never,
        })
      ).ok,
    ).toBe(false);
    expect(db.reviewInvitation.updateMany).not.toHaveBeenCalled();
    const ok = await neutraliserAvisPersonneAction({
      email: "a@b.fr",
      ...VU,
      confirmation: "EFFACER LES AVIS",
      motif: "demande_de_la_personne",
    });
    expect(ok.ok).toBe(true);
    // la trace porte le motif et les décomptes, jamais l'adresse
    const journal = JSON.stringify(db.activityLog.create.mock.calls);
    expect(journal).toContain("demande_de_la_personne");
    expect(journal).not.toContain("a@b.fr");
  });

  describe("aperçu puis confirmation sur les identifiants vus", () => {
    const lignesClient = [
      {
        id: "c1",
        status: "published",
        authorFirstName: "Jeanne",
        authorLastInitial: "D",
        createdAt: new Date("2026-11-02T10:00:00Z"),
      },
    ];
    function donnees(): void {
      db.reviewInvitation.findMany.mockResolvedValue([
        { id: "i1", avisClient: { id: "c1" }, avisCollaborateur: null },
      ]);
      db.customerReview.findMany.mockImplementation(async (a: { where: { id?: unknown } }) =>
        a.where.id ? lignesClient : [],
      );
      db.reviewInvitation.updateMany.mockResolvedValue({ count: 1 });
      db.customerReview.updateMany.mockResolvedValue({ count: 1 });
    }
    const confirmer = {
      confirmation: "EFFACER LES AVIS" as const,
      motif: "demande_de_la_personne" as const,
    };

    it("l'aperçu n'écrit RIEN et montre prénom, initiale, date — jamais l'adresse", async () => {
      donnees();
      const r = await apercuAvisPersonneAction({ email: "jeanne@exemple.fr" });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.lignes).toEqual([
        {
          id: "c1",
          nature: "avis_client",
          prenom: "Jeanne",
          initiale: "D",
          date: "2026-11-02",
          publie: true,
        },
      ]);
      expect(JSON.stringify(r)).not.toContain("jeanne@exemple.fr");
      for (const t of [db.customerReview, db.collaboratorReview, db.reviewInvitation]) {
        expect(t.updateMany).not.toHaveBeenCalled();
        expect(t.deleteMany).not.toHaveBeenCalled();
      }
      expect(db.activityLog.create).not.toHaveBeenCalled();
    });

    it("l'aperçu est réservé au super_admin", async () => {
      sess.cur = { user: { id: "u", email: "s@x.fr", role: "admin" } };
      expect((await apercuAvisPersonneAction({ email: "a@b.fr" })).ok).toBe(false);
      expect(db.reviewInvitation.findMany).not.toHaveBeenCalled();
    });

    it("n'efface QUE les identifiants vus à l'écran", async () => {
      donnees();
      const r = await neutraliserAvisPersonneAction({
        email: "jeanne@exemple.fr",
        invitationIds: ["i1"],
        clientIds: ["c1"],
        collaborateurIds: [],
        ...confirmer,
      });
      expect(r.ok).toBe(true);
      expect(
        db.customerReview.updateMany.mock.calls.every((c) => c[0].where.id.in[0] === "c1"),
      ).toBe(true);
      expect(db.reviewInvitation.updateMany.mock.calls[0]![0].where).toEqual({ id: "i1" });
    });

    it("REFUSE si la liste a changé depuis l'aperçu (un avis de plus, ou de moins)", async () => {
      donnees();
      // l'écran avait vu c1 ; entre-temps un second avis est apparu
      db.reviewInvitation.findMany.mockResolvedValue([
        { id: "i1", avisClient: { id: "c1" }, avisCollaborateur: null },
        { id: "i2", avisClient: { id: "c2" }, avisCollaborateur: null },
      ]);
      const r = await neutraliserAvisPersonneAction({
        email: "jeanne@exemple.fr",
        invitationIds: ["i1"],
        clientIds: ["c1"],
        collaborateurIds: [],
        ...confirmer,
      });
      expect(r).toMatchObject({ ok: false });
      expect(db.customerReview.updateMany).not.toHaveBeenCalled();
      expect(db.reviewInvitation.updateMany).not.toHaveBeenCalled();
      expect(db.activityLog.create).not.toHaveBeenCalled();
    });

    it("REFUSE une adresse mal saisie : les identifiants vus ne correspondent pas à ceux de l'adresse", async () => {
      donnees();
      // l'administrateur avait vu c1 (Jeanne) ; l'action reçoit une autre adresse, qui ne trouve rien
      db.reviewInvitation.findMany.mockResolvedValue([]);
      const r = await neutraliserAvisPersonneAction({
        email: "jean@exemple.fr",
        invitationIds: ["i1"],
        clientIds: ["c1"],
        collaborateurIds: [],
        ...confirmer,
      });
      expect(r.ok).toBe(false);
      expect(db.customerReview.updateMany).not.toHaveBeenCalled();
    });

    it("l'écran n'envoie jamais l'adresse dans l'URL", async () => {
      const { readFileSync } = await import("node:fs");
      const path = await import("node:path");
      const racine = path.resolve(__dirname, "../../../..");
      const dir = "src/app/[locale]/(admin)/[adminPrefix]/avis/effacement";
      const t =
        readFileSync(path.join(racine, dir, "FormEffacement.tsx"), "utf8") +
        readFileSync(path.join(racine, dir, "page.tsx"), "utf8");
      expect(t).not.toMatch(/searchParams|useSearchParams|router\.(push|replace)/);
      expect(t).not.toMatch(/method="get"/i);
    });
  });
});

describe("purge par durée", () => {
  const tables = () => [db.customerReview, db.collaboratorReview, db.reviewInvitation];

  it("n'écrit rien en mode essai, mais compte", async () => {
    db.reviewInvitation.findMany.mockResolvedValue([{ id: "i1" }]);
    db.customerReview.findMany.mockResolvedValue([{ id: "c1", photoStoragePath: null }]);
    const b = await purgerAvis("essai", MAINTENANT);
    expect(b.invitationsVidees).toBe(1);
    expect(b.avisClientsNeutralises).toBe(1);
    for (const t of tables()) {
      expect(t.deleteMany).not.toHaveBeenCalled();
      expect(t.updateMany).not.toHaveBeenCalled();
    }
  });

  it("ne supprime JAMAIS rien : aucune suppression dure, un avis publié n'est pas neutralisé", async () => {
    db.customerReview.findMany.mockResolvedValueOnce([{ id: "c1", photoStoragePath: "p" }]);
    db.collaboratorReview.findMany.mockResolvedValueOnce([{ id: "k1", photoStoragePath: null }]);
    db.customerReview.updateMany.mockResolvedValue({ count: 1 });
    db.collaboratorReview.updateMany.mockResolvedValue({ count: 1 });
    await purgerAvis("appliquer", MAINTENANT);
    for (const t of tables()) expect(t.deleteMany).not.toHaveBeenCalled();
    for (const t of [db.customerReview, db.collaboratorReview]) {
      const neutralisation = t.updateMany.mock.calls
        .map((c) => c[0])
        .find((a) => a.data.status === "archived" && a.where.status);
      const where = neutralisation.where;
      expect(where.status.in).not.toContain("published");
      expect(where.premierePublicationAt).toBeNull();
      expect(where.publishedAt).toBeNull();
      expect(where.createdAt.lt.toISOString()).toBe("2025-12-05T10:00:00.000Z");
      expect(neutralisation.data.contactEmailEnc).toBeNull();
    }
    // la même garde est dans la SÉLECTION
    expect(db.customerReview.findMany.mock.calls[0]![0].where.publishedAt).toBeNull();
  });

  it("invitations : seules les données de personne partent, la ligne reste", async () => {
    db.reviewInvitation.findMany.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    const b = await purgerAvis("appliquer", MAINTENANT);
    expect(b.invitationsVidees).toBe(2);
    const sel = db.reviewInvitation.findMany.mock.calls[0]![0].where;
    expect(sel.creeAt.lt.toISOString()).toBe("2026-06-05T10:00:00.000Z");
    expect(sel.NOT).toEqual({ emailEnc: "" }); // déjà vidée : exclue, donc idempotent
    const maj = db.reviewInvitation.updateMany.mock.calls[0]![0];
    expect(maj.where.id.in).toEqual(["a", "b"]);
    // email_enc, email_hash ET prenom_enc sont vidés ; jamais de suppression de la ligne.
    expect(maj.data).toEqual({ emailEnc: "", emailHash: "", prenomEnc: null, entreprise: null });
    expect(maj.data.emailHash).toBe("");
    expect(db.reviewInvitation.deleteMany).not.toHaveBeenCalled();
    expect(db.reviewInvitation.delete).not.toHaveBeenCalled();
  });

  it("à 12 mois après publication, seule l'adresse de contact est vidée", async () => {
    db.customerReview.count.mockResolvedValue(2);
    await purgerAvis("appliquer", MAINTENANT);
    const appel = db.customerReview.updateMany.mock.calls.find(
      (c) => Object.keys(c[0].data).join() === "contactEmailEnc",
    )!;
    expect(appel[0].data).toEqual({ contactEmailEnc: null });
    expect(JSON.stringify(appel[0].where)).toContain("2025-12-05");
  });

  it("archive (jamais supprime) un avis dont l'expérience a plus de 5 ans", async () => {
    db.customerReview.findMany.mockImplementation(async (a: { where: { status?: string } }) =>
      a.where.status === "published"
        ? [{ id: "vieux", dateExperience: new Date("2021-01-01") }]
        : [],
    );
    const b = await purgerAvis("appliquer", MAINTENANT);
    expect(b.avisArchives).toBe(1);
    const maj = db.customerReview.updateMany.mock.calls.find(
      (c) => c[0].data.status === "archived" && c[0].where.status === "published",
    )!;
    expect(maj[0].where).toEqual({ id: { in: ["vieux"] }, status: "published" });
    expect(db.customerReview.deleteMany).not.toHaveBeenCalled();
  });

  it("table absente (P2021) : aucune exception, rien d'écrit", async () => {
    db.reviewInvitation.findMany.mockRejectedValue({ code: "P2021" });
    const b = await purgerAvis("appliquer", MAINTENANT);
    expect(b.enAttenteDeMigration).toBe(true);
    expect(db.customerReview.updateMany).not.toHaveBeenCalled();
  });

  it("build stub.invalid : rien n'est lu", async () => {
    process.env.DATABASE_URL = "postgresql://stub:stub@stub.invalid:5432/stub";
    await purgerAvis("appliquer", MAINTENANT);
    delete process.env.DATABASE_URL;
    expect(db.reviewInvitation.findMany).not.toHaveBeenCalled();
  });

  it("borne chaque lot", () => {
    expect(PURGE_AVIS_MAX_PAR_REGLE).toBeLessThanOrEqual(200);
  });

  it("aucun appel de suppression dans les fichiers de la purge et du RGPD (cliquet 39-5)", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["src/server/reviews/purge.ts", "src/lib/rgpd-avis.ts"]) {
      const code = readFileSync(f, "utf8").replace(/\/\/.*$/gm, "");
      expect(code, f).not.toMatch(/\.\s*(deleteMany|delete)\s*\(/);
    }
  });
});

describe("effacement des avis : honnêteté de la garde CI", () => {
  it("tant qu'aucun parcours n'appelle neutraliserAvisDe, les trois tables sont déclarées en exception", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const path = await import("node:path");
    const racine = path.resolve(__dirname, "../../../..");
    const erase = readFileSync(path.join(racine, "src/lib/rgpd-erase.ts"), "utf8");
    const garde = readFileSync(
      path.join(racine, "tests/unit/ci/les-tables-du-dossier-client-suivent-la-personne.spec.ts"),
      "utf8",
    );
    const appelants: string[] = [];
    const marche = (d: string): void => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) {
          if (e.name !== "__tests__" && e.name !== "node_modules") marche(p);
        } else if (/\.tsx?$/.test(e.name) && !/\.(spec|test)\./.test(e.name)) {
          const t = readFileSync(p, "utf8");
          if (/\bneutraliserAvisDe\s*\(/.test(t) && !p.endsWith("rgpd-avis.ts")) appelants.push(p);
        }
      }
    };
    marche(path.join(racine, "src"));
    const branche = appelants.some((p) => !p.endsWith("rgpd-actions.ts"));
    if (!branche) {
      // la garde ne doit pas compter rgpd-avis.ts comme « effacement »
      expect(garde).not.toMatch(/efface:[^,]*MODULE_AVIS/);
      for (const m of ["CustomerReview", "CollaboratorReview", "ReviewInvitation"]) {
        expect(erase).toContain(`modele: "${m}"`);
      }
    }
  });
});
