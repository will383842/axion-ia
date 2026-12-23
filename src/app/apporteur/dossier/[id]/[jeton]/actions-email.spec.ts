/**
 * @vitest-environment node
 *
 * Lot 3 du changement d'e-mail : les actions de « Mon adresse e-mail ». Le cœur (lot 2) est simulé ; la garde
 * d'emprunt, le dossier et la redirection sont ceux de l'espace. L'adresse saisie ne revient JAMAIS dans l'adresse
 * de retour.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";
const ADRESSE = "nouvelle.personne@exemple.invalid";

const h = vi.hoisted(() => ({
  statut: "signe",
  restreint: false,
  dossierNul: false,
  refusEmprunt: null as string | null,
  actes: [] as string[],
  demander: vi.fn(),
  annuler: vi.fn(),
  lire: vi.fn(),
  v10: false,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => "ua",
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => {
    h.lire();
    return h.dossierNul ? null : { id: ID, statut: h.statut, restreint: h.restreint };
  },
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Pour: () => h.v10,
}));
vi.mock("@/features/apporteurs-reseau/emprunt/garde-acte", () => ({
  refusActeEnEmprunt: vi.fn(async (_i: string, _j: string, acte: string) => {
    h.actes.push(acte);
    return h.refusEmprunt;
  }),
}));
vi.mock("@/features/apporteurs-reseau/changement-email", () => ({
  demanderChangementEmail: (...a: unknown[]) => h.demander(...a),
  annulerChangementEmail: (...a: unknown[]) => h.annuler(...a),
}));

import { annulerChangementEmailAction, demanderChangementEmailAction } from "./actions-email";

function fd(extra: Record<string, string> = {}): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries({ id: ID, jeton: JETON, ...extra })) f.set(k, v);
  return f;
}

async function url(f: () => Promise<unknown>): Promise<string> {
  try {
    await f();
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    if (m.startsWith("NEXT_REDIRECT ")) return m.slice(14);
    throw e;
  }
  throw new Error("pas de redirection");
}

beforeEach(() => {
  vi.clearAllMocks();
  h.statut = "signe";
  h.restreint = false;
  h.dossierNul = false;
  h.refusEmprunt = null;
  h.actes = [];
  h.v10 = false;
  process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"] = "true";
  h.demander.mockResolvedValue({ ok: true, message: "x" });
  h.annuler.mockResolvedValue({ ok: true });
});

describe("demanderChangementEmailAction", () => {
  it("succès : retour à l'espace avec le code « envoye », sans l'adresse", async () => {
    const u = await url(() => demanderChangementEmailAction(fd({ email: ADRESSE })));
    expect(u).toBe(`/apporteur/dossier/${ID}/${JETON}?email=envoye#email`);
    expect(u).not.toContain("exemple");
    expect(h.demander).toHaveBeenCalledWith(
      expect.objectContaining({ apporteurId: ID, nouvelleAdresse: ADRESSE, origine: "espace" }),
    );
    expect(h.actes).toEqual(["changement_email"]);
  });

  it.each([
    ["ferme", "ferme"],
    ["invalide", "invalide"],
    ["trop", "trop"],
    ["iban-en-cours", "iban-en-cours"],
    ["deja", "deja"],
    ["impossible", "impossible"],
    ["recent", "recent"],
    ["plafond", "plafond"],
    ["technique", "technique"],
    ["confirmee", "confirmee"],
    [undefined, "impossible"],
    ["code-inconnu", "impossible"],
  ])("refus du cœur %s : code fermé %s", async (codeCoeur, attendu) => {
    h.demander.mockResolvedValue({ ok: false, message: "m", code: codeCoeur });
    const u = await url(() => demanderChangementEmailAction(fd({ email: ADRESSE })));
    expect(u).toBe(`/apporteur/dossier/${ID}/${JETON}?email=${attendu}#email`);
  });

  it("l'adresse saisie n'est jamais dans l'URL de retour, quel que soit le code", async () => {
    h.demander.mockResolvedValue({ ok: false, message: ADRESSE, code: ADRESSE });
    const u = await url(() => demanderChangementEmailAction(fd({ email: ADRESSE })));
    expect(u).toBe(`/apporteur/dossier/${ID}/${JETON}?email=impossible#email`);
    expect(u).not.toContain("exemple");
  });

  it("l'adresse est coupée à 255 caractères avant d'arriver au cœur", async () => {
    await url(() => demanderChangementEmailAction(fd({ email: "a".repeat(500) })));
    const arg = h.demander.mock.calls[0]?.[0] as { nouvelleAdresse: string };
    expect(arg.nouvelleAdresse).toHaveLength(255);
  });

  it("emprunt d'un apporteur réel : code « emprunt », le cœur n'est PAS appelé", async () => {
    h.refusEmprunt = "refus";
    const u = await url(() => demanderChangementEmailAction(fd({ email: ADRESSE })));
    expect(u).toBe(`/apporteur/dossier/${ID}/${JETON}?email=emprunt#email`);
    expect(h.demander).not.toHaveBeenCalled();
  });

  it.each([
    ["lien faux", () => (h.dossierNul = true)],
    ["dossier restreint", () => (h.restreint = true)],
    ["dossier non signé", () => (h.statut = "dossier_en_cours")],
  ])("%s : renvoi vers « retrouver mon lien », rien d'appelé", async (_n, regler) => {
    regler();
    const u = await url(() => demanderChangementEmailAction(fd({ email: ADRESSE })));
    expect(u).toBe("/apporteur/dossier/retrouver");
    expect(h.demander).not.toHaveBeenCalled();
  });
});

describe("interrupteur éteint : aucune lecture, aucun appel", () => {
  it.each([
    ["demande", () => demanderChangementEmailAction(fd({ email: ADRESSE }))],
    ["annulation", () => annulerChangementEmailAction(fd({ demandeId: "d1" }))],
  ])("%s : retour ?email=ferme, rien d'appelé", async (_n, appel) => {
    delete process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"];
    const u = await url(appel);
    expect(u).toBe(`/apporteur/dossier/${ID}/${JETON}?email=ferme#email`);
    expect(h.lire).not.toHaveBeenCalled();
    expect(h.actes).toEqual([]);
    expect(h.demander).not.toHaveBeenCalled();
    expect(h.annuler).not.toHaveBeenCalled();
  });
});

describe("annulerChangementEmailAction", () => {
  it("succès : code « annule » ; acte d'emprunt « annulation_changement_email »", async () => {
    const u = await url(() => annulerChangementEmailAction(fd({ demandeId: "d1" })));
    expect(u).toBe(`/apporteur/dossier/${ID}/${JETON}?email=annule#email`);
    expect(h.annuler).toHaveBeenCalledWith(
      expect.objectContaining({ apporteurId: ID, demandeId: "d1" }),
    );
    expect(h.actes).toEqual(["annulation_changement_email"]);
  });

  it("demande déjà close (réponse neutre du cœur) : message neutre, aucune fuite", async () => {
    h.annuler.mockResolvedValue({ ok: false, message: "Ce lien n'est plus valable." });
    const u = await url(() => annulerChangementEmailAction(fd({ demandeId: "d1" })));
    expect(u).toBe(`/apporteur/dossier/${ID}/${JETON}?email=impossible#email`);
  });

  it("emprunt réel : refus, le cœur n'est PAS appelé", async () => {
    h.refusEmprunt = "refus";
    const u = await url(() => annulerChangementEmailAction(fd({ demandeId: "d1" })));
    expect(u).toContain("?email=emprunt#email");
    expect(h.annuler).not.toHaveBeenCalled();
  });
});

describe("V10 : le retour mène à Mes documents, où la carte e-mail est affichée", () => {
  it("V10 : demande, annulation et interrupteur éteint redirigent vers /documents", async () => {
    h.v10 = true;
    expect(await url(() => demanderChangementEmailAction(fd({ email: ADRESSE })))).toBe(
      `/apporteur/dossier/${ID}/${JETON}/documents?email=envoye#email`,
    );
    expect(await url(() => annulerChangementEmailAction(fd({ demandeId: "d1" })))).toBe(
      `/apporteur/dossier/${ID}/${JETON}/documents?email=annule#email`,
    );
    delete process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"];
    expect(await url(() => demanderChangementEmailAction(fd({ email: ADRESSE })))).toBe(
      `/apporteur/dossier/${ID}/${JETON}/documents?email=ferme#email`,
    );
  });

  it("hors V10 : retour à la racine, comme avant", async () => {
    h.v10 = false;
    expect(await url(() => demanderChangementEmailAction(fd({ email: ADRESSE })))).toBe(
      `/apporteur/dossier/${ID}/${JETON}?email=envoye#email`,
    );
    delete process.env["APPORTEUR_CHANGEMENT_EMAIL_ENABLED"];
    expect(await url(() => annulerChangementEmailAction(fd({ demandeId: "d1" })))).toBe(
      `/apporteur/dossier/${ID}/${JETON}?email=ferme#email`,
    );
  });
});
