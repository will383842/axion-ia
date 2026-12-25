/**
 * @vitest-environment node
 *
 * L'action « Ma page web » : un dépôt de photo en échec n'affiche jamais « merci » ; Sentry ne reçoit aucune
 * donnée personnelle.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ demander: vi.fn(), sentry: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", () => ({ captureException: m.sentry }));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => "ua",
}));
vi.mock("@/features/apporteurs-reseau/page-equipe", () => ({
  demanderMaPage: m.demander,
  MESSAGE_PAGE_INDISPONIBLE: "indisponible",
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: vi.fn() }));

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { demanderMaPageAction } from "./actions";

const fd = () => {
  const f = new FormData();
  f.set("id", "d1");
  f.set("jeton", "jeton-secret");
  f.set("accord", "oui");
  return f;
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(lireDossierParLien).mockResolvedValue({ id: "d1", statut: "signe" } as never);
});

const grosFichier = () => {
  const f = new File(["x"], "photo.jpg", { type: "image/jpeg" });
  Object.defineProperty(f, "size", { value: 6 * 1024 * 1024 });
  const lecture = vi.fn(async () => new ArrayBuffer(1));
  Object.defineProperty(f, "arrayBuffer", { value: lecture });
  return { f, lecture };
};

describe("demanderMaPageAction", () => {
  it("S5 : photo de plus de 5 Mo, jamais copiée en mémoire avant le contrôle", async () => {
    m.demander.mockResolvedValue({ ok: false, message: "La photo dépasse 5 Mo." });
    const { f, lecture } = grosFichier();
    const formulaire = fd();
    formulaire.set("photo", f);
    await demanderMaPageAction(formulaire);
    expect(lecture).not.toHaveBeenCalled();
    expect(m.demander.mock.calls[0]![0].photo.length).toBeGreaterThan(5 * 1024 * 1024);
  });
  it("dépôt de photo en échec : ok false, réponses gardées", async () => {
    m.demander.mockResolvedValue({ ok: true, photo: "echec", appliquee: true });
    const r = await demanderMaPageAction(fd());
    expect(r).toEqual({
      ok: false,
      message: "Votre photo n'a pas pu être enregistrée. Réessayez : vos réponses sont gardées.",
    });
  });
  it("fiche déjà publiée (photo non appliquée) : ok, signalé « déjà en ligne »", async () => {
    m.demander.mockResolvedValue({ ok: true, photo: "non-appliquee", appliquee: false });
    expect(await demanderMaPageAction(fd())).toEqual({ ok: true, dejaEnLigne: true });
  });
  it("fiche déjà publiée renvoyée sans photo : « déjà en ligne », pas de promesse de relecture", async () => {
    m.demander.mockResolvedValue({ ok: true, photo: "aucune", appliquee: false });
    expect(await demanderMaPageAction(fd())).toEqual({ ok: true, dejaEnLigne: true });
  });
  it("dépôt réussi : ok simple", async () => {
    m.demander.mockResolvedValue({ ok: true, photo: "deposee", appliquee: true });
    expect(await demanderMaPageAction(fd())).toEqual({ ok: true });
  });
  it("exception : Sentry ne reçoit qu'une erreur neutre", async () => {
    m.demander.mockRejectedValue(new Error("julie@example.fr jeton-secret"));
    const r = await demanderMaPageAction(fd());
    expect(r.ok).toBe(false);
    const [err] = m.sentry.mock.calls[0]!;
    expect((err as Error).message).toBe("apporteur-page-equipe : demande échouée");
    expect(JSON.stringify(m.sentry.mock.calls)).not.toMatch(/julie|jeton-secret/);
  });
});

describe("demanderMaPageAction : lien et état vérifiés avant la lecture du fichier", () => {
  it.each([
    ["lien invalide", null],
    ["dossier restreint", { id: "d1", statut: "signe", restreint: true }],
    ["dossier en cours", { id: "d1", statut: "dossier_en_cours" }],
    ["dossier à vérifier", { id: "d1", statut: "a_verifier" }],
    ["dossier refusé", { id: "d1", statut: "refuse" }],
  ])("%s : refus, le fichier n'est jamais lu", async (_nom, dossier) => {
    const donnees = await import("@/features/apporteurs-reseau/donnees");
    vi.mocked(donnees.lireDossierParLien).mockResolvedValue(dossier as never);
    const f = new File(["x"], "photo.jpg", { type: "image/jpeg" });
    const lecture = vi.fn(async () => new ArrayBuffer(1));
    Object.defineProperty(f, "arrayBuffer", { value: lecture });
    const formulaire = fd();
    formulaire.set("photo", f);
    const r = await demanderMaPageAction(formulaire);
    expect(r).toEqual({ ok: false, message: "indisponible" });
    expect(lecture).not.toHaveBeenCalled();
    expect(m.demander).not.toHaveBeenCalled();
  });
});
