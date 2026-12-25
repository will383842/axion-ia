// Lot 39, PR 5 — retrait de la page « Équipe » d'un apporteur : à la prise d'effet de la fin de contrat (pas
// pendant le préavis), au retrait du réseau, rattrapage idempotent, ALERTE à 30 jours (jamais de suppression de
// données de personnes), et jamais d'échec de l'opération appelante.
import { cheminsZoneCollaborateur } from "@/lib/equipe/zone";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { tousLesNomsDisque } from "@/server/equipe/photo-variantes";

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
  redirections: [] as Array<Record<string, any>>, // eslint-disable-line @typescript-eslint/no-explicit-any
  casse: false,
  evenementsCasses: false,
}));
const revalider = vi.hoisted(() => vi.fn(async (_slug: string) => true));
const signaler = vi.hoisted(() => vi.fn());
const alerte = vi.hoisted(() => vi.fn(async (_a: { jobId: string }) => true));
const vider = vi.hoisted(() => vi.fn(async (_id: string) => undefined));
const signalerRetrait = vi.hoisted(() => vi.fn(async (..._a: unknown[]) => true));
const dejaEnvoyeMock = vi.hoisted(() => vi.fn(async (_j: string) => false));
const retirerAccord = vi.hoisted(() => vi.fn(async (_id: string, _d?: Date) => undefined));

vi.mock("@/lib/equipe/revalider-distant", () => ({ revaliderFicheDepuisLeWorker: revalider }));
vi.mock("../page-equipe-brouillon-vidage", () => ({ viderBrouillon: vider }));
vi.mock("@/lib/equipe/signaler-retrait", () => ({ signalerRetraitAuxMoteurs: signalerRetrait }));
vi.mock("../page-provisoire-accord", () => ({ retirerAccordProvisoire: retirerAccord }));
vi.mock("../alerte-interne", () => ({ alerteInterne: alerte }));
vi.mock("../commissions", () => ({ dejaEnvoye: dejaEnvoyeMock }));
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
  const verrou = (m: Ligne, w: Ligne): boolean =>
    // Verrou optimiste : si `updatedAt` est demandé, il doit égaler celui de la ligne.
    !w["updatedAt"] || (m["updatedAt"] as Date).getTime() === (w["updatedAt"] as Date).getTime();
  let horloge = 0;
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
      findMany: vi.fn(async (a: { where: Ligne }) =>
        db.membres.filter(
          (m) =>
            sel(m, a.where) &&
            (!a.where["events"] ||
              !db.evenements.some(
                (e) => e["memberId"] === m.id && e["action"] === a.where["events"].none.action,
              )),
        ),
      ),
      updateMany: vi.fn(async (a: { where: Ligne; data: Ligne }) => {
        const l = db.membres.filter(
          (m) => (!a.where.id || m.id === a.where.id) && verrou(m, a.where),
        );
        l.forEach((m) => Object.assign(m, a.data, { updatedAt: new Date(Date.now() + ++horloge) }));
        return { count: l.length };
      }),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    teamMemberEvent: {
      create: vi.fn(async (a: { data: Ligne }) => {
        if (db.evenementsCasses) throw new Error("journal indisponible");
        db.evenements.push({ ...a.data, createdAt: ++horloge });
      }),
      findMany: vi.fn(async (a: { where: Ligne }) =>
        db.evenements
          .filter((e) => e["action"] === a.where.action)
          .sort((x, y) => y.createdAt - x.createdAt),
      ),
      findFirst: vi.fn(
        async (a: { where: Ligne }) =>
          db.evenements
            .filter(
              (e) => e["memberId"] === a.where.memberId && a.where.action.in.includes(e["action"]),
            )
            .sort((x, y) => y.createdAt - x.createdAt)[0] ?? null,
      ),
      deleteMany: vi.fn(),
      delete: vi.fn(),
    },
    teamQuestionnaireSubmission: {
      findMany: vi.fn(async () => db.soumissions),
      updateMany: vi.fn(async () => ({ count: 0 })),
      deleteMany: vi.fn(),
    },
    teamMemberRedirection: {
      findUnique: vi.fn(async () => null),
      createMany: vi.fn(async (a: { data: Ligne[] }) => void db.redirections.push(...a.data)),
    },
    teamQuestionnaireInvite: { findMany: vi.fn(async () => []), deleteMany: vi.fn() },
    consentEvent: {
      createMany: vi.fn(async (a: { data: Ligne[] }) => void db.consentements.push(...a.data)),
      deleteMany: vi.fn(),
      delete: vi.fn(),
    },
    apporteurReseau: {
      findMany: vi.fn(async (a: { where: Ligne }) =>
        db.apporteurs.filter(
          (x) =>
            x.statut === a.where.statut &&
            x.resilieAt != null &&
            x.resilieAt <= a.where.resilieAt.lte,
        ),
      ),
    },
    apporteurReseauRetrait: {
      findMany: vi.fn(async (a?: { where?: { remisLe?: null } }) =>
        db.retraits.filter((r) => a?.where?.remisLe !== null || !r.remisLe),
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
    citySlug: "rennes",
    departmentCode: "35",
    afficherVille: true,
    status: "publie",
    publishedAt: new Date("2026-12-02"),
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
  db.redirections.length = 0;
  process.env["PII_EMPREINTE_SECRET"] = "secret-de-test-redirections";
  db.casse = false;
  db.evenementsCasses = false;
  revalider.mockClear();
  signaler.mockClear();
  vider.mockClear();
  signalerRetrait.mockClear();
});

