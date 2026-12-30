/**
 * Écran « E-mails non rangés » sur un VRAI Postgres (lot du 28/12/2026, PR 3) : listes, compteurs, droits et
 * gestes. `pnpm test:integration tests/integration/emails-manuels`. Données fictives ; aucun envoi, aucun réseau.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
  return { session: null as null | { user: { id: string; role: string } } };
});
vi.mock("@/auth", () => ({ auth: async () => m.session }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { PrismaClient } from "../../../prisma/generated/client";
import {
  marquerTraitesAction,
  remettreATraiterAction,
  rouvrirAction,
} from "../../../src/features/emails-non-ranges/actions";
import {
  compterEmailsNonRanges,
  lireEmailsNonRanges,
} from "../../../src/features/emails-non-ranges/lecture";
import { REMETTRE_A_TRAITER } from "../../../src/features/emails-non-ranges/categories";
import type { Onglet } from "../../../src/features/emails-non-ranges/onglets";
import {
  getActivityLogStatsAction,
  listActivityLogsAction,
} from "../../../src/features/admin-activity-logs/actions";
import { lireActiviteRecente } from "../../../src/features/admin-activity-logs/activite-recente";
import { encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";

const db = new PrismaClient();
const PREFIXE = `ecran-${randomUUID().slice(0, 8)}`;
const compte = randomUUID();
const collegue = randomUUID();
const LE = new Date("2026-12-21T10:00:00Z");
let ids: Record<string, string> = {};

const semer = async (): Promise<void> => {
  const lignes: Record<string, Record<string, unknown>> = {
    recent: { recuLe: new Date("2026-12-20T10:00:00Z") },
    ancien: { recuLe: new Date("2026-12-10T10:00:00Z"), categorie: "candidature" },
    reserve: { categorie: "dpo-handicap", objetChiffre: null },
    spam: { dossier: "spam" },
    traite: { traiteLe: LE },
    fiche: { rangeLe: LE, rangeMotif: "fiche-creee" },
    message: { rangeLe: LE, rangeMotif: "message-range" },
    ecarte: { ecarteLe: LE },
    ecarteTraite: { ecarteLe: LE, traiteLe: LE },
  };
  ids = {};
  for (const [nom, plus] of Object.entries(lignes)) {
    const adresse = `${PREFIXE}-${nom}@exemple-fictif.fr`;
    const { id } = await db.emailNonRange.create({
      data: {
        zohoMessageId: `${PREFIXE}-${nom}`,
        dossier: "reception",
        recuLe: new Date("2026-12-15T10:00:00Z"),
        fromEmailHash: hashEmailForLookup(adresse) as string,
        adresseChiffree: encryptPii(adresse),
        objetChiffre: encryptPii(nom),
        categorie: "autre",
        destinataire: "boite@exemple-fictif.fr",
        situation: "inconnu",
        ...plus,
      },
    });
    ids[nom] = id;
  }
};
const vider = () =>
  db.emailNonRange.deleteMany({ where: { zohoMessageId: { startsWith: PREFIXE } } });
const id = (nom: string): string => ids[nom] as string;
const etat = (nom: string) => db.emailNonRange.findUniqueOrThrow({ where: { id: id(nom) } });
const noms = async (onglet: Onglet, role: string): Promise<string[]> => {
  const r = await lireEmailsNonRanges({ onglet, categorie: null, page: 1 }, role);
  if (r.etat !== "ok") throw new Error(r.etat);
  expect(r.parOnglet[onglet]).toBe(r.total);
  return r.lignes.map((l) => Object.keys(ids).find((n) => ids[n] === l.id) ?? "?");
};
const en = (role: string) => (m.session = { user: { id: compte, role } });

beforeAll(async () => {
  if (!/@(localhost|127\.0\.0\.1|postgres)[:/]/.test(process.env["DATABASE_URL"] ?? "")) {
    throw new Error("base non locale : ce test écrit des lignes");
  }
  if ((await db.emailNonRange.count()) > 0) throw new Error("table non vide : comptes faussés");
  await db.adminUser.createMany({
    data: [compte, collegue].map((c, i) => ({
      id: c,
      name: "Test",
      email: `${PREFIXE}-${i}@exemple-fictif.fr`,
      passwordHash: "x",
    })),
  });
});
beforeEach(async () => {
  await vider();
  await semer();
});
afterAll(async () => {
  await vider();
  await db.activityLog.deleteMany({ where: { adminUserId: { in: [compte, collegue] } } });
  await db.adminUser.deleteMany({ where: { id: { in: [compte, collegue] } } });
  await db.$disconnect();
});

describe("listes et compteurs", () => {
  it("administrateur : tout sauf les lignes à l'écart, le plus ancien en tête", async () => {
    const aTraiter = await noms("a-traiter", "admin");
    expect(aTraiter[0]).toBe("ancien");
    expect(aTraiter.at(-1)).toBe("recent");
    expect([...aTraiter].sort()).toEqual(["ancien", "recent", "reserve"]);
    expect(await noms("traites", "admin")).toEqual(["traite"]);
    expect((await noms("ranges", "admin")).sort()).toEqual(["fiche", "message"]);
    expect(await noms("spam", "admin")).toEqual(["spam"]);
    expect(await compterEmailsNonRanges("admin")).toBe(3);
  });
  it("secrétaire : sans la catégorie réservée, en liste comme en pastille", async () => {
    expect(await noms("a-traiter", "secretaire")).toEqual(["ancien", "recent"]);
    expect(await compterEmailsNonRanges("secretaire")).toBe(2);
    expect(await compterEmailsNonRanges("reader")).toBe(0);
  });
});

describe("gestes", () => {
  it("traité puis rouvert : la ligne revient telle quelle, et chaque geste est tracé", async () => {
    en("secretaire");
    expect(await marquerTraitesAction([id("recent"), id("ancien")])).toMatchObject({ nombre: 2 });
    expect(await etat("recent")).toMatchObject({ traitePar: compte });
    expect(await noms("a-traiter", "secretaire")).toEqual([]);
    expect(await marquerTraitesAction([id("recent")])).toMatchObject({ ok: false });
    expect(await rouvrirAction(id("recent"))).toMatchObject({ ok: true });
    expect(await etat("recent")).toMatchObject({
      traiteLe: null,
      traitePar: null,
      rangeMotif: "repris-a-la-main",
    });
    const traces = await db.activityLog.findMany({
      where: { adminUserId: compte, targetId: id("recent") },
      orderBy: { createdAt: "asc" },
    });
    expect(traces.map((t) => t.action)).toEqual([
      "emails_non_ranges.traite",
      "emails_non_ranges.rouvert",
    ]);
    expect(traces.every((t) => t.changes === null)).toBe(true);
  });
  it("secrétaire : la catégorie réservée ne bouge pas, même mêlée à une sélection permise", async () => {
    en("secretaire");
    expect(await marquerTraitesAction([id("recent"), id("reserve")])).toMatchObject({ nombre: 1 });
    expect((await etat("reserve")).traiteLe).toBeNull();
    en("admin");
    expect(await marquerTraitesAction([id("reserve")])).toMatchObject({ ok: true });
  });
  it("remettre à traiter : quel que soit le motif du rangement", async () => {
    en("admin");
    for (const nom of ["fiche", "message"]) {
      expect(await remettreATraiterAction(id(nom))).toMatchObject({ ok: true });
      expect(await etat(nom)).toMatchObject(REMETTRE_A_TRAITER);
    }
  });
  it("deux sélections simultanées qui se recoupent : chaque message n'a qu'une trace, de son auteur", async () => {
    const deux = [id("recent"), id("ancien"), id("reserve")];
    for (let tour = 0; tour < 15; tour++) {
      await db.emailNonRange.updateMany({
        where: { id: { in: deux } },
        data: { traiteLe: null, traitePar: null },
      });
      await db.activityLog.deleteMany({ where: { targetId: { in: deux } } });
      en("admin");
      const a = marquerTraitesAction(deux);
      m.session = { user: { id: collegue, role: "admin" } };
      const b = marquerTraitesAction([...deux].reverse());
      const nombres = (await Promise.all([a, b])).map((r) => (r.ok ? r.nombre : 0));
      expect(nombres[0]! + nombres[1]!).toBe(3);
      const traces = await db.activityLog.findMany({ where: { targetId: { in: deux } } });
      expect(traces).toHaveLength(3);
      const auteur = new Map(traces.map((t) => [t.targetId, t.adminUserId]));
      for (const l of await db.emailNonRange.findMany({ where: { id: { in: deux } } })) {
        expect(auteur.get(l.id)).toBe(l.traitePar);
      }
    }
  });
  it("une ligne mise à l'écart ne revient par aucun geste", async () => {
    en("super_admin");
    expect(await marquerTraitesAction([id("ecarte")])).toMatchObject({ ok: false });
    expect(await rouvrirAction(id("ecarteTraite"))).toMatchObject({ ok: false });
    expect((await etat("ecarteTraite")).traiteLe).toEqual(LE);
  });
});

describe("journal d'activité : les traces de l'écran", () => {
  const SANS_CIBLE = `${PREFIXE}.sans-cible`;
  const lire = async (role: string) => {
    en(role);
    const filtre = { adminUserId: compte };
    const [tout, parCible, parIdentifiant, stats, recente] = await Promise.all([
      listActivityLogsAction(filtre),
      listActivityLogsAction({ ...filtre, targetType: "EmailNonRange" }),
      listActivityLogsAction({ search: id("reserve") }),
      getActivityLogStatsAction(),
      lireActiviteRecente(role),
    ]);
    return { tout, parCible, parIdentifiant, stats, recente };
  };
  beforeEach(async () => {
    await db.activityLog.deleteMany({ where: { adminUserId: { in: [compte, collegue] } } });
    en("admin");
    await marquerTraitesAction([id("reserve")]);
    // Sans `targetType` : une ligne que tout le monde doit continuer à voir.
    await db.activityLog.create({ data: { adminUserId: compte, action: SANS_CIBLE } });
  });

  it.each(["super_admin", "admin"])("%s : les lit partout", async (role) => {
    const r = await lire(role);
    expect(r.tout.total).toBe(2);
    expect([r.parCible.total, r.parIdentifiant.total]).toEqual([1, 1]);
    expect(r.stats.map((s) => s.action)).toContain("emails_non_ranges.traite");
    expect(r.recente.map((l) => l.action)).toContain("emails_non_ranges.traite");
  });
  it.each(["responsable_qualite", "secretaire", "editor", "reader"])(
    "%s : ni liste, ni total, ni statistiques, ni activité récente",
    async (role) => {
      const r = await lire(role);
      expect(r.tout.items.map((l) => l.action)).toEqual([SANS_CIBLE]);
      expect(r.tout.total).toBe(1);
      for (const l of [r.parCible, r.parIdentifiant]) expect([l.total, l.items]).toEqual([0, []]);
      expect(JSON.stringify([r.stats, r.recente])).not.toContain("emails_non_ranges");
      expect(r.recente.map((l) => l.action)).toContain(SANS_CIBLE);
    },
  );
});
