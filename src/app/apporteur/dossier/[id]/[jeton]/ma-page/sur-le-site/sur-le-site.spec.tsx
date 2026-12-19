/**
 * @vitest-environment node
 *
 * Accord « page sur le site » depuis l'espace : autorisation serveur limitée au dossier du lien, interrupteur,
 * case jamais pré-cochée, preuve via `enregistrerAccordProvisoire`, puis `creerPageProvisoire` si
 * `equipe.page_provisoire`. Textes identiques à la signature.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const AUTRE = "11111111-2222-4333-8444-555555555555";
const BASE = `/apporteur/dossier/${ID}/jeton/ma-page/sur-le-site`;
const m = vi.hoisted(() => ({
  redirect: vi.fn((u: string) => {
    throw Object.assign(new Error(`REDIRECT:${u}`), { digest: "NEXT_REDIRECT" });
  }),
  dossier: vi.fn(),
  interrupteur: vi.fn(),
  emprunt: vi.fn(),
  rate: vi.fn(),
  proposable: vi.fn(),
  lieu: vi.fn(),
  enregistrer: vi.fn(),
  creer: vi.fn(),
  sentry: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@sentry/nextjs", () => ({ captureException: m.sentry }));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "",
  getClientUserAgent: async () => "navigateur",
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash-ip" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.rate }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("@/features/apporteurs-reseau/emprunt/garde-acte", () => ({
  refusActeEnEmprunt: m.emprunt,
}));
vi.mock("@/features/apporteurs-reseau/page-provisoire", () => ({ creerPageProvisoire: m.creer }));
vi.mock("@/features/apporteurs-reseau/page-provisoire-accord", () => ({
  validerLieuProvisoire: m.lieu,
  enregistrerAccordProvisoire: m.enregistrer,
}));
vi.mock("@/features/apporteurs-reseau/page-provisoire-espace", () => ({
  surLeSiteProposable: m.proposable,
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    accordProvisoireSignature: "equipe.accord_provisoire_signature",
    pageProvisoire: "equipe.page_provisoire",
  },
  interrupteurEquipeActif: m.interrupteur,
}));

import { accorderSurLeSiteAction } from "./actions";

const corps = (o: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    id: ID,
    jeton: "jeton",
    pageProvisoire: "1",
    provisoireDepartement: "38",
    ...o,
  }))
    f.set(k, v);
  return f;
};
const aller = (f: FormData) =>
  accorderSurLeSiteAction(f).then(
    () => "",
    (e: Error) => e.message,
  );

const LIEU = { ok: true, departementCode: "38", communeInsee: null, afficherVille: false };

beforeEach(() => {
  vi.clearAllMocks();
  m.dossier.mockResolvedValue({ id: ID, statut: "signe" });
  m.interrupteur.mockResolvedValue(true);
  m.emprunt.mockResolvedValue(null);
  m.rate.mockResolvedValue({ allowed: true });
  m.proposable.mockResolvedValue(true);
  m.lieu.mockResolvedValue(LIEU);
  m.creer.mockResolvedValue({ cree: true, slug: "camille", memberId: "x" });
});

describe("accorderSurLeSiteAction", () => {
  it("accord complet : preuve écrite pour le dossier du lien, puis page créée", async () => {
    expect(await aller(corps())).toBe(`REDIRECT:${BASE}?ok=1`);
    expect(m.lieu).toHaveBeenCalledWith({
      accepte: true,
      departementCode: "38",
      commune: "",
      afficherVille: false,
    });
    expect(m.enregistrer).toHaveBeenCalledWith({
      apporteurId: ID,
      lieu: LIEU,
      ipHash: "hash-ip",
      userAgent: "navigateur",
    });
    expect(m.creer).toHaveBeenCalledWith(ID);
  });

  it("l'identifiant écrit est celui du dossier du lien, jamais une valeur de plus du formulaire", async () => {
    const f = corps();
    f.set("apporteurId", AUTRE);
    f.set("apporteur", AUTRE);
    await aller(f);
    expect(m.dossier).toHaveBeenCalledWith(ID, "jeton");
    expect(m.enregistrer.mock.calls[0]?.[0].apporteurId).toBe(ID);
    expect(m.creer).toHaveBeenCalledWith(ID);
  });

  it("lien faux, dossier non signé ou mode restreint : rien n'est écrit", async () => {
    for (const d of [
      null,
      { id: ID, statut: "a_verifier" },
      { id: ID, statut: "signe", restreint: true },
    ]) {
      m.dossier.mockResolvedValue(d);
      expect(await aller(corps())).toBe(
        `REDIRECT:/apporteur/dossier/${ID}/jeton/ma-page/sur-le-site?e=indisponible`,
      );
    }
    expect(m.enregistrer).not.toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("interrupteur equipe.accord_provisoire_signature éteint : aucun effet", async () => {
    m.interrupteur.mockImplementation(
      async (c: string) => c !== "equipe.accord_provisoire_signature",
    );
    expect(await aller(corps())).toBe(`REDIRECT:${BASE}?e=indisponible`);
    expect(m.enregistrer).not.toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("case non cochée (jamais pré-cochée) : rien n'est enregistré", async () => {
    const f = corps();
    f.delete("pageProvisoire");
    expect(await aller(f)).toBe(`REDIRECT:${BASE}?e=case`);
    f.set("pageProvisoire", "0");
    expect(await aller(f)).toBe(`REDIRECT:${BASE}?e=case`);
    expect(m.enregistrer).not.toHaveBeenCalled();
  });

  it("lieu refusé (département ou commune) : rien n'est enregistré", async () => {
    m.lieu.mockResolvedValue({ ok: false, message: "non" });
    expect(await aller(corps())).toBe(`REDIRECT:${BASE}?e=lieu`);
    expect(m.enregistrer).not.toHaveBeenCalled();
  });

  it("accord déjà donné ou fiche déjà liée : rien de plus", async () => {
    m.proposable.mockResolvedValue(false);
    expect(await aller(corps())).toBe(`REDIRECT:${BASE}?e=deja`);
    expect(m.enregistrer).not.toHaveBeenCalled();
  });

  it("« Agir comme lui » sur un dossier réel : refus, rien n'est écrit", async () => {
    m.emprunt.mockResolvedValue("message");
    expect(await aller(corps())).toBe(`REDIRECT:${BASE}?e=emprunt`);
    expect(m.emprunt).toHaveBeenCalledWith(ID, "jeton", "consentement_publication");
    expect(m.enregistrer).not.toHaveBeenCalled();
  });

  it("equipe.page_provisoire éteint : l'accord est écrit, la page n'est pas créée", async () => {
    m.interrupteur.mockImplementation(
      async (c: string) => c === "equipe.accord_provisoire_signature",
    );
    expect(await aller(corps())).toBe(`REDIRECT:${BASE}?ok=2`);
    expect(m.enregistrer).toHaveBeenCalledTimes(1);
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("création refusée par la règle : l'accord reste acquis (message sans page)", async () => {
    m.creer.mockResolvedValue({ cree: false, motif: "prenom_refuse" });
    expect(await aller(corps())).toBe(`REDIRECT:${BASE}?ok=2`);
    expect(m.enregistrer).toHaveBeenCalledTimes(1);
  });

  it("panne d'écriture : message d'erreur, erreur signalée sans donnée personnelle", async () => {
    m.enregistrer.mockRejectedValue(new Error("camille@exemple.test"));
    expect(await aller(corps())).toBe(`REDIRECT:${BASE}?e=erreur`);
    const signalee = m.sentry.mock.calls[0]?.[0] as Error;
    expect(signalee.message).not.toContain("camille");
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("trop de demandes : refus avant toute écriture", async () => {
    m.rate.mockResolvedValue({ allowed: false });
    expect(await aller(corps())).toBe(`REDIRECT:${BASE}?e=erreur`);
    expect(m.enregistrer).not.toHaveBeenCalled();
  });
});
