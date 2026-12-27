// « Présenté par » sur la fiche (console) : réglage et rôle avant toute lecture, à deux apporteurs.

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lien: vi.fn(), fiche: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationContact: { findUnique: (...a: unknown[]) => h.lien(...a) },
    apporteurReseau: { findUnique: (...a: unknown[]) => h.fiche(...a) },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: vi.fn() }));

import { peutOuvrirDossierApporteur } from "@/server/auth/habilitations";

import { lirePresentePar, PresentePar } from "../presente-par";

const LIENS: Record<string, string> = { "presente-a": "a", "presente-b": "b" };
const NOMS: Record<string, string> = { a: "Alice", b: "Bruno" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "true");
  h.lien.mockImplementation(async ({ where }: { where: { presenteId: string } }) => {
    const p = LIENS[where.presenteId];
    return p ? { presentateurId: p, source: "lien", coupeLe: null } : null;
  });
  h.fiche.mockImplementation(async ({ where }: { where: { id: string } }) => ({
    id: where.id,
    prenom: NOMS[where.id],
    nom: "Exemple",
  }));
});
afterEach(() => vi.unstubAllEnvs());

const rendu = async (id: string) => {
  const vu = await lirePresentePar(id, true);
  return vu ? renderToStaticMarkup(<PresentePar vu={vu} base="/fr/x/apporteurs" />) : "";
};

describe("« Présenté par »", () => {
  it("chaque fiche montre SON présentateur, la source, et la phrase sur la part", async () => {
    const a = await rendu("presente-a");
    const b = await rendu("presente-b");
    expect(a).toContain("Alice Exemple");
    expect(a).not.toContain("Bruno");
    expect(b).toContain("Bruno Exemple");
    expect(b).not.toContain("Alice");
    expect(a).toContain("lien personnel suivi");
    expect(a).toContain("ne crée pas de part de commission");
    expect(a).toContain("article 4.6");
  });

  it("aucune présentation : la fiche le dit", async () => {
    expect(await rendu("personne")).toContain("Aucune présentation enregistrée");
  });

  it("présentation écartée : dite, sans la phrase sur la part", async () => {
    h.lien.mockResolvedValue({
      presentateurId: "a",
      source: "champ",
      coupeLe: new Date(),
      coupeMotif: "auto-présentation",
    });
    const html = await rendu("presente-a");
    expect(html).toContain("Présentation écartée");
    expect(html).not.toContain("part de commission");
  });

  it("lien coupé par une demande d'effacement : aucun nom lu, aucune accusation", async () => {
    h.lien.mockResolvedValue({
      presentateurId: "a",
      source: "lien",
      coupeLe: new Date(),
      coupeMotif: "effacement RGPD",
    });
    const html = await rendu("presente-a");
    expect(html).toContain("a été coupé");
    expect(html).not.toContain("Alice");
    expect(html).not.toContain("même coordonnée");
    expect(h.fiche).not.toHaveBeenCalled();
  });

  it("lecture en panne : erreur dite, sans lever", async () => {
    h.lien.mockRejectedValue(new Error("panne"));
    expect(await rendu("presente-a")).toContain('role="alert"');
  });

  it("réglage éteint : rien n'est lu ni affiché", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "");
    expect(await lirePresentePar("presente-a", true)).toBeNull();
    expect(h.lien).not.toHaveBeenCalled();
  });

  it("lecteur et rédacteur : aucun nom lu", async () => {
    for (const role of ["reader", "editor"]) {
      expect(await lirePresentePar("presente-a", peutOuvrirDossierApporteur(role))).toBeNull();
    }
    expect(h.lien).not.toHaveBeenCalled();
    expect(h.fiche).not.toHaveBeenCalled();
  });
});
