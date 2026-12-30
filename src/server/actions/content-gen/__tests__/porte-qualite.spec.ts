/**
 * Porte qualité — redirections des Server Actions du coupe-circuit (Q13).
 *
 * Un retour sans « ? » (`/…/porte-qualite` puis `&etat=ok`) produisait une URL
 * 404. Ces tests verrouillent l'URL exacte en cas de succès comme de refus.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  redirectMock,
  revalidatePathMock,
  requireAdminMock,
  requireSuperAdminWriteRateLimitedMock,
  releverPlafondSecuriteMock,
  rearmerCoupeCircuitMock,
  enregistrerActionManuelleMock,
  choisirPlafondDepartMock,
} = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string): never => {
    throw new Error(`REDIRECT:${url}`);
  }),
  revalidatePathMock: vi.fn(),
  requireAdminMock: vi.fn(),
  requireSuperAdminWriteRateLimitedMock: vi.fn(),
  releverPlafondSecuriteMock: vi.fn(),
  rearmerCoupeCircuitMock: vi.fn(),
  enregistrerActionManuelleMock: vi.fn(),
  choisirPlafondDepartMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: redirectMock }));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("../_auth", () => ({
  requireAdmin: requireAdminMock,
  requireSuperAdminWriteRateLimited: requireSuperAdminWriteRateLimitedMock,
}));
vi.mock("../_settings", () => ({ writeContentGenConfig: vi.fn() }));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: vi.fn(async () => ({})),
}));
vi.mock("@/server/content-gen/porte-qualite-io", () => ({
  lireVuePorte: vi.fn(),
  lireVueReglagesJournal: vi.fn(),
}));
vi.mock("@/server/content-gen/porte-qualite-coupe-circuit-io", () => ({
  lireVueCoupeCircuitIo: vi.fn(),
  releverPlafondSecurite: releverPlafondSecuriteMock,
  rearmerCoupeCircuit: rearmerCoupeCircuitMock,
  enregistrerActionManuelle: enregistrerActionManuelleMock,
  choisirPlafondDepart: choisirPlafondDepartMock,
}));

const {
  choisirPlafondDepartAction,
  releverPlafondSecuriteAction,
  rearmerCoupeCircuitAction,
  enregistrerActionManuelleAction,
} = await import("../porte-qualite");

const BASE = "/fr/admin/content-gen/porte-qualite";
const SESSION = { userId: "u-42", email: "will@axion-ia.com", role: "super_admin" };

/** Formulaire du relèvement, avec le plafond affiché renvoyé en champ caché. */
function formulairePlafond(plafondAttendu: string): FormData {
  const fd = new FormData();
  fd.set("plafondAttendu", plafondAttendu);
  return fd;
}

/** Exécute l'action et renvoie l'URL passée à `redirect` (qui lève pour arrêter). */
async function urlDeRedirection(action: Promise<void>): Promise<string> {
  try {
    await action;
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("REDIRECT:")) {
      return e.message.slice("REDIRECT:".length);
    }
    throw e;
  }
  throw new Error("aucune redirection");
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.ADMIN_URL_PREFIX = "admin";
  requireSuperAdminWriteRateLimitedMock.mockResolvedValue(SESSION);
  releverPlafondSecuriteMock.mockResolvedValue({ ok: true, plafond: 4 });
  rearmerCoupeCircuitMock.mockResolvedValue({ ok: true });
  enregistrerActionManuelleMock.mockResolvedValue({ ok: true });
});

