/** L'action « On vous rappelle » : ce qui est écrit, ce qui est refusé, et jamais de faux succès. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  create: vi.fn(),
  limite: vi.fn(),
  notifier: vi.fn(),
  leurre: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
  capture: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { submission: { create: m.create } } }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.limite }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "192.0.2.1" }));
vi.mock("@/lib/security/honeypot-observable", () => ({ signalerHoneypot: m.leurre }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: (v: string) => `h(${v.length})` }));
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (v: string) => `chiffre:${v}` }));
vi.mock("@/server/notifications/apres-reponse", () => ({ notifyApresReponse: m.notifier }));
vi.mock("@sentry/nextjs", () => ({ captureException: m.capture }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: m.set, delete: m.del }),
  headers: async () => new Headers({ "user-agent": "essai" }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

import {
  CHAMPS_RAPPEL as C,
  COOKIE_RAPPEL_ENVOYE,
  GENERAL_RAPPEL,
  LEURRE_RAPPEL,
  LOCALE_RAPPEL,
} from "@/lib/appel/rappel";
import { absenceVoulue } from "@/lib/contact/accuse-attendu";

import { demanderUnRappel } from "../actions";

const TEL = "06 39 98 12 34";
function saisie(o: Record<string, string> = {}): FormData {
  const f = new FormData();
  const base = {
    [LOCALE_RAPPEL]: "fr",
    [C.nom]: "Camille Test",
    [C.entreprise]: "Atelier Test",
    [C.telephone]: TEL,
    [C.moment]: "matin",
  };
  for (const [k, v] of Object.entries({ ...base, ...o })) f.set(k, v);
  return f;
}
const envoyer = async (f: FormData): Promise<string> => {
  try {
    await demanderUnRappel(f);
  } catch (e) {
    return (e as Error).message;
  }
  return "aucune redirection";
};
const erreursRendues = () => JSON.parse(m.set.mock.calls[0]?.[1] as string).erreurs;
const RETOUR = "REDIRECT /fr/appel/rappel";

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APPEL_RAPPEL_ACTIF", "true");
  m.limite.mockResolvedValue({ allowed: true });
  m.create.mockResolvedValue({ id: "sub_1" });
});

describe("demanderUnRappel", () => {
  it("enregistre la demande chiffrée, sans adresse inventée, puis alerte", async () => {
    expect(await envoyer(saisie())).toBe("REDIRECT /fr/appel/rappel?envoye=1");
    const { data } = m.create.mock.calls[0]![0];
    expect(data).toMatchObject({
      type: "contact",
      companyName: "Atelier Test",
      contactName: "chiffre:Camille Test",
      contactEmail: "",
      contactEmailHash: null,
      contactPhone: "chiffre:+33639981234",
      details: { unifiedType: "rappel", rappelSouhaite: true, rappelMoment: "matin" },
    });
    // Ni le nom ni le numéro en clair dans les détails.
    expect(JSON.stringify(data.details)).not.toMatch(/Camille|639981234/);
    expect(absenceVoulue(data.details)).toMatch(/numéro/);
    expect(m.notifier).toHaveBeenCalledTimes(1);
    expect(m.notifier.mock.calls[0]![0]).toMatchObject({
      dedupKey: "sub_1",
      payload: { contactPhone: "+33639981234", formType: "rappel" },
    });
  });

  it("n'écrit rien quand l'interrupteur est éteint", async () => {
    vi.stubEnv("APPEL_RAPPEL_ACTIF", "");
    expect(await envoyer(saisie())).toBe("REDIRECT /fr/contact");
    expect(m.create).not.toHaveBeenCalled();
  });

  it("rend une saisie fautive par cookie, jamais dans l'adresse, sans user le quota du numéro", async () => {
    expect(await envoyer(saisie({ [C.moment]: "" }))).toBe(RETOUR);
    expect(Object.keys(erreursRendues())).toEqual([C.moment]);
    expect(m.set.mock.calls[0]![2]).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "strict",
    });
    expect(m.limite).toHaveBeenCalledTimes(1);
    expect(m.create).not.toHaveBeenCalled();
  });

  it("leurre rempli : refus dit à la personne, rien d'enregistré", async () => {
    expect(await envoyer(saisie({ [LEURRE_RAPPEL]: "x" }))).toBe(RETOUR);
    expect(m.leurre).toHaveBeenCalled();
    expect(erreursRendues()).toHaveProperty(GENERAL_RAPPEL);
    expect(m.create).not.toHaveBeenCalled();
  });

  it("quota de connexion ou de numéro dépassé : refus, et aucun numéro en clair dans la clé", async () => {
    m.limite.mockResolvedValueOnce({ allowed: false });
    expect(await envoyer(saisie())).toBe(RETOUR);
    m.limite.mockResolvedValueOnce({ allowed: true }).mockResolvedValueOnce({ allowed: false });
    expect(await envoyer(saisie())).toBe(RETOUR);
    expect(m.create).not.toHaveBeenCalled();
    for (const [cle] of m.limite.mock.calls) expect(cle).not.toContain("639981234");
  });

  it("plafond global atteint : refus dit à la personne, rien d'enregistré", async () => {
    m.limite.mockImplementation(async (cle: string) => ({ allowed: cle !== "rappel-total" }));
    expect(await envoyer(saisie())).toBe(RETOUR);
    expect(erreursRendues()).toHaveProperty(GENERAL_RAPPEL);
    expect(m.create).not.toHaveBeenCalled();
  });

  it("double envoi : même clé, aucune seconde alerte, et la personne lit « enregistrée »", async () => {
    await envoyer(saisie());
    m.create.mockRejectedValueOnce(Object.assign(new Error("unique"), { code: "P2002" }));
    expect(await envoyer(saisie())).toBe("REDIRECT /fr/appel/rappel?envoye=1");
    const cles = m.create.mock.calls.map(([a]) => a.data.idempotencyKey);
    expect(cles[0]).toMatch(/^rappel:/);
    expect(cles[0]!.length).toBeLessThanOrEqual(64);
    expect(m.notifier).toHaveBeenCalledTimes(1);
    expect(m.capture).not.toHaveBeenCalled();
  });

  it("le cookie de preuve n'est posé qu'au succès", async () => {
    await envoyer(saisie());
    expect(m.set.mock.calls.map(([nom]) => nom)).toEqual([COOKIE_RAPPEL_ENVOYE]);
    m.set.mockClear();
    m.create.mockRejectedValue(new Error("base"));
    await envoyer(saisie());
    expect(m.set.mock.calls.map(([nom]) => nom)).not.toContain(COOKIE_RAPPEL_ENVOYE);
  });

  it("panne de la base : jamais « c'est noté », et aucune alerte", async () => {
    m.create.mockRejectedValue(new Error("base"));
    expect(await envoyer(saisie())).toBe(RETOUR);
    expect(erreursRendues()).toHaveProperty(GENERAL_RAPPEL);
    expect(m.capture).toHaveBeenCalled();
    expect(m.notifier).not.toHaveBeenCalled();
  });
});