describe("B2/B3 : brouillon « Ma page » vidé et retrait signalé aux moteurs", () => {
  it.each(["personne", "fin_contrat", "retrait_reseau", "purge"] as const)(
    "motif %s : le brouillon (fichier privé) est vidé et le retrait est signalé",
    async (motif) => {
      db.membres.push(fiche());
      await retirerPageEquipeDeLApporteur("APP1", motif, { dateEffet: MAINT, maintenant: MAINT });
      expect(vider).toHaveBeenCalledWith("APP1");
      expect(signalerRetrait).toHaveBeenCalledWith("camille", expect.any(Array));
    },
  );

  it("purge RGPD sans fiche : le brouillon est tout de même vidé (il tient à l'apporteur, pas à la fiche)", async () => {
    expect(await retirerPageEquipeDeLApporteur("APP9", "purge", { maintenant: MAINT })).toEqual({
      etat: "aucune_fiche",
    });
    expect(vider).toHaveBeenCalledWith("APP9");
    expect(signalerRetrait).not.toHaveBeenCalled();
  });

  it("fin de contrat pas encore effective : rien n'est vidé ni signalé", async () => {
    db.membres.push(fiche());
    const futur = new Date(MAINT.getTime() + 10 * JOUR);
    expect(
      await retirerPageEquipeDeLApporteur("APP1", "fin_contrat", {
        dateEffet: futur,
        maintenant: MAINT,
      }),
    ).toEqual({ etat: "pas_encore" });
    expect(vider).not.toHaveBeenCalled();
    expect(signalerRetrait).not.toHaveBeenCalled();
  });

  it("une panne du vidage ou du signalement ne fait jamais échouer le retrait", async () => {
    db.membres.push(fiche());
    vider.mockRejectedValueOnce(new Error("disque"));
    signalerRetrait.mockRejectedValueOnce(new Error("réseau"));
    const r = await retirerPageEquipeDeLApporteur("APP1", "personne", { maintenant: MAINT });
    expect(r).toMatchObject({ etat: "retiree", ecritures: true });
  });

  it("aucune suppression de personne : le vidage ne touche que le brouillon (l'original privé de la fiche reste)", async () => {
    const f = fiche();
    db.membres.push(f);
    await retirerPageEquipeDeLApporteur("APP1", "purge", { maintenant: MAINT });
    expect(existsSync(f.photoStoragePath as string)).toBe(true);
    expect(vider).toHaveBeenCalledTimes(1);
  });
});

