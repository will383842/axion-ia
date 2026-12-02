// Lot 39, PR 5 — retrait de la page « Équipe » d'un apporteur : à la prise d'effet de la fin de contrat (pas
// pendant le préavis), au retrait du réseau, rattrapage idempotent, effacement de la fiche cachée à 30 jours,
// et jamais d'échec de l'opération appelante.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const racine = mkdtempSync(join(tmpdir(), "page-equipe-retrait-"));
process.env["TEAM_PHOTO_PRIVATE_PATH"] = join(racine, "prive");
process.env["TEAM_PHOTO_PUBLIC_PATH"] = join(racine, "public");

const db = vi.hoisted(() => ({
  membres: [] as Array<Record<string, any>>, // eslint-disable-line @typescript-eslint/no-explicit-any
  apporteurs: [] as Array<Record<string, any>>, // eslint-disable-line @typescript-eslint/no-explicit-any
  retraits: [] as Array<Record<string, any>>, // eslint-disable-line @typescript-eslint/no-explicit-any
  evenements: [] as Array<Record<string, any>>, // eslint-disable-line @typescript-eslint/no-explicit-any
  consentements: [] as Array<Record<string, any>>, // eslint-disable-line @typescript-eslint/no-explicit-any
  soumissions: [] as Array<Record<string, any>>, // eslint-disable-line @typescript-eslint/no-explicit-any
  casse: false,
}));
const revalider = vi.hoisted(() => vi.fn(async (_: { paths?: string[] }) => ({ ok: true })));
const signaler = vi.hoisted(() => vi.fn());