describe("retours de la porte qualité : URL valide, jamais 404", () => {
  it("les trois écritures sont réservées au super administrateur", async () => {
    requireSuperAdminWriteRateLimitedMock.mockResolvedValue(SESSION);
    await urlDeRedirection(releverPlafondSecuriteAction(formulairePlafond("3")));
    await urlDeRedirection(rearmerCoupeCircuitAction(new FormData()));
    const fd = new FormData();
    fd.set("action", "aucune");
    await urlDeRedirection(enregistrerActionManuelleAction(fd));

    expect(requireSuperAdminWriteRateLimitedMock.mock.calls.map((c) => c[0])).toEqual([
      "porte-qualite:relever-plafond",
      "porte-qualite:rearmer-coupe-circuit",
      "porte-qualite:action-manuelle",
    ]);
  });

  it("relèvement réussi : redirige vers l'onglet Vue avec etat=ok", async () => {
    const url = await urlDeRedirection(releverPlafondSecuriteAction(formulairePlafond("3")));

    expect(url).toBe(`${BASE}?onglet=vue&etat=ok`);
    expect(releverPlafondSecuriteMock).toHaveBeenCalledWith(SESSION, 3);
    expect(revalidatePathMock).toHaveBeenCalledWith(`${BASE}?onglet=vue`);
  });

  it("relèvement refusé : redirige vers l'onglet Vue avec erreur encodée", async () => {
    releverPlafondSecuriteMock.mockResolvedValue({ ok: false, raison: "Refus simple." });

    const url = await urlDeRedirection(releverPlafondSecuriteAction(formulairePlafond("3")));

    expect(url).toBe(`${BASE}?onglet=vue&erreur=Refus+simple.`);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("double envoi : le second envoi repart avec le même plafond affiché", async () => {
    releverPlafondSecuriteMock
      .mockResolvedValueOnce({ ok: true, plafond: 4 })
      .mockResolvedValueOnce({ ok: false, raison: "Le plafond a changé depuis l’affichage." });

    const premier = await urlDeRedirection(releverPlafondSecuriteAction(formulairePlafond("3")));
    const second = await urlDeRedirection(releverPlafondSecuriteAction(formulairePlafond("3")));

    expect(premier).toBe(`${BASE}?onglet=vue&etat=ok`);
    expect(new URL(second, "http://x").searchParams.get("erreur")).toMatch(/changé/);
    expect(releverPlafondSecuriteMock).toHaveBeenNthCalledWith(1, SESSION, 3);
    expect(releverPlafondSecuriteMock).toHaveBeenNthCalledWith(2, SESSION, 3);
  });

  it("relèvement sans plafond attendu : refus explicite, pas un 500", async () => {
    releverPlafondSecuriteMock.mockResolvedValue({
      ok: false,
      raison: "Plafond attendu manquant ou invalide.",
    });

    const url = await urlDeRedirection(releverPlafondSecuriteAction(new FormData()));

    expect(releverPlafondSecuriteMock).toHaveBeenCalledWith(SESSION, null);
    expect(url).toContain("erreur=");
  });

  it("réarmement réussi : redirige vers l'onglet Vue avec etat=ok", async () => {
    const url = await urlDeRedirection(rearmerCoupeCircuitAction(new FormData()));

    expect(url).toBe(`${BASE}?onglet=vue&etat=ok`);
    expect(rearmerCoupeCircuitMock).toHaveBeenCalledWith({
      acteur: SESSION,
      aucuneActionManuelle: false,
    });
  });

  it("réarmement : la case « aucune action manuelle » est transmise", async () => {
    const fd = new FormData();
    fd.set("aucuneActionManuelle", "oui");

    await urlDeRedirection(rearmerCoupeCircuitAction(fd));

    expect(rearmerCoupeCircuitMock).toHaveBeenCalledWith({
      acteur: SESSION,
      aucuneActionManuelle: true,
    });
  });

  it("réarmement refusé : redirige avec l'erreur, sans revalider", async () => {
    rearmerCoupeCircuitMock.mockResolvedValue({ ok: false, raison: "Porte éteinte." });

    const url = await urlDeRedirection(rearmerCoupeCircuitAction(new FormData()));

    expect(url).toBe(`${BASE}?onglet=vue&erreur=Porte+%C3%A9teinte.`);
  });

  it("réarmement en échec : redirige avec une erreur au lieu d'une page d'erreur", async () => {
    rearmerCoupeCircuitMock.mockRejectedValue(new Error("db down"));

    const url = await urlDeRedirection(rearmerCoupeCircuitAction(new FormData()));

    expect(new URL(url, "http://x").searchParams.get("erreur")).toBe(
      "Le réarmement a échoué. Réessayez.",
    );
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("action manuelle introduite par l'utilisateur admin (userId), succès puis refus", async () => {
    const formData = new FormData();
    formData.set("action", "aucune");

    const succes = await urlDeRedirection(enregistrerActionManuelleAction(formData));

    expect(succes).toBe(`${BASE}?onglet=vue&etat=ok`);
    expect(enregistrerActionManuelleMock).toHaveBeenCalledWith({
      acteur: SESSION,
      signalee: false,
      note: null,
    });

    const invalide = new FormData();
    invalide.set("action", "inconnue");
    const refus = await urlDeRedirection(enregistrerActionManuelleAction(invalide));

    expect(refus).toBe(`${BASE}?onglet=vue&erreur=Action+manuelle+inconnue.`);
    expect(enregistrerActionManuelleMock).toHaveBeenCalledTimes(1);
  });
});

describe("plafond de départ : saisie du formulaire", () => {
  const saisir = (v: string) => {
    const f = new FormData();
    f.set("plafondDepart", v);
    return urlDeRedirection(choisirPlafondDepartAction(f));
  };
  it("nombre entier transmis ; réservé au super administrateur", async () => {
    choisirPlafondDepartMock.mockResolvedValue({ ok: true, plafond: 10 });
    expect(await saisir(" 10 ")).toBe(`${BASE}?onglet=vue&etat=ok`);
    expect(choisirPlafondDepartMock).toHaveBeenCalledWith(SESSION, 10);
    expect(requireSuperAdminWriteRateLimitedMock).toHaveBeenCalled();
  });
  it("champ vide ou texte : transmis comme absent, le refus s'affiche", async () => {
    choisirPlafondDepartMock.mockResolvedValue({ ok: false, raison: "de 1 à 20" });
    for (const v of ["", "dix", "1e1"]) {
      expect(await saisir(v)).toContain("erreur=");
      expect(choisirPlafondDepartMock).toHaveBeenLastCalledWith(SESSION, null);
    }
  });
});