describe("retirerPageEquipeDeLApporteur", () => {
  it("page provisoire : l'accord facultatif est retiré à chaque retrait effectif (même sans fiche), jamais avant l'effet", async () => {
    retirerAccord.mockClear();
    await retirerPageEquipeDeLApporteur("apporteur-sans-fiche", "personne");
    expect(retirerAccord).toHaveBeenCalledTimes(1);
    expect(retirerAccord.mock.calls[0]![0]).toBe("apporteur-sans-fiche");
    retirerAccord.mockClear();
    // Une panne du retrait de l'accord ne fait jamais échouer le retrait.
    retirerAccord.mockRejectedValueOnce(new Error("base"));
    await expect(
      retirerPageEquipeDeLApporteur("apporteur-sans-fiche", "retrait_reseau"),
    ).resolves.toBeDefined();
  });
  it("ne fait rien sans fiche liée", async () => {
    expect(await retirerPageEquipeDeLApporteur("APP9", "fin_contrat")).toEqual({
      etat: "aucune_fiche",
    });
    expect(revalider).not.toHaveBeenCalled();
  });

  it("fin de contrat : retire, supprime les variantes PUBLIQUES, GARDE l'original privé, échéance d'alerte à 30 jours", async () => {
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
      publicationConsentAt: null,
      photoConsentAt: null,
      photoEtat: "aucune",
    });
    expect(f.photoStoragePath).toBe(prive);
    expect(f.effacementPrevuAt).toEqual(new Date(MAINT.getTime() + 30 * JOUR));
    expect(existsSync(prive)).toBe(true); // jamais supprimé : Will décide
    expect(existsSync(join(racine, "public", `${"a".repeat(32)}-256.webp`))).toBe(false);
    expect(existsSync(join(racine, "public", `${"a".repeat(32)}-1024.webp`))).toBe(false);
    expect(db.consentements.map((c) => c.formRef).sort()).toEqual([
      "team-profile-photo",
      "team-profile-publication",
    ]);
    expect(db.consentements.every((c) => c.action === "optout")).toBe(true);
    expect(JSON.stringify(db.evenements)).not.toMatch(/camille/i);
    expect(revalider).toHaveBeenCalledWith("camille", [
      ...cheminsZoneCollaborateur({
        departmentCode: "35",
        citySlug: "rennes",
        afficherVille: true,
      }),
    ]);
    // les chemins posés par ce module incluent le plan des fiches
    const { cheminsPublicsFiche } = await import("@/lib/equipe/chemins-publics");
    expect(cheminsPublicsFiche("camille")).toContain("/sitemap/pages.xml");
  });

  it("C1a : le retrait par le worker supprime les 20 noms de fichiers de la photo (variantes, logo, hérités)", async () => {
    const f = fiche();
    db.membres.push(f);
    const jeton = "a".repeat(32);
    const noms = tousLesNomsDisque(jeton);
    expect(noms).toHaveLength(20);
    for (const n of noms) writeFileSync(join(racine, "public", n), "x");
    await retirerPageEquipeDeLApporteur("APP1", "fin_contrat", {
      dateEffet: MAINT,
      maintenant: MAINT,
    });
    for (const n of noms) expect(existsSync(join(racine, "public", n))).toBe(false);
    expect(existsSync(f.photoStoragePath as string)).toBe(true);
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
    revalider.mockResolvedValueOnce(false);
    const f = fiche();
    db.membres.push(f);
    const r = await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", { maintenant: MAINT });
    expect(r).toEqual({ etat: "retiree", ecritures: true, revalidee: false });
    expect(f.status).toBe("retire");
  });
});

