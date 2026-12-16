/**
 * @vitest-environment node
 *
 * B1a — l'accord de publication v2, autonome : texte, preuve versionnée, drapeau, et `demanderMaPage`
 * avec `versionAccord: "v2"` (la v1 reste le défaut, inchangée).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  tm: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  inv: { updateMany: vi.fn(), create: vi.fn() },
  sub: { create: vi.fn() },
  ev: { create: vi.fn() },
  ce: { createMany: vi.fn(), create: vi.fn() },
  city: { findMany: vi.fn() },
  geo: { findMany: vi.fn().mockResolvedValue([]) },
  ap: { findUnique: vi.fn() },
  app: { findUnique: vi.fn() },
  avenant: { findFirst: vi.fn() },
  rate: vi.fn(),
  dossier: vi.fn(),
  retrait: vi.fn(),
  depot: vi.fn(),
  traiter: vi.fn(),
  telegram: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamMember: m.tm,
    teamQuestionnaireInvite: m.inv,
    teamQuestionnaireSubmission: m.sub,
    teamMemberEvent: m.ev,
    consentEvent: m.ce,
    city: m.city,
    communeGeo: m.geo,
    // resoudreLieu : requête SQL brute (cities / communes_geo) ; ici rendue par les mêmes maquettes de liste.
    $queryRaw: async (sql: TemplateStringsArray) =>
      sql.join("?").includes("FROM cities") ? m.city.findMany() : m.geo.findMany(),
    authorProfile: m.ap,
    apporteurReseau: m.app,
    apporteurAvenant: m.avenant,
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.rate }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (x: string) => `enc(${x})`,
  decryptPii: (x: string) => x,
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (x: string) => `h(${x})` }));
vi.mock("@/lib/security/ip-hash", () => ({
  hashIp: (x: string | null) => (x ? `ip(${x.length})` : null),
  hashUserAgent: (x: string | null) => (x ? "ua" : null),
}));
vi.mock("@/server/equipe/photo-collaborateur", () => ({
  deposerPhotoCollaborateur: m.depot,
  retirerPhotoCollaborateur: vi.fn(),
  traiterPhoto: m.traiter,
}));
vi.mock("../donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("../retrait", () => ({ retraitDe: m.retrait }));
vi.mock("../alerte-telegram", () => ({ alerterPageEquipeAttendRelecture: m.telegram }));

import {
  TEAM_CONSENT_VERSIONS,
  texteConsentementParVersion,
} from "@/lib/equipe/donnees/consentements";
import { demanderMaPage } from "../page-equipe";
import {
  ACCORD_PAGE_V2,
  CLAUSE_PAGE_EQUIPE,
  CONSENTEMENT_PAGE_EQUIPE_V2,
  aAccordPageV2,
} from "../page-equipe-regles";
import { formulesInterdites } from "../challenge-textes-interdits";

const ID = "11111111-1111-4111-8111-111111111111";
const V2 = "team-publication-apporteur-v2";
const longue = "a".repeat(320);
const demande = (over: Record<string, unknown> = {}) => ({
  apporteurId: ID,
  jeton: "jeton-secret-de-l-espace",
  reponse: {
    commun: {
      prenom: "Julie",
      lieu: "Annecy",
      intitule: "Je présente Axion IA aux dirigeants",
      presentation: longue,
      apport: "Je mets en relation les dirigeants.",
      langues: ["français"],
    },
    categorie: {
      metier_precedent: "Comptable pendant dix ans",
      entreprises_connues: "PME du bâtiment",
      pourquoi_axion: "Parce que c'est utile",
      premier_echange: "Un café, puis un appel",
      promesse: "Une mise en relation",
    },
  },
  accord: true,
  photo: Buffer.from("octets"),
  ip: "203.0.113.9",
  userAgent: "Mozilla/5.0",
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.dossier.mockResolvedValue({
    id: ID,
    statut: "signe",
    prenom: "Julie",
    nom: "Martin",
    email: "julie@example.fr",
  });
  m.retrait.mockResolvedValue(null);
  m.app.findUnique.mockResolvedValue({ signatureApporteur: { version: "2.8" } });
  m.avenant.findFirst.mockResolvedValue(null);
  m.rate.mockResolvedValue({ allowed: true });
  m.tm.findUnique.mockResolvedValue(null);
  m.tm.findFirst.mockResolvedValue(null);
  m.tm.create.mockResolvedValue({ id: "fiche-1" });
  m.ce.create.mockResolvedValue({});
  m.ev.create.mockResolvedValue({});
  m.tm.updateMany.mockResolvedValue({ count: 1 });
  m.inv.create.mockResolvedValue({ id: "trace-1" });
  m.inv.updateMany.mockResolvedValue({ count: 0 });
  m.city.findMany.mockResolvedValue([]);
  m.geo.findMany.mockResolvedValue([]);
  m.ap.findUnique.mockResolvedValue(null);
  m.traiter.mockResolvedValue({ ok: true });
  m.depot.mockResolvedValue({ ok: true, slug: "julie" });
  m.telegram.mockResolvedValue("envoye");
});

const texte = TEAM_CONSENT_VERSIONS.publication.apporteurV2.texte;

describe("(a) le texte de l'accord v2", () => {
  it.each([
    "rubrique « Collaborateurs »",
    "réseaux sociaux",
    "logo",
    "sans en changer le sens",
    "à tout moment",
    "Demandes reçues par votre page",
    "sauf ce que prévoit",
  ])("contient « %s »", (morceau) => {
    expect(texte).toContain(morceau);
  });
  it("a huit paragraphes, un titre de page et une case", () => {
    expect(ACCORD_PAGE_V2.paragraphes).toHaveLength(8);
    expect(ACCORD_PAGE_V2.version).toBe("clause-page-equipe-v2");
    expect(ACCORD_PAGE_V2.titre).toBe("Ma page sur le site d'Axion-IA.com : accord de publication");
    expect(ACCORD_PAGE_V2.caseLibelle).toBe("J'ai lu cet accord et je l'accepte.");
    expect(texte.split("\n\n")).toHaveLength(8);
  });
});

describe("(b) formules interdites", () => {
  it("aucune formule interdite, aucune mention de la v1", () => {
    expect(formulesInterdites(texte)).toEqual([]);
    expect(texte).not.toContain("Apporteurs d'affaires");
    expect(texte).not.toContain("confirme la clause");
    expect(texte).not.toContain("obligatoire");
    expect(texte).not.toContain("vous devez");
  });
});

describe("(c) preuve versionnée", () => {
  it("la version v2 rend son texte ; la v1 reste inchangée", () => {
    expect(texteConsentementParVersion("publication", V2)).toBe(texte);
    expect(texteConsentementParVersion("publication", "team-publication-apporteur-v1")).toContain(
      "Je confirme la clause « Ma page dans l'équipe »",
    );
    expect(CONSENTEMENT_PAGE_EQUIPE_V2.formRef).toBe(
      TEAM_CONSENT_VERSIONS.publication.apporteurV1.formRef,
    );
    expect(CONSENTEMENT_PAGE_EQUIPE_V2.version).toBe(V2);
  });
});

describe("(d) aAccordPageV2", () => {
  it("v1 faux, v2 vrai, null faux", () => {
    expect(aAccordPageV2({ publicationConsentVersion: "team-publication-apporteur-v1" })).toBe(
      false,
    );
    expect(aAccordPageV2({ publicationConsentVersion: V2 })).toBe(true);
    expect(aAccordPageV2({ publicationConsentVersion: null })).toBe(false);
    expect(aAccordPageV2({ publicationConsentVersion: undefined })).toBe(false);
  });
});

describe("(e) demanderMaPage en v2", () => {
  it("écrit la version v2 dans la fiche, la preuve et le journal", async () => {
    const r = await demanderMaPage(demande({ versionAccord: "v2" }) as never);
    expect(r.ok).toBe(true);
    const data = m.tm.create.mock.calls[0]![0].data;
    expect(data.publicationConsentVersion).toBe(V2);
    expect(data.pageClauseAccordVersion).toBe("clause-page-equipe-v2");
    const preuves = m.ce.createMany.mock.calls[0]![0].data as Array<Record<string, unknown>>;
    expect(preuves[0]).toMatchObject({
      consentVersion: V2,
      formRef: "team-profile-publication-apporteur",
    });
    expect(m.sub.create.mock.calls[0]![0].data.answers.clause.version).toBe(
      "clause-page-equipe-v2",
    );
    expect(m.ev.create.mock.calls[0]![0].data.details).toMatchObject({
      accord: V2,
      clause: "clause-page-equipe-v2",
    });
  });
  it("sans la case : message de refus v2, rien d'écrit", async () => {
    const r = await demanderMaPage(demande({ versionAccord: "v2", accord: false }) as never);
    expect(r).toMatchObject({
      ok: false,
      motif: "accord",
      message: "Cochez la case pour donner votre accord de publication.",
    });
    expect(m.tm.create).not.toHaveBeenCalled();
  });
});

describe("(f) sans versionAccord : la v1, inchangée", () => {
  it("écrit la version v1 et garde le message de refus v1", async () => {
    expect((await demanderMaPage(demande() as never)).ok).toBe(true);
    const data = m.tm.create.mock.calls[0]![0].data;
    expect(data.publicationConsentVersion).toBe("team-publication-apporteur-v1");
    expect(data.pageClauseAccordVersion).toBe(CLAUSE_PAGE_EQUIPE.version);
    const r = await demanderMaPage(demande({ accord: false }) as never);
    expect(r).toMatchObject({
      motif: "accord",
      message: "Cochez la case pour confirmer la clause « Ma page dans l'équipe ».",
    });
  });
});
