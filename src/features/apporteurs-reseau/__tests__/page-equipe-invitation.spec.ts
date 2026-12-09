/**
 * @vitest-environment node
 *
 * [B3a2] Invitation à créer sa page depuis la console : éligibilité, clé d'idempotence du jour, envoi par la file.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  apporteur: vi.fn(),
  membre: vi.fn(),
  membreExemple: vi.fn(),
  brouillon: vi.fn(),
  reglage: vi.fn(),
  retrait: vi.fn(),
  preavis: vi.fn(),
  refus: vi.fn(),
  enqueue: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: m.apporteur },
    teamMember: { findUnique: m.membre, findFirst: m.membreExemple },
    teamPageBrouillon: { findUnique: m.brouillon },
    siteSetting: { findUnique: m.reglage },
    apporteurReseauRetrait: {
      findUnique: async () => ((await m.retrait()) ? { remisLe: null } : null),
    },
    apporteurResiliation: {
      findUnique: async () => ((await m.preavis()) ? { executeeAt: null } : null),
    },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (typeof v === "string" ? v.replace(/^enc:/, "") : v),
  isDecryptedEmailUsable: (v: string | null | undefined) => Boolean(v && v.includes("@")),
}));
vi.mock("../retrait", () => ({
  GABARITS_ARGENT: new Set<string>(),
  argentEnJeu: vi.fn(),
  retraitDe: m.retrait,
}));
vi.mock("../resiliation", () => ({ lireResiliationEnCours: m.preavis }));
vi.mock("../page-equipe-refus", () => ({ refusActif: m.refus }));
vi.mock("../modeles-emails", () => ({
  appliquerModele: async (e: { payload: unknown }) => e.payload,
}));
vi.mock("../jeton", () => ({ urlDossier: () => "https://exemple.invalid/lien" }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueue }));
vi.mock("@/server/email/envoi-monde", async (orig) => ({
  ...(await orig<typeof import("@/server/email/envoi-monde")>()),
  retirerEnvoiEchoue: vi.fn(),
}));

import { CONSENTEMENT_PAGE_EQUIPE_V2 } from "../page-equipe-regles";
import {
  eligibiliteAccordV2,
  eligibiliteInvitationPage,
  envoyerInvitationPage,
} from "../page-equipe-invitation";

const ID = "11111111-1111-4111-8111-111111111111";
// 7 décembre 2026, 10 h à Paris
const MAINTENANT = new Date("2026-12-07T09:00:00Z");

const apporteurSigne = (over: Record<string, unknown> = {}) => ({
  statut: "signe",
  resilieAt: null,
  effaceLe: null,
  email: "enc:claire@exemple.invalid",
  prenom: "enc:Claire",
  versionLien: 1,
  refuseAt: null,
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.apporteur.mockResolvedValue(apporteurSigne());
  m.membre.mockResolvedValue(null);
  m.membreExemple.mockResolvedValue(null);
  m.brouillon.mockResolvedValue(null);
  m.reglage.mockResolvedValue(null);
  m.retrait.mockResolvedValue(null);
  m.preavis.mockResolvedValue(null);
  m.refus.mockResolvedValue(null);
  m.enqueue.mockResolvedValue({ enqueued: true });
});

describe("eligibiliteInvitationPage : un cas par motif, rien n'est enfilé", () => {
  it("cas valide", async () => {
    expect(await eligibiliteInvitationPage(ID)).toEqual({ ok: true });
  });
  it.each([
    ["non signé", { statut: "dossier_en_cours" }, "non_signe"],
    ["résilié", { resilieAt: new Date() }, "non_signe"],
  ])("%s", async (_n, over, motif) => {
    m.apporteur.mockResolvedValue(apporteurSigne(over));
    expect(await eligibiliteInvitationPage(ID)).toEqual({ ok: false, motif });
    const r = await envoyerInvitationPage({
      apporteurId: ID,
      variante: "invitation",
      rappel: 0,
      maintenant: MAINTENANT,
    });
    expect(r).toBe(motif);
    expect(m.enqueue).not.toHaveBeenCalled();
  });
  it("retiré du réseau", async () => {
    m.retrait.mockResolvedValue(new Date());
    expect(await eligibiliteInvitationPage(ID)).toEqual({ ok: false, motif: "retire" });
  });
  it("préavis de résiliation (lecture directe, comme lireResiliationEnCours)", async () => {
    m.preavis.mockResolvedValue({ notifieeLe: "x", effetLe: "y", dernierJourLe: "z" });
    expect(await eligibiliteInvitationPage(ID)).toEqual({ ok: false, motif: "preavis" });
  });
  it("refus actif", async () => {
    m.refus.mockResolvedValue({ depuis: new Date() });
    expect(await eligibiliteInvitationPage(ID)).toEqual({ ok: false, motif: "refus" });
  });
  it("page déjà demandée (fiche liée non retirée)", async () => {
    m.membre.mockResolvedValue({ status: "a_valider", publicationConsentVersion: null });
    expect(await eligibiliteInvitationPage(ID)).toEqual({ ok: false, motif: "page_demandee" });
  });
  it("une fiche retirée ne compte pas comme page demandée", async () => {
    m.membre.mockResolvedValue({ status: "retire", publicationConsentVersion: null });
    expect(await eligibiliteInvitationPage(ID)).toEqual({ ok: true });
  });
  it("brouillon commencé", async () => {
    m.brouillon.mockResolvedValue({ id: "b" });
    expect(await eligibiliteInvitationPage(ID)).toEqual({ ok: false, motif: "brouillon" });
  });
  it("sans adresse utilisable", async () => {
    m.apporteur.mockResolvedValue(apporteurSigne({ email: null }));
    const r = await envoyerInvitationPage({
      apporteurId: ID,
      variante: "invitation",
      rappel: 0,
      maintenant: MAINTENANT,
    });
    expect(r).toBe("sans_adresse");
    expect(m.enqueue).not.toHaveBeenCalled();
  });
});

describe("eligibiliteAccordV2", () => {
  it("fiche non publiée avec l'accord v1 : éligible", async () => {
    m.membre.mockResolvedValue({ status: "a_valider", publicationConsentVersion: "v1" });
    expect(await eligibiliteAccordV2(ID)).toEqual({ ok: true });
  });
  it("accord déjà v2 : refusé", async () => {
    m.membre.mockResolvedValue({
      status: "a_valider",
      publicationConsentVersion: CONSENTEMENT_PAGE_EQUIPE_V2.version,
    });
    const r = await eligibiliteAccordV2(ID);
    expect(r.ok).toBe(false);
    const e = await envoyerInvitationPage({
      apporteurId: ID,
      variante: "accord_v2",
      rappel: 0,
      maintenant: MAINTENANT,
    });
    expect(e).not.toHaveProperty("jobId");
    expect(m.enqueue).not.toHaveBeenCalled();
  });
  it("page publiée ou sans fiche : refusé", async () => {
    m.membre.mockResolvedValue({ status: "publie", publicationConsentVersion: "v1" });
    expect((await eligibiliteAccordV2(ID)).ok).toBe(false);
    m.membre.mockResolvedValue(null);
    expect((await eligibiliteAccordV2(ID)).ok).toBe(false);
  });
  it.each(["retire", "preavis", "refus"] as const)("exclusion %s", async (motif) => {
    m.membre.mockResolvedValue({ status: "a_valider", publicationConsentVersion: "v1" });
    if (motif === "retire") m.retrait.mockResolvedValue(new Date());
    if (motif === "preavis") m.preavis.mockResolvedValue({ notifieeLe: "x" });
    if (motif === "refus") m.refus.mockResolvedValue({ depuis: new Date() });
    expect(await eligibiliteAccordV2(ID)).toEqual({ ok: false, motif });
  });
});

describe("envoyerInvitationPage : envoi par la file", () => {
  it("cas valide : enqueueEmail avec le jobId du rang 0 (sans date)", async () => {
    const r = await envoyerInvitationPage({
      apporteurId: ID,
      variante: "invitation",
      rappel: 0,
      maintenant: MAINTENANT,
      automatique: true,
    });
    expect(r).toEqual({
      resultat: "envoye",
      jobId: `apporteur-page-invitation-${ID}-r0-contresignature`,
    });
    const [gabarit, dest, , payload, opts] = m.enqueue.mock.calls[0]!;
    expect(gabarit).toBe("apporteur-page-invitation");
    expect(dest).toBe("claire@exemple.invalid");
    expect(payload).toMatchObject({ prenom: "Claire", variante: "invitation", rappel: 0 });
    expect(payload.lienExemple).toMatch(/\/fr\/equipe\/williams$/);
    expect(opts).toMatchObject({
      entityType: "ApporteurReseau",
      entityId: ID,
      jobId: `apporteur-page-invitation-${ID}-r0-contresignature`,
    });
  });
  it("rang 0 : même jobId, quel que soit le jour (une seule invitation par personne)", async () => {
    const a = await envoyerInvitationPage({
      apporteurId: ID,
      variante: "invitation",
      rappel: 0,
      maintenant: MAINTENANT,
      automatique: true,
    });
    const b = await envoyerInvitationPage({
      apporteurId: ID,
      variante: "invitation",
      rappel: 0,
      maintenant: new Date("2026-12-07T18:00:00Z"),
      automatique: true,
    });
    const c = await envoyerInvitationPage({
      apporteurId: ID,
      variante: "invitation",
      rappel: 0,
      maintenant: new Date("2026-12-08T09:00:00Z"),
      automatique: true,
    });
    expect((a as { jobId: string }).jobId).toBe((b as { jobId: string }).jobId);
    expect((c as { jobId: string }).jobId).toBe((a as { jobId: string }).jobId);
  });
    it("🔴 console et groupe (sans `automatique`) : clé DATÉE, un renvoi le lendemain n'est pas ignoré", async () => {
    const a = await envoyerInvitationPage({
      apporteurId: ID,
      variante: "invitation",
      rappel: 0,
      maintenant: MAINTENANT,
    });
    const b = await envoyerInvitationPage({
      apporteurId: ID,
      variante: "invitation",
      rappel: 0,
      maintenant: new Date("2026-12-08T09:00:00Z"),
    });
    const ja = (a as { jobId: string }).jobId;
    const jb = (b as { jobId: string }).jobId;
    expect(ja).not.toContain("r0-contresignature");
    expect(ja).toMatch(/-r0-\d{8}$/);
    expect(jb).not.toBe(ja);
  });
  it("rappel 1 : minuit passé à Paris, la date de la clé est celle de Paris, pas celle d'UTC", async () => {
    const r = await envoyerInvitationPage({
      apporteurId: ID,
      variante: "invitation",
      rappel: 1,
      maintenant: new Date("2026-12-07T23:30:00Z"),
    });
    expect((r as { jobId: string }).jobId).toMatch(/-r1-20261208$/);
  });
  it("rappel 2 : r2 dans la clé, lienExemple présent", async () => {
    const r = await envoyerInvitationPage({
      apporteurId: ID,
      variante: "invitation",
      rappel: 2,
      maintenant: MAINTENANT,
    });
    expect((r as { jobId: string }).jobId).toBe(`apporteur-page-invitation-${ID}-r2-20261207`);
    expect(m.enqueue.mock.calls[0]![3]).toHaveProperty("lienExemple");
  });
  it("accord_v2 : clé « accord », jamais de lienExemple", async () => {
    m.membre.mockResolvedValue({ status: "a_valider", publicationConsentVersion: "v1" });
    const r = await envoyerInvitationPage({
      apporteurId: ID,
      variante: "accord_v2",
      rappel: 0,
      maintenant: MAINTENANT,
    });
    expect((r as { jobId: string }).jobId).toBe(`apporteur-page-invitation-${ID}-accord-20261207`);
    expect(m.enqueue.mock.calls[0]![3]).not.toHaveProperty("lienExemple");
    expect(m.enqueue.mock.calls[0]![3]).toMatchObject({ variante: "accord_v2" });
  });
  it("e-mail garé en validation : « en-validation » ; opposition : « retenu »", async () => {
    m.enqueue.mockResolvedValueOnce({ enqueued: false, retenu: true });
    const r = await envoyerInvitationPage({
      apporteurId: ID,
      variante: "invitation",
      rappel: 0,
      maintenant: MAINTENANT,
    });
    expect(["retenu", "en-validation"]).toContain((r as { resultat: string }).resultat);
  });
});