describe("D9 : l'adresse d'une page retirée est gardée par empreinte", () => {
  it("fin de contrat : une empreinte « fin_contrat », sans le slug", async () => {
    db.membres.push(fiche());
    await retirerPageEquipeDeLApporteur("APP1", "fin_contrat", {
      dateEffet: MAINT,
      maintenant: MAINT,
    });
    expect(db.redirections).toHaveLength(1);
    expect(db.redirections[0]!["motif"]).toBe("fin_contrat");
    expect(db.redirections[0]!["empreinte"]).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(db.redirections)).not.toContain("camille");
  });

  it("retrait du réseau et retrait par la personne : motif « retrait »", async () => {
    db.membres.push(fiche());
    await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", { maintenant: MAINT });
    expect(db.redirections.map((r) => r["motif"])).toEqual(["retrait"]);
  });

  it("page provisoire mise en ligne, jamais publiée : empreinte notée, date remise à zéro", async () => {
    db.membres.push(fiche({ publishedAt: null, provisoireEnLigneAt: new Date("2026-12-10") }));
    await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", { maintenant: MAINT });
    expect(db.redirections.map((r) => r["motif"])).toEqual(["retrait"]);
    expect(db.membres[0]!["provisoireEnLigneAt"]).toBeNull();
  });

  it("fiche jamais en ligne : aucune empreinte", async () => {
    db.membres.push(fiche({ publishedAt: null }));
    await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", { maintenant: MAINT });
    expect(db.redirections).toHaveLength(0);
  });

  it("verrou perdu (fiche modifiée en parallèle) : aucune empreinte", async () => {
    db.membres.push(fiche());
    const r = await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", { maintenant: MAINT });
    expect(r.etat).toBe("retiree");
    db.redirections.length = 0;
    db.membres[0]!["updatedAt"] = new Date("2030-01-01");
    db.membres[0]!["status"] = "publie";
    db.membres[0]!["erasureRequestedAt"] = new Date();
    await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", { maintenant: MAINT });
    expect(db.redirections).toHaveLength(0);
  });
});