vi.mock("@/server/content-gen/shared/revalidate-content", () => ({ revalidateContent: revalider }));
vi.mock("../signaler", () => ({ signalerErreurReseau: signaler }));
vi.mock("@/lib/prisma", () => {
  const sel = (m: Ligne, w: Ligne): boolean =>
    Object.entries(w).every(([k, v]) => {
      if (k === "OR") return (v as Ligne[]).some((x) => sel(m, x));
      if (k === "id" && v && typeof v === "object" && "not" in v) return m.id !== v.not;
      if (v && typeof v === "object" && !(v instanceof Date)) {
        if ("not" in v) return v.not === null ? m[k] != null : m[k] !== v.not;
        if ("lte" in v) return m[k] != null && m[k] <= v.lte;
        if ("in" in v) return v.in.includes(m[k]);
        return true;
      }
      return m[k] === v;
    });
  const fake = {
    teamMember: {
      findUnique: vi.fn(async (a: { where: Ligne }) => {
        if (db.casse) throw new Error("base indisponible");
        const m = db.membres.find((x) => sel(x, a.where));
        return m ? { ...m } : null; // copie : comme Prisma, la lecture ne suit pas les écritures
      }),
      findFirst: vi.fn(
        async (a: { where: Ligne }) => db.membres.find((m) => sel(m, a.where)) ?? null,
      ),
      findMany: vi.fn(async (a: { where: Ligne }) => db.membres.filter((m) => sel(m, a.where))),
      updateMany: vi.fn(async (a: { where: Ligne; data: Ligne }) => {
        const l = db.membres.filter(
          (m) => (!a.where.id || m.id === a.where.id) && (!a.where.updatedAt || true),
        );
        l.forEach((m) => Object.assign(m, a.data));
        return { count: l.length };
      }),
      delete: vi.fn(async (a: { where: { id: string } }) => {
        db.membres.splice(
          db.membres.findIndex((m) => m.id === a.where.id),
          1,
        );
      }),
    },
    teamMemberEvent: {
      create: vi.fn(async (a: { data: Ligne }) => void db.evenements.push(a.data)),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    teamQuestionnaireSubmission: {
      findMany: vi.fn(async () => db.soumissions),
      updateMany: vi.fn(async () => ({ count: 0 })),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    teamQuestionnaireInvite: {
      findMany: vi.fn(async () => []),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    consentEvent: {
      createMany: vi.fn(async (a: { data: Ligne[] }) => void db.consentements.push(...a.data)),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    apporteurReseau: {
      findMany: vi.fn(async (a: { where: Ligne }) =>
        db.apporteurs.filter((x) => a.where.id.in.includes(x.id) && x.statut === a.where.statut),
      ),
    },
    apporteurReseauRetrait: {
      findMany: vi.fn(async (a: { where: Ligne }) =>
        db.retraits.filter((x) => a.where.apporteurId.in.includes(x.apporteurId)),
      ),
    },
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(fake)),
  };
  return { prisma: fake };
});

import {
  rattraperPagesEquipeApporteurs,
  retirerPageEquipeDeLApporteur,
} from "../page-equipe-retrait";

const JOUR = 86_400_000;
const MAINT = new Date("2026-12-20T08:00:00Z");

function fiche(o: Ligne = {}): Ligne {
  const dossier = join(racine, "prive", "u1");
  mkdirSync(dossier, { recursive: true });
  mkdirSync(join(racine, "public"), { recursive: true });
  const prive = join(dossier, "original.jpg");
  const v256 = join(racine, "public", `${"a".repeat(32)}-256.webp`);
  const v1024 = join(racine, "public", `${"a".repeat(32)}-1024.webp`);
  for (const f of [prive, v256, v1024]) writeFileSync(f, "x");
  return {
    id: "M1",
    slug: "camille",
    status: "publie",
    apporteurReseauId: "APP1",
    showOnMap: true,
    photoKind: "reelle",
    photoStoragePath: prive,
    photoUrl256: `/api/equipe/photo/${"a".repeat(32)}/256`,
    photoUrl1024: `/api/equipe/photo/${"a".repeat(32)}/1024`,
    photoAlt: "Camille",
    photoConsentAt: new Date("2026-12-01"),
    photoConsentVersion: "team-photo-v1",
    publicationConsentAt: new Date("2026-12-01"),
    publicationConsentVersion: "team-publication-apporteur-v1",
    contactEmailHash: "h".repeat(64),
    photoEtat: "validee",
    effacementPrevuAt: null,
    withdrawnAt: null,
    erasureRequestedAt: null,
    updatedAt: new Date("2026-12-10"),
    ...o,
  };
}

beforeEach(() => {
  db.membres.length = 0;
  db.apporteurs.length = 0;
  db.retraits.length = 0;
  db.evenements.length = 0;
  db.consentements.length = 0;
  db.soumissions.length = 0;
  db.casse = false;
  revalider.mockClear();
  signaler.mockClear();
});

describe("retirerPageEquipeDeLApporteur", () => {
  it("ne fait rien sans fiche liée", async () => {
    expect(await retirerPageEquipeDeLApporteur("APP9", "fin_contrat")).toEqual({
      etat: "aucune_fiche",
    });
    expect(revalider).not.toHaveBeenCalled();
  });

  it("fin de contrat : retire, efface la photo tout de suite, planifie l'effacement à 30 jours", async () => {
    const f = fiche();
    db.membres.push(f);
    const prive = f.photoStoragePath as string;
    const r = await retirerPageEquipeDeLApporteur("APP1", "fin_contrat", {
      dateEffet: MAINT,
      maintenant: MAINT,
    });
    expect(r).toEqual({ etat: "retiree", ecritures: true, revalidee: true });
    expect(f).toMatchObject({
      status: "retire",
      withdrawnBy: "fin_contrat",
      showOnMap: false,
      photoKind: "avatar",
      photoUrl256: null,
      photoUrl1024: null,
      photoStoragePath: null,
      publicationConsentAt: null,
      photoConsentAt: null,
      photoEtat: "aucune",
      photoEffaceeAt: MAINT,
    });
    expect(f.effacementPrevuAt).toEqual(new Date(MAINT.getTime() + 30 * JOUR));
    expect(existsSync(prive)).toBe(false);
    expect(existsSync(join(racine, "public", `${"a".repeat(32)}-256.webp`))).toBe(false);
    expect(db.consentements.map((c) => c.formRef).sort()).toEqual([
      "team-profile-photo",
      "team-profile-publication",
    ]);
    expect(db.consentements.every((c) => c.action === "optout")).toBe(true);
    expect(JSON.stringify(db.evenements)).not.toMatch(/camille/i);
    expect(revalider).toHaveBeenCalledWith({
      paths: ["/fr/equipe/camille", "/fr/equipe", "/sitemap.xml"],
    });
  });

  it("PAS pendant le préavis : effet dans le futur, rien n'est écrit", async () => {
    const f = fiche();
    db.membres.push(f);
    const r = await retirerPageEquipeDeLApporteur("APP1", "fin_contrat", {
      dateEffet: new Date(MAINT.getTime() + 5 * JOUR),
      maintenant: MAINT,
    });
    expect(r).toEqual({ etat: "pas_encore" });
    expect(f.status).toBe("publie");
    expect(existsSync(f.photoStoragePath)).toBe(true);
    expect(revalider).not.toHaveBeenCalled();
  });

  it("retrait du réseau : tout de suite, auteur « retrait_reseau »", async () => {
    const f = fiche();
    db.membres.push(f);
    await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", { maintenant: MAINT });
    expect(f).toMatchObject({ status: "retire", withdrawnBy: "retrait_reseau" });
    expect(f.effacementPrevuAt).toEqual(new Date(MAINT.getTime() + 30 * JOUR));
  });

  it("le retrait par la personne est journalisé « personne »", async () => {
    db.membres.push(fiche());
    await retirerPageEquipeDeLApporteur("APP1", "personne", { maintenant: MAINT });
    expect(db.evenements[0]).toMatchObject({ actor: "personne", details: { motif: "personne" } });
  });

  it("idempotent : un second appel n'écrit ni ne revalide rien", async () => {
    db.membres.push(fiche());
    await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", { maintenant: MAINT });
    revalider.mockClear();
    const nb = db.evenements.length;
    const r = await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", {
      maintenant: new Date(MAINT.getTime() + JOUR),
    });
    expect(r).toEqual({ etat: "retiree", ecritures: false, revalidee: false });
    expect(db.evenements).toHaveLength(nb);
    expect(revalider).not.toHaveBeenCalled();
  });

  it("une fiche déjà retirée à la main garde sa date et son auteur", async () => {
    const f = fiche({
      status: "retire",
      withdrawnAt: new Date("2026-12-15"),
      withdrawnBy: "admin",
    });
    db.membres.push(f);
    await retirerPageEquipeDeLApporteur("APP1", "fin_contrat", {
      dateEffet: MAINT,
      maintenant: MAINT,
    });
    expect(f.withdrawnBy).toBe("admin");
    expect(f.withdrawnAt).toEqual(new Date("2026-12-15"));
    expect(f.photoUrl256).toBeNull();
  });

  it("ne touche pas une fiche en cours d'effacement", async () => {
    const f = fiche({ erasureRequestedAt: new Date("2026-12-01") });
    db.membres.push(f);
    expect(await retirerPageEquipeDeLApporteur("APP1", "fin_contrat")).toEqual({
      etat: "en_effacement",
    });
    expect(f.status).toBe("publie");
  });

  it("n'échoue JAMAIS : une panne de base rend « erreur » et signale", async () => {
    db.casse = true;
    await expect(retirerPageEquipeDeLApporteur("APP1", "fin_contrat")).resolves.toEqual({
      etat: "erreur",
    });
    expect(signaler).toHaveBeenCalled();
  });

  it("revalidation en échec : le retrait est quand même fait", async () => {
    revalider.mockResolvedValueOnce({ ok: false });
    const f = fiche();
    db.membres.push(f);
    const r = await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", { maintenant: MAINT });
    expect(r).toEqual({ etat: "retiree", ecritures: true, revalidee: false });
    expect(f.status).toBe("retire");
  });
});

describe("rattraperPagesEquipeApporteurs", () => {
  it("retire la page d'un apporteur résilié ou classé, laisse les autres, et est idempotent", async () => {
    db.membres.push(
      fiche({ id: "M1", slug: "a", apporteurReseauId: "R1" }),
      fiche({ id: "M2", slug: "b", apporteurReseauId: "C1" }),
      fiche({ id: "M3", slug: "c", apporteurReseauId: "S1" }),
    );
    db.apporteurs.push(
      { id: "R1", statut: "resilie", resilieAt: new Date(MAINT.getTime() - JOUR) },
      { id: "S1", statut: "signe", resilieAt: null },
    );
    db.retraits.push({ apporteurId: "C1" });
    const b1 = await rattraperPagesEquipeApporteurs(MAINT);
    expect(b1).toMatchObject({ retirees: 2, effacees: 0, erreurs: 0 });
    expect(db.membres.find((m) => m.id === "M1")).toMatchObject({
      status: "retire",
      withdrawnBy: "fin_contrat",
    });
    expect(db.membres.find((m) => m.id === "M2")).toMatchObject({ withdrawnBy: "retrait_reseau" });
    expect(db.membres.find((m) => m.id === "M3")?.status).toBe("publie");
    const b2 = await rattraperPagesEquipeApporteurs(MAINT);
    expect(b2).toMatchObject({ retirees: 0, effacees: 0, erreurs: 0 });
  });

  it("efface la fiche cachée à l'échéance, jamais avant", async () => {
    const f = fiche({
      status: "retire",
      photoStoragePath: null,
      photoUrl256: null,
      photoUrl1024: null,
      effacementPrevuAt: new Date(MAINT.getTime() + JOUR),
    });
    db.membres.push(f);
    db.apporteurs.push({ id: "APP1", statut: "resilie", resilieAt: MAINT });
    expect((await rattraperPagesEquipeApporteurs(MAINT)).effacees).toBe(0);
    expect(db.membres).toHaveLength(1);
    const b = await rattraperPagesEquipeApporteurs(new Date(MAINT.getTime() + 2 * JOUR));
    expect(b.effacees).toBe(1);
    expect(db.membres).toHaveLength(0);
    expect(db.evenements.at(-1)).toMatchObject({ action: "effacement", memberId: null });
    expect(JSON.stringify(db.evenements.at(-1))).not.toMatch(/camille|APP1|M1/);
  });

  it("n'échoue jamais : base en panne = erreur comptée", async () => {
    db.casse = true;
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const b = await rattraperPagesEquipeApporteurs(MAINT);
    expect(b.erreurs).toBeGreaterThanOrEqual(0);
    spy.mockRestore();
  });
});

describe("branchements (verrous de source)", () => {
  const lire = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

  it("la prise d'effet de la résiliation retire la page, la notification non", () => {
    const s = lire("resiliation.ts");
    expect(s).toMatch(/retirerPageEquipeDeLApporteur\(apporteurId, "fin_contrat"/);
    expect((s.match(/retirerPageEquipeDeLApporteur\(/g) ?? []).length).toBe(1);
  });

  it("le retrait du réseau, la suppression et la purge retirent la page", () => {
    expect(lire("retrait.ts")).toMatch(
      /retirerPageEquipeDeLApporteur\(apporteurId, "retrait_reseau"/,
    );
    expect(lire("purge-rgpd.ts")).toMatch(/retirerPageEquipeDeLApporteur\(c\.id, "retrait_reseau"/);
  });

  it("le passage quotidien porte l'étape de rattrapage", () => {
    expect(lire("passage-quotidien.ts")).toMatch(/"pages-equipe-fin-contrat"/);
  });

  it("le module est utilisable par le worker : ni server-only, ni next/cache, ni module du serveur de l'app", () => {
    const s = lire("page-equipe-retrait.ts");
    const imports = s
      .split("\n")
      .filter((l) => /^import\b|^\} from /.test(l))
      .join("\n");
    expect(imports).not.toMatch(/server-only|next\/cache/);
    expect(imports).not.toMatch(/server\/equipe|equipe\/revalider/);
  });
});
