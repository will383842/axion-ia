/**
 * Lot OPCO A8 — envoi du dossier à l'entreprise. Témoins :
 *   · envoi automatique UNIQUE (un dossier qui a déjà un suivi ne repart pas) ;
 *   · interrupteur coupé → rien ne part, rien ne s'écrit ;
 *   · convention non signée → rien ne part ;
 *   · le dossier part en LIEN (jamais en pièce jointe) ;
 *   · file indisponible → le message ET le suivi sont retirés (réessai possible).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  dossierFinancement: { findUnique: vi.fn() },
  documentGenere: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
  enrollment: { findMany: vi.fn() },
  clientFusion: { findMany: vi.fn() },
  opcoSuiviEntreprise: { create: vi.fn(), update: vi.fn(), delete: vi.fn() },
  opcoSuiviMessage: { create: vi.fn(), delete: vi.fn() },
  activityLog: { create: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));

const m = vi.hoisted(() => ({
  enqueue: vi.fn(),
  kit: vi.fn(),
  pret: vi.fn(),
  zip: vi.fn(),
  upload: vi.fn(),
  verrou: vi.fn(),
}));
// ⚠️ Deux mocks ÉTROITS, assumés : leurs modules réels tirent `next-auth`, qui ne
// se charge pas sous Vitest (pas d'`importOriginal` possible). `envoi.ts`
// n'en importe que ces deux fonctions.
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: (...a: unknown[]) => m.enqueue(...a),
}));
vi.mock("@/server/qualiopi/documents/production/producteurs", () => ({
  produireKitOpco: (...a: unknown[]) => m.kit(...a),
}));
vi.mock("@/server/qualiopi/sessions/verrou-dossier-garde", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/qualiopi/sessions/verrou-dossier-garde")>()),
  assertDossierOuvertSiRegeneration: (...a: unknown[]) => m.verrou(...a),
}));
vi.mock("../dossier-pret-a-deposer-lecture", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../dossier-pret-a-deposer-lecture")>()),
  chargerDossierPretADeposer: (...a: unknown[]) => m.pret(...a),
}));
vi.mock("../dossier-pret-a-deposer-zip", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../dossier-pret-a-deposer-zip")>()),
  construireZipPretADeposer: (...a: unknown[]) => m.zip(...a),
}));
vi.mock("@/lib/r2-storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/r2-storage")>()),
  isR2Configured: () => true,
  uploadToR2: (...a: unknown[]) => m.upload(...a),
}));

import { envoyerDossierEntreprise, envoyerRelance } from "./envoi";
import { contexteSuivi } from "./lecture";
import { numerosDuZip } from "../perimetre-entreprise";

const NOW = new Date("2026-10-06T06:30:00.000Z");
const CLIENT = {
  id: "c1",
  raisonSociale: "ACME",
  contactNom: "Claire Martin",
  contactCivilite: "Mme",
  contactPrenom: "Claire",
  contactNomFamille: "MARTIN",
  contactEmail: "rh@acme.fr",
  contactTelephone: "06 12 34 56 78",
  opco: "atlas",
  opcoIdentifie: null,
};

function dossier(p: Record<string, unknown> = {}) {
  return {
    id: "d1",
    type: "opco",
    statut: "a_monter",
    depotFaitLe: null,
    accordEcritLe: null,
    accordAt: null,
    envoyeAt: null,
    trainingSessionId: "t1",
    client: CLIENT,
    trainingSession: {
      id: "t1",
      numero: "AXI-SESS-2026-042",
      titreSession: "IA au quotidien",
      dateDebut: new Date("2026-11-16T08:00:00.000Z"),
      client: CLIENT,
    },
    suiviEntreprise: null,
    ...p,
  };
}

function pret(conventionPresente = true) {
  return {
    numeroSession: "AXI-SESS-2026-042",
    intituleFormation: "IA au quotidien",
    raisonSociale: "ACME",
    bandeau: null,
    pieces: [{ cle: "convention", libelle: "Convention", presente: conventionPresente }],
    encart: { portailUrl: null },
  };
}

beforeEach(() => {
  vi.stubEnv("OPCO_SUIVI_ENTREPRISE_ENABLED", "true");
  vi.stubEnv("QUALIOPI_CERTIFICATION_OBTENUE", "true");
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5432/test");
  for (const groupe of Object.values(db)) for (const fn of Object.values(groupe)) fn.mockReset();
  for (const fn of Object.values(m)) fn.mockReset();
  db.dossierFinancement.findUnique.mockResolvedValue(dossier());
  db.documentGenere.findUnique.mockResolvedValue({ numero: "KIT-1", createdAt: NOW });
  db.opcoSuiviEntreprise.create.mockResolvedValue({ id: "s1" });
  db.opcoSuiviMessage.create.mockResolvedValue({ id: "m1" });
  db.opcoSuiviMessage.delete.mockResolvedValue({});
  db.opcoSuiviEntreprise.delete.mockResolvedValue({});
  db.activityLog.create.mockResolvedValue({});
  db.documentGenere.findMany.mockResolvedValue([]);
  db.enrollment.findMany.mockResolvedValue([]);
  db.clientFusion.findMany.mockResolvedValue([]);
  m.verrou.mockResolvedValue({ ok: true, sessionId: "t1" });
  m.pret.mockResolvedValue(pret());
  m.kit.mockResolvedValue({ ok: true, documentId: "k1", numero: "KIT-1" });
  m.zip.mockResolvedValue({
    base64: "UEsDBA==",
    filename: "dossier.zip",
    joints: ["KIT-1"],
    manquantes: [],
  });
  m.upload.mockResolvedValue({ key: "x", etag: null, sizeBytes: 4 });
  m.enqueue.mockResolvedValue({ enqueued: true });
});
afterEach(() => vi.unstubAllEnvs());

describe("envoi du dossier à l'entreprise", () => {
  it("dossier prêt : un suivi, un message, un e-mail avec LIEN de téléchargement, sans pièce jointe", async () => {
    const r = await envoyerDossierEntreprise({ dossierId: "d1", mode: "auto", now: NOW });
    expect(r).toEqual({ ok: true, messageId: "m1", garePourValidation: false });
    expect(db.opcoSuiviEntreprise.create).toHaveBeenCalledTimes(1);
    expect(db.opcoSuiviMessage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ etape: "envoi", rang: 0, question: "depot" }),
      }),
    );
    const [template, to, , payload, options] = m.enqueue.mock.calls[0]!;
    expect(template).toBe("opco-suivi-entreprise");
    expect(to).toBe("rh@acme.fr");
    expect(payload.lienDossier).toMatch(/\/api\/qualiopi\/suivi-opco\/[A-Za-z0-9_-]{43}\/dossier$/);
    expect(payload.liens.oui).toMatch(/\?reponse=oui$/);
    expect(options.attachments).toBeUndefined();
    expect(JSON.stringify(payload)).not.toContain("06 12 34 56 78");
    // Salutation par l'identité de la fiche, jamais par le nom complet.
    expect(payload.salutation).toEqual({ civilite: "madame", nomFamille: "Martin" });
  });

  it("🔴 envoi automatique UNIQUE : un dossier qui a déjà un suivi ne repart pas", async () => {
    db.dossierFinancement.findUnique.mockResolvedValue(
      dossier({
        suiviEntreprise: {
          id: "s1",
          envoyeLe: NOW,
          envoiAutomatique: true,
          zipKey: "k",
          zipNom: "z",
          relancesArreteesLe: null,
          refusDeclareLe: null,
          accordFichierKey: null,
          messages: [],
        },
      }),
    );
    const r = await envoyerDossierEntreprise({ dossierId: "d1", mode: "auto", now: NOW });
    expect(r).toMatchObject({ ok: false, motif: "deja_envoye" });
    expect(m.kit).not.toHaveBeenCalled();
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("🔴 course entre deux passages : la clé unique du suivi l'emporte, rien ne part deux fois", async () => {
    db.opcoSuiviEntreprise.create.mockRejectedValue(
      Object.assign(new Error("dup"), { code: "P2002" }),
    );
    const r = await envoyerDossierEntreprise({ dossierId: "d1", mode: "auto", now: NOW });
    expect(r).toMatchObject({ ok: false, motif: "deja_envoye" });
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("🔴 interrupteur coupé → rien ne part, rien ne s'écrit", async () => {
    vi.stubEnv("OPCO_SUIVI_ENTREPRISE_ENABLED", "false");
    const r = await envoyerDossierEntreprise({ dossierId: "d1", mode: "manuel", now: NOW });
    expect(r).toMatchObject({ ok: false, motif: "drapeau" });
    expect(db.dossierFinancement.findUnique).not.toHaveBeenCalled();
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("convention non signée → rien ne part", async () => {
    m.pret.mockResolvedValue(pret(false));
    const r = await envoyerDossierEntreprise({ dossierId: "d1", mode: "auto", now: NOW });
    expect(r).toMatchObject({ ok: false, motif: "convention" });
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("file indisponible → message et suivi retirés, le passage suivant réessaiera", async () => {
    m.enqueue.mockResolvedValue({ enqueued: false });
    const r = await envoyerDossierEntreprise({ dossierId: "d1", mode: "auto", now: NOW });
    expect(r).toMatchObject({ ok: false, motif: "file" });
    expect(db.opcoSuiviMessage.delete).toHaveBeenCalledWith({ where: { id: "m1" } });
    expect(db.opcoSuiviEntreprise.delete).toHaveBeenCalledWith({ where: { id: "s1" } });
  });

  it("e-mail garé en validation : compté comme parti (il attend la relecture)", async () => {
    m.enqueue.mockResolvedValue({ enqueued: false, garePourValidation: true, outboxId: "o1" });
    const r = await envoyerDossierEntreprise({ dossierId: "d1", mode: "manuel", now: NOW });
    expect(r).toEqual({ ok: true, messageId: "m1", garePourValidation: true });
    expect(db.opcoSuiviMessage.delete).not.toHaveBeenCalled();
  });
});

describe("refus du kit OPCO", () => {
  const REFUS = {
    ok: false,
    motif: "Indiquez l'entreprise de : Alex Petit.",
    motifJournal: "1 inscription(s) sans entreprise",
  };

  it("🔴 depuis la console : le motif arrive jusqu'au message affiché", async () => {
    m.kit.mockResolvedValue(REFUS);
    const r = await envoyerDossierEntreprise({ dossierId: "d1", mode: "manuel", now: NOW });
    expect(r).toMatchObject({ ok: false, motif: "kit" });
    expect(!r.ok && r.message).toContain("Indiquez l'entreprise de : Alex Petit.");
    expect(m.upload).not.toHaveBeenCalled();
  });

  it("🔴 passage automatique : le journal et le résultat ne nomment personne", async () => {
    const journal = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    m.kit.mockResolvedValue(REFUS);
    const r = await envoyerDossierEntreprise({ dossierId: "d1", mode: "auto", now: NOW });
    const ecrit = JSON.stringify([journal.mock.calls, r, db.activityLog.create.mock.calls]);
    journal.mockRestore();
    expect(ecrit).toContain("1 inscription(s) sans entreprise");
    expect(ecrit).not.toContain("Petit");
  });
});

describe("ancien kit d'une session inter-entreprises", () => {
  const inter = (interEntreprises: boolean, over: Record<string, unknown> = {}) => {
    const d = dossier(over);
    return { ...d, trainingSession: { ...d.trainingSession, interEntreprises } };
  };
  const envoyer = () => envoyerDossierEntreprise({ dossierId: "d1", mode: "manuel", now: NOW });

  const piece = (numero: string, inscriptions: string[] | null, type = "kit_opco") => ({
    type,
    numero,
    createdAt: NOW,
    clientId: type === "kit_opco" ? null : "c1",
    metadata: inscriptions && { perimetreEntreprise: { clientId: "c1", inscriptions } },
  });

  beforeEach(() => {
    m.verrou.mockResolvedValue({ ok: false, error: "Dossier clos" });
    // e1 est salarié de l'entreprise, e2 d'une autre.
    db.enrollment.findMany.mockResolvedValue([
      { id: "e1", clientId: "c1" },
      { id: "e2", clientId: "c2" },
    ]);
    db.documentGenere.findMany.mockResolvedValue([piece("KIT-1", ["e1"])]);
  });

  it("🔴 dossier clos, kit sans marque → refusé avec quoi faire, rien ne part", async () => {
    db.dossierFinancement.findUnique.mockResolvedValue(inter(true));
    db.documentGenere.findFirst.mockResolvedValue(piece("K-0", null));
    const r = await envoyer();
    expect(!r.ok && r.message).toContain("Le kit OPCO K-0 ne peut pas être remis");
    expect(m.upload).not.toHaveBeenCalled();
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it.each([
    ["inter, kit des seuls salariés du client", true, ["e1"]],
    ["intra, kit sans périmètre", false, null],
  ])("%s → envoyé", async (_nom, interEntreprises, inscriptions) => {
    db.dossierFinancement.findUnique.mockResolvedValue(inter(interEntreprises));
    db.documentGenere.findFirst.mockResolvedValue(piece("K-1", inscriptions));
    expect((await envoyer()).ok).toBe(true);
  });

  it("🔴 kit qui nomme le salarié d'une autre entreprise → refusé", async () => {
    db.dossierFinancement.findUnique.mockResolvedValue(inter(true));
    db.documentGenere.findFirst.mockResolvedValue(piece("K-2", ["e1", "e2"]));
    expect(await envoyer()).toMatchObject({ ok: false, motif: "kit" });
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("🔴 une pièce jointe hors périmètre : ni dépôt au stockage, ni e-mail", async () => {
    db.dossierFinancement.findUnique.mockResolvedValue(inter(true));
    db.documentGenere.findFirst.mockResolvedValue(piece("KIT-1", ["e1"]));
    m.zip.mockResolvedValue({
      base64: "UEsDBA==",
      filename: "dossier.zip",
      joints: ["KIT-1", "CONV-B"],
      manquantes: [],
    });
    db.documentGenere.findMany.mockResolvedValue([
      piece("KIT-1", ["e1"]),
      piece("CONV-B", ["e2"], "convention"),
    ]);
    expect(await envoyer()).toMatchObject({ ok: false, motif: "perimetre" });
    expect(m.upload).not.toHaveBeenCalled();
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("le fichier déposé porte les numéros de ses pièces, relus au téléchargement", async () => {
    db.dossierFinancement.findUnique.mockResolvedValue(inter(true));
    db.documentGenere.findFirst.mockResolvedValue(piece("KIT-1", ["e1"]));
    expect((await envoyer()).ok).toBe(true);
    expect(numerosDuZip(m.upload.mock.calls[0]![0] as string)).toEqual(["KIT-1"]);
  });

  it("🔴 dossier et session à deux entreprises différentes → rien ne part", async () => {
    db.dossierFinancement.findUnique.mockResolvedValue(
      dossier({ client: { ...CLIENT, id: "c9" } }),
    );
    expect(await envoyer()).toMatchObject({ ok: false, motif: "perimetre" });
    expect(m.kit).not.toHaveBeenCalled();
  });

  it("🔴 convention écartée : l'équipe lit pourquoi le dossier est incomplet", async () => {
    db.dossierFinancement.findUnique.mockResolvedValue(inter(true));
    const p = pret(false);
    Object.assign(p.pieces[0]!, { raisonEquipe: "CONV-B non jointe : raison" });
    m.pret.mockResolvedValue(p);
    const r = await envoyer();
    expect(!r.ok && r.message).toBe("Dossier incomplet. CONV-B non jointe : raison.");
  });

  it("dépôt déjà fait → l'équipe peut renvoyer, jamais l'automate", async () => {
    db.dossierFinancement.findUnique.mockResolvedValue(dossier({ depotFaitLe: NOW }));
    db.documentGenere.findFirst.mockResolvedValue(piece("KIT-1", null));
    expect(
      await envoyerDossierEntreprise({ dossierId: "d1", mode: "auto", now: NOW }),
    ).toMatchObject({ ok: false, motif: "depot_fait" });
    expect(m.enqueue).not.toHaveBeenCalled();
    expect(await envoyer()).toMatchObject({ ok: true });
    expect(m.enqueue).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["🔴 inter, ancien ZIP → sans lien", true, "opco-suivi/d1/1.zip", false],
    [
      "🔴 inter, ZIP sans la liste de ses pièces → sans lien",
      true,
      "opco-suivi/d1/1-salaries-du-client.zip",
      false,
    ],
    [
      "inter, ZIP propre à l'entreprise → avec lien",
      true,
      "opco-suivi/d1/1--KIT-1--perimetre-entreprise.zip",
      true,
    ],
    ["intra, ancien ZIP → avec lien", false, "opco-suivi/d1/1.zip", true],
  ])("relance de dépôt, %s", async (_nom, interEntreprises, zipKey, lien) => {
    const journal = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const c = contexteSuivi(
      inter(interEntreprises, {
        suiviEntreprise: {
          id: "s1",
          envoyeLe: NOW,
          zipKey,
          relancesArreteesLe: null,
          refusDeclareLe: null,
          messages: [],
        },
      }) as unknown as Parameters<typeof contexteSuivi>[0],
    )!;
    const r = await envoyerRelance(
      c,
      { etape: "relance_depot", rang: 1 } as Parameters<typeof envoyerRelance>[1],
      NOW,
    );
    journal.mockRestore();
    expect(r).toBe("envoyee");
    expect(m.enqueue.mock.calls[0]![3].lienDossier !== null).toBe(lien);
  });
});