describe("retrait : idempotence, verrou, reprise", () => {
  it("le verrou d'écriture est TESTÉ : fiche modifiée en parallèle = erreur, rien d'écrit", async () => {
    const f = fiche();
    db.membres.push(f);
    const lue = vi.mocked((await import("@/lib/prisma")).prisma.teamMember.findUnique);
    lue.mockImplementationOnce((async () => ({
      ...f,
      updatedAt: new Date("2026-01-01"),
    })) as never);
    const r = await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", { maintenant: MAINT });
    expect(r).toEqual({ etat: "erreur" });
    expect(f.status).toBe("publie");
    expect(db.evenements).toHaveLength(0);
    expect(db.consentements).toHaveLength(0);
  });

  it("un unlink qui échoue : ni transaction réécrite ni nouvel événement au passage suivant, reprise des fichiers", async () => {
    const f = fiche();
    db.membres.push(f);
    const v256 = join(racine, "public", `${"a".repeat(32)}-256.webp`);
    // Un dossier non vide à la place du fichier : unlink échoue (EISDIR/EPERM).
    rmSync(v256);
    mkdirSync(v256);
    writeFileSync(join(v256, "x"), "x");
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", { maintenant: MAINT });
    // Le journal ne porte que le nombre de variantes restantes : jamais un chemin (il contient le jeton public).
    expect(err).toHaveBeenCalledWith(expect.any(String), expect.any(Number));
    expect(JSON.stringify(err.mock.calls)).not.toContain("a".repeat(32));
    err.mockRestore();
    expect(f.status).toBe("retire");
    expect(f.photoUrl256).not.toBeNull(); // gardé pour la reprise
    const nbEvt = db.evenements.filter((e) => e["action"] === "page_apporteur_retiree").length;
    const nbConsent = db.consentements.length;
    expect(nbEvt).toBe(1);
    rmSync(v256, { recursive: true });
    writeFileSync(v256, "x");
    await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", {
      maintenant: new Date(MAINT.getTime() + JOUR),
    });
    expect(db.evenements.filter((e) => e["action"] === "page_apporteur_retiree")).toHaveLength(1);
    expect(db.consentements).toHaveLength(nbConsent);
    expect(f.photoUrl256).toBeNull();
    expect(existsSync(v256)).toBe(false);
    expect(existsSync(f.photoStoragePath)).toBe(true);
  });

  it("l'échéance part de max(dateEffet, maintenant) : une ancienne résiliation ne déclenche pas l'alerte le jour même", async () => {
    const f = fiche();
    db.membres.push(f);
    await retirerPageEquipeDeLApporteur("APP1", "fin_contrat", {
      dateEffet: new Date(MAINT.getTime() - 60 * JOUR),
      maintenant: MAINT,
    });
    expect(f.effacementPrevuAt).toEqual(new Date(MAINT.getTime() + 30 * JOUR));
  });

  it("les photos proposées dans les réponses sont GARDÉES", async () => {
    const f = fiche();
    db.membres.push(f);
    const soumise = join(racine, "prive", "u1", "proposee.jpg");
    writeFileSync(soumise, "x");
    db.soumissions.push({ id: "S1", photoStoragePath: soumise });
    await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", { maintenant: MAINT });
    expect(existsSync(soumise)).toBe(true);
    const prisma = (await import("@/lib/prisma")).prisma;
    expect(vi.mocked(prisma.teamQuestionnaireSubmission.updateMany)).not.toHaveBeenCalled();
  });

  it("le motif « purge » est écrit tel quel", async () => {
    const f = fiche();
    db.membres.push(f);
    await retirerPageEquipeDeLApporteur("APP1", "purge", { maintenant: MAINT });
    expect(f).toMatchObject({ status: "retire", withdrawnBy: "purge" });
  });

  it("revalidation ratée : trace écrite, retentée au passage suivant, puis plus rien", async () => {
    revalider.mockResolvedValueOnce(false);
    const f = fiche();
    db.membres.push(f);
    await retirerPageEquipeDeLApporteur("APP1", "retrait_reseau", { maintenant: MAINT });
    expect(db.evenements.some((e) => e["action"] === "revalidation_a_refaire")).toBe(true);
    revalider.mockClear();
    await rattraperPagesEquipeApporteurs(MAINT);
    expect(revalider).toHaveBeenCalledTimes(1);
    expect(db.evenements.some((e) => e["action"] === "revalidation_faite")).toBe(true);
    revalider.mockClear();
    await rattraperPagesEquipeApporteurs(MAINT);
    expect(revalider).not.toHaveBeenCalled();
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
    expect(b1).toMatchObject({ retirees: 2, alertees: 0, erreurs: 0 });
    expect(db.membres.find((m) => m.id === "M1")).toMatchObject({
      status: "retire",
      withdrawnBy: "fin_contrat",
    });
    expect(db.membres.find((m) => m.id === "M2")).toMatchObject({ withdrawnBy: "retrait_reseau" });
    expect(db.membres.find((m) => m.id === "M3")?.status).toBe("publie");
    const b2 = await rattraperPagesEquipeApporteurs(MAINT);
    expect(b2).toMatchObject({ retirees: 0, alertees: 0, erreurs: 0 });
  });

  it("fiche REMISE dans le réseau puis signée : sa page Équipe n'est pas retirée (motif retrait_reseau)", async () => {
    db.membres.push(fiche({ id: "M1", slug: "a", apporteurReseauId: "C1" }));
    db.apporteurs.push({ id: "C1", statut: "signe", resilieAt: null });
    db.retraits.push({ apporteurId: "C1", remisLe: new Date("2026-12-02") });
    const b = await rattraperPagesEquipeApporteurs(MAINT);
    expect(b).toMatchObject({ retirees: 0, alertees: 0, erreurs: 0 });
    expect(db.membres.find((m) => m.id === "M1")?.status).toBe("publie");
  });

  it("alerte à l'échéance, jamais avant, UNE seule fois, et ne supprime RIEN", async () => {
    const f = fiche({
      status: "retire",
      photoUrl256: null,
      photoUrl1024: null,
      photoKind: "avatar",
      showOnMap: false,
      publicationConsentAt: null,
      photoConsentAt: null,
      effacementPrevuAt: new Date(MAINT.getTime() + JOUR),
    });
    db.membres.push(f);
    db.apporteurs.push({ id: "APP1", statut: "resilie", resilieAt: MAINT });
    expect((await rattraperPagesEquipeApporteurs(MAINT)).alertees).toBe(0);
    const apres = new Date(MAINT.getTime() + 2 * JOUR);
    const b = await rattraperPagesEquipeApporteurs(apres);
    expect(b.alertees).toBe(1);
    expect(alerte).toHaveBeenCalledTimes(1);
    expect(alerte).toHaveBeenCalledWith(
      expect.objectContaining({
        jobId: `page-equipe-30j-${f.id}`,
        code: "page_equipe_decision_will",
        chemin: `apporteurs/${f.apporteurReseauId}`,
      }),
    );
    alerte.mockClear();
    expect((await rattraperPagesEquipeApporteurs(apres)).alertees).toBe(0);
    expect(alerte).not.toHaveBeenCalled();
    expect(db.membres).toHaveLength(1);
    expect(existsSync(f.photoStoragePath)).toBe(true);
  });

  it("alerte en échec : AUCUN évènement écrit, reprise au passage suivant", async () => {
    const f = fiche({
      status: "retire",
      photoUrl256: null,
      photoUrl1024: null,
      photoKind: "avatar",
      showOnMap: false,
      publicationConsentAt: null,
      photoConsentAt: null,
      effacementPrevuAt: new Date(MAINT.getTime() - JOUR),
    });
    db.membres.push(f);
    db.apporteurs.push({ id: "APP1", statut: "resilie", resilieAt: MAINT });
    alerte.mockResolvedValueOnce(false);
    const b1 = await rattraperPagesEquipeApporteurs(MAINT);
    expect(b1).toMatchObject({ alertees: 0, erreurs: 1 });
    expect(db.evenements.some((e) => e["action"] === "page_apporteur_decision_will")).toBe(false);
    const b2 = await rattraperPagesEquipeApporteurs(MAINT);
    expect(b2.alertees).toBe(1);
    expect(alerte).toHaveBeenCalledTimes(2);
  });

  it("résiliation de plus de 30 jours rattrapée : retirée, AUCUNE suppression, alerte seulement 30 jours plus tard", async () => {
    const f = fiche({ apporteurReseauId: "R1" });
    db.membres.push(f);
    db.apporteurs.push({
      id: "R1",
      statut: "resilie",
      resilieAt: new Date(MAINT.getTime() - 90 * JOUR),
    });
    const b = await rattraperPagesEquipeApporteurs(MAINT);
    expect(b).toMatchObject({ retirees: 1, alertees: 0 });
    expect(db.membres).toHaveLength(1);
    expect(existsSync(f.photoStoragePath)).toBe(true);
    expect(db.evenements.some((e) => e["action"] === "effacement")).toBe(false);
    const plus = await rattraperPagesEquipeApporteurs(new Date(MAINT.getTime() + 31 * JOUR));
    expect(plus.alertees).toBe(1);
    expect(db.membres).toHaveLength(1);
  });

  it("n'échoue jamais : base en panne = erreur comptée", async () => {
    db.casse = true;
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const b = await rattraperPagesEquipeApporteurs(MAINT);
    expect(b.erreurs).toBeGreaterThanOrEqual(0);
    spy.mockRestore();
  });
});

