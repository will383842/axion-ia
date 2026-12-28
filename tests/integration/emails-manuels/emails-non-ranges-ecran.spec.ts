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
import type { Onglet } from "../../../src/features/emails-non-ranges/onglets";
import { encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";

const db = new PrismaClient();
const PREFIXE = `ecran-${randomUUID().slice(0, 8)}`;
const compte = randomUUID();
const LE = new Date("2026-12-21T10:00:00Z");
let ids: Record<string, string> = {};

const semer = async (): Promise<void> => {
  const lignes: Record<string, Record<string, unknown>> = {
    recent: { recuLe: new Date("2026-12-20T10:00:00Z") },
    ancien: { recuLe: new Date("2026-12-10T10:00:00Z"), categorie: "candidature" },
    reserve: { categorie: "dpo-handicap", objetChiffre: null },
    futur: { categorie: "categorie-future" },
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
  await db.adminUser.create({
    data: { id: compte, name: "Test", email: `${PREFIXE}@exemple-fictif.fr`, passwordHash: "x" },
  });
});
beforeEach(async () => {
  await vider();
  await semer();
});
afterAll(async () => {
  await vider();
  await db.activityLog.deleteMany({ where: { adminUserId: compte } });
  await db.adminUser.deleteMany({ where: { id: compte } });
  await db.$disconnect();
});

describe("listes et compteurs", () => {
  it("administrateur : tout sauf les lignes à l'écart, le plus ancien en tête", async () => {
    const aTraiter = await noms("a-traiter", "admin");
    expect(aTraiter[0]).toBe("ancien");
    expect(aTraiter.at(-1)).toBe("recent");
    expect([...aTraiter].sort()).toEqual(["ancien", "futur", "recent", "reserve"]);
    expect(await noms("traites", "admin")).toEqual(["traite"]);
    expect((await noms("ranges", "admin")).sort()).toEqual(["fiche", "message"]);
    expect(await noms("spam", "admin")).toEqual(["spam"]);
    expect(await compterEmailsNonRanges("admin")).toBe(4);
  });
  it("secrétaire : ni la catégorie réservée, ni une catégorie inconnue, en liste comme en pastille", async () => {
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
    expect(await etat("recent")).toMatchObject({ traiteLe: null, traitePar: null });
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
  it("remettre à traiter : « connu » pour ne plus être rangé ; refusé si le message est dans une fiche", async () => {
    en("admin");
    expect(await remettreATraiterAction(id("fiche"))).toMatchObject({ ok: true });
    expect(await etat("fiche")).toMatchObject({
      rangeLe: null,
      rangeMotif: null,
      situation: "connu",
    });
    expect(await remettreATraiterAction(id("message"))).toMatchObject({ ok: false });
    expect(await etat("message")).toMatchObject({ rangeMotif: "message-range" });
  });
  it("une ligne mise à l'écart ne revient par aucun geste", async () => {
    en("super_admin");
    expect(await marquerTraitesAction([id("ecarte")])).toMatchObject({ ok: false });
    expect(await rouvrirAction(id("ecarteTraite"))).toMatchObject({ ok: false });
    expect((await etat("ecarteTraite")).traiteLe).toEqual(LE);
  });
});
