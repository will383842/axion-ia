// @vitest-environment node
/** Lecture de l'écran et de la pastille : rôle, table absente, textes illisibles. Données fictives. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  count: vi.fn(),
  groupBy: vi.fn(),
  findMany: vi.fn(),
  setting: vi.fn(),
  alerte: vi.fn(),
}));
vi.mock("@sentry/nextjs", () => ({ captureMessage: m.alerte, captureException: m.alerte }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailNonRange: { count: m.count, groupBy: m.groupBy, findMany: m.findMany },
    setting: { findUnique: m.setting },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  PII_DECRYPT_PLACEHOLDER: "[clé absente]",
  decryptPii: (v: string | null) => {
    if (v === "abime") throw new Error("illisible");
    return v === null ? null : v.replace("enc:", "");
  },
}));

import { compterEmailsNonRanges, lireEmailsNonRanges } from "../lecture";

const ligne = (plus: Record<string, unknown> = {}) => ({
  id: "11111111-1111-4111-8111-111111111111",
  dossier: "reception",
  recuLe: new Date("2026-12-20T10:00:00Z"),
  adresseChiffree: "enc:camille@exemple-fictif.fr",
  nomChiffre: "enc:Camille Exemple",
  objetChiffre: "enc:Question",
  extraitChiffre: "enc:Bonjour",
  categorie: "autre",
  situation: "inconnu",
  aPieceJointe: false,
  traiteLe: null,
  rangeLe: null,
  rangeMotif: null,
  ...plus,
});
const demande = { onglet: "a-traiter", categorie: null, page: 1 } as const;
const absente = Object.assign(new Error("absente"), { code: "P2021" });

beforeEach(() => {
  vi.clearAllMocks();
  m.count.mockResolvedValue(3);
  m.groupBy.mockResolvedValue([{ categorie: "autre", _count: { _all: 120 } }]);
  m.findMany.mockResolvedValue([ligne()]);
  m.setting.mockResolvedValue(null);
});

describe("pastille", () => {
  it.each(["reader", "editor", null])("rôle %s : 0, sans lire la base", async (r) => {
    expect(await compterEmailsNonRanges(r)).toBe(0);
    expect(m.count).not.toHaveBeenCalled();
  });
  it("secrétaire : sans la catégorie réservée ; administrateur : tout", async () => {
    expect(await compterEmailsNonRanges("secretaire")).toBe(3);
    expect(m.count.mock.calls[0]![0].where.categorie.in).not.toContain("dpo-handicap");
    expect(m.count.mock.calls[0]![0].where).toMatchObject({
      dossier: "reception",
      traiteLe: null,
      rangeLe: null,
      ecarteLe: null,
    });
    await compterEmailsNonRanges("admin");
    expect(m.count.mock.calls[1]![0].where).not.toHaveProperty("categorie");
  });
  it("table absente : 0, sans alerte ; base en panne : 0, signalée sans contenu", async () => {
    m.count.mockRejectedValueOnce(absente);
    expect(await compterEmailsNonRanges("admin")).toBe(0);
    expect(m.alerte).not.toHaveBeenCalled();
    m.count.mockRejectedValueOnce(new Error("panne camille@exemple-fictif.fr"));
    expect(await compterEmailsNonRanges("admin")).toBe(0);
    expect(m.alerte).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(m.alerte.mock.calls)).not.toContain("camille");
  });
});

describe("liste", () => {
  it("rôle fermé : refusé avant toute lecture", async () => {
    expect(await lireEmailsNonRanges(demande, "editor")).toEqual({ etat: "refuse" });
    expect(m.count).not.toHaveBeenCalled();
    expect(m.findMany).not.toHaveBeenCalled();
  });
  it("secrétaire : la catégorie réservée est exclue de chaque requête et du filtre", async () => {
    const r = await lireEmailsNonRanges({ ...demande, categorie: "dpo-handicap" }, "secretaire");
    const appels = [...m.count.mock.calls, ...m.groupBy.mock.calls, ...m.findMany.mock.calls];
    expect(appels.length).toBeGreaterThanOrEqual(6);
    for (const [a] of appels) expect(JSON.stringify(a.where)).not.toContain("dpo-handicap");
    for (const [a] of appels) expect(a.where.categorie).toBeDefined();
    expect(JSON.stringify(r)).not.toContain("dpo-handicap");
  });
  it("50 par page, le plus ancien en tête ; une page trop loin ramène à la dernière", async () => {
    const r = await lireEmailsNonRanges({ ...demande, page: 99 }, "admin");
    expect(r).toMatchObject({ etat: "ok", page: 3, pages: 3, total: 120 });
    expect(m.findMany.mock.calls[0]![0]).toMatchObject({
      take: 50,
      skip: 100,
      orderBy: [{ recuLe: "asc" }, { id: "asc" }],
    });
  });
  it("Spam à vérifier : le plus récent en tête ; « À traiter » garde le plus ancien", async () => {
    await lireEmailsNonRanges({ ...demande, onglet: "spam" }, "admin");
    await lireEmailsNonRanges({ ...demande, onglet: "a-traiter" }, "admin");
    expect(m.findMany.mock.calls.map(([a]) => a.orderBy)).toEqual([
      [{ recuLe: "desc" }, { id: "asc" }],
      [{ recuLe: "asc" }, { id: "asc" }],
    ]);
  });
  it("table absente : indisponible ; autre panne : remonte", async () => {
    m.count.mockRejectedValue(absente);
    expect(await lireEmailsNonRanges(demande, "admin")).toEqual({ etat: "indisponible" });
    m.count.mockRejectedValue(new Error("panne"));
    await expect(lireEmailsNonRanges(demande, "admin")).rejects.toThrow("panne");
  });
  it("un texte illisible n'emporte pas la page ; un texte non gardé est dit", async () => {
    m.findMany.mockResolvedValue([
      ligne({ objetChiffre: "abime", nomChiffre: "abime", extraitChiffre: "abime" }),
      ligne({ objetChiffre: null, extraitChiffre: null }),
      ligne({ objetChiffre: "[clé absente]" }),
      ligne({ objetChiffre: null }),
    ]);
    const r = await lireEmailsNonRanges(demande, "admin");
    if (r.etat !== "ok") throw new Error("attendu : ok");
    expect(r.lignes.map((l) => l.objet)).toEqual([
      "Objet illisible",
      "Objet non affiché",
      "Objet illisible",
      "Sans objet",
    ]);
    expect(r.lignes[0]).toMatchObject({ nom: "Nom illisible", extrait: "Extrait illisible" });
    // Une seule alerte par page, avec un nombre et aucun texte.
    expect(m.alerte).toHaveBeenCalledTimes(1);
    expect(m.alerte.mock.calls[0]![1]).toMatchObject({ extra: { nombre: 4 } });
    expect(JSON.stringify(m.alerte.mock.calls)).not.toMatch(/abime|exemple-fictif|Bonjour/);
    expect(r.lignes[1]!.texteNonGarde).toBe(true);
    expect(r.lignes[0]!.texteNonGarde).toBe(false);
    expect(r.lignes[3]!.texteNonGarde).toBe(false);
  });
  it("rien d'illisible : aucune alerte ; libellés et motifs du relevé", async () => {
    const rangeLe = new Date("2026-12-21T08:00:00Z");
    m.findMany.mockResolvedValue([
      ligne({ rangeLe, rangeMotif: "message-range", categorie: "candidature" }),
      ligne({ rangeLe, rangeMotif: "motif-a-venir", categorie: "a-venir" }),
    ]);
    const r = await lireEmailsNonRanges({ ...demande, onglet: "ranges" }, "admin");
    if (r.etat !== "ok") throw new Error("attendu : ok");
    expect(r.lignes.map((l) => [l.categorie, l.rangement?.motif])).toEqual([
      ["Candidature", "Message rangé dans un dossier"],
      ["Autre", "Raison non précisée"],
    ]);
    expect(m.alerte).not.toHaveBeenCalled();
  });
  it("un compte rendu en panne ne prive pas de la liste", async () => {
    m.setting.mockRejectedValue(new Error("panne"));
    expect(await lireEmailsNonRanges(demande, "admin")).toMatchObject({
      etat: "ok",
      releve: null,
    });
    expect(m.alerte).toHaveBeenCalledTimes(1);
  });
});

describe("adresses de remplacement", () => {
  it.each([
    ["adresse-effacee@message.invalid", "Adresse effacée"],
    ["expediteur-illisible@message.invalid", "Adresse illisible"],
  ])("%s n'est jamais montrée comme un contact", async (fictive, affiche) => {
    m.findMany.mockResolvedValue([ligne({ adresseChiffree: `enc:${fictive}` })]);
    const r = await lireEmailsNonRanges(demande, "admin");
    expect(r).toMatchObject({ etat: "ok", lignes: [{ adresse: affiche }] });
    expect(JSON.stringify(r)).not.toContain("message.invalid");
  });
});

describe("étiquette « Administration »", () => {
  it.each([
    ["reception", "autre", "enc:noreply@urssaf.fr", "Administration"],
    ["spam", "autre", "enc:noreply@urssaf.fr", "Autre"],
    ["reception", "candidature", "enc:noreply@urssaf.fr", "Candidature"],
    ["reception", "autre", "enc:camille@exemple-fictif.fr", "Autre"],
  ])("%s, %s, %s : %s", async (dossier, categorie, adresseChiffree, attendue) => {
    m.findMany.mockResolvedValue([ligne({ dossier, categorie, adresseChiffree })]);
    expect(await lireEmailsNonRanges(demande, "admin")).toMatchObject({
      lignes: [{ categorie: attendue }],
    });
  });
});