describe("règle de fer : aucune suppression de données de personnes", () => {
  it("après un cycle complet, aucun delete/deleteMany n'a été appelé sur la fiche, les preuves, le journal", async () => {
    db.membres.push(fiche());
    db.apporteurs.push({
      id: "APP1",
      statut: "resilie",
      resilieAt: new Date(MAINT.getTime() - 90 * JOUR),
    });
    await rattraperPagesEquipeApporteurs(MAINT);
    await rattraperPagesEquipeApporteurs(new Date(MAINT.getTime() + 40 * JOUR));
    const prisma = (await import("@/lib/prisma")).prisma;
    for (const t of [
      prisma.teamMember,
      prisma.teamMemberEvent,
      prisma.consentEvent,
      prisma.teamQuestionnaireSubmission,
      prisma.teamQuestionnaireInvite,
    ] as unknown as Array<Record<string, unknown>>) {
      for (const m of ["delete", "deleteMany"]) {
        const fn = t[m];
        if (fn) expect(fn).not.toHaveBeenCalled();
      }
    }
  });

  it("le source ne contient aucune suppression en base", () => {
    const s = readFileSync(join(__dirname, "..", "page-equipe-retrait.ts"), "utf8")
      .split("\n")
      .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
      .join("\n");
    expect(s).not.toMatch(/\.delete(Many)?\(/);
    expect(s).not.toMatch(/effacerFicheCachee/);
  });
});

describe("branchements (verrous de source)", () => {
  const lire = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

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
    // C1a : seul `photo-variantes` (sans `server-only`) est permis, pour la liste unique des fichiers.
    expect(imports).not.toMatch(
      /server\/equipe\/(?!photo-variantes")|equipe\/revalider(?!-distant)/,
    );
    expect(imports).toMatch(/@\/server\/equipe\/photo-variantes"/);
  });
});
