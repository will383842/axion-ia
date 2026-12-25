/** L'encart de l'avenant d'appel dans l'espace : un seul bouton, rien quand éteint ou en panne. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const m = vi.hoisted(() => ({ actif: vi.fn(), lire: vi.fn() }));

vi.mock("@/features/apporteurs-reseau/avenant-page/depot", () => ({ lireAvenantPage: m.lire }));
vi.mock("@/features/apporteurs-reseau/avenant-page/proposition-appel", () => ({
  avenantAppelActif: m.actif,
}));

import { EncartAvenantAppel, lireEtatEncartAvenantAppel } from "../EncartAvenantAppel";

const BASE = "/apporteur/dossier/d1/jeton";

beforeEach(() => {
  m.actif.mockReset().mockResolvedValue(true);
  m.lire.mockReset();
});

describe("lireEtatEncartAvenantAppel", () => {
  it("proposition en attente : « attend »", async () => {
    m.lire.mockResolvedValue({ statut: "propose" });
    expect(await lireEtatEncartAvenantAppel("d1")).toBe("attend");
  });
  it("avenant accepté : « accepte »", async () => {
    m.lire.mockResolvedValue({ statut: "accepte" });
    expect(await lireEtatEncartAvenantAppel("d1")).toBe("accepte");
  });
  it.each(["decline", "retire"])("statut %s : rien", async (statut) => {
    m.lire.mockResolvedValue({ statut });
    expect(await lireEtatEncartAvenantAppel("d1")).toBeNull();
  });
  it("aucune ligne : rien", async () => {
    m.lire.mockResolvedValue(null);
    expect(await lireEtatEncartAvenantAppel("d1")).toBeNull();
  });
  it("interrupteur éteint : rien, et rien n'est lu", async () => {
    m.actif.mockResolvedValue(false);
    m.lire.mockResolvedValue({ statut: "propose" });
    expect(await lireEtatEncartAvenantAppel("d1")).toBeNull();
    expect(m.lire).not.toHaveBeenCalled();
  });
  it("lecture en panne : rien, sans erreur", async () => {
    m.lire.mockRejectedValue(new Error("panne"));
    expect(await lireEtatEncartAvenantAppel("d1")).toBeNull();
  });
});

describe("EncartAvenantAppel", () => {
  it("en attente : un seul bouton vers /avenant-appel, mots simples", () => {
    const h = renderToStaticMarkup(<EncartAvenantAppel etat="attend" base={BASE} />);
    expect(h).toContain("Une nouvelle proposition vous attend");
    expect(h).toContain("Lire et répondre");
    expect(h.match(/<a /g)).toHaveLength(1);
    expect(h).toContain(`href="${BASE}/avenant-appel"`);
    expect(h.replace(/<[^>]+>/g, " ")).not.toMatch(/avenant|clause|juridique/i);
  });
  it("accepté : seulement le lien discret", () => {
    const h = renderToStaticMarkup(<EncartAvenantAppel etat="accepte" base={BASE} />);
    expect(h).toContain("Relire mon accord");
    expect(h).not.toContain("Lire et répondre");
  });
  it("sinon : rien", () => {
    expect(renderToStaticMarkup(<EncartAvenantAppel etat={null} base={BASE} />)).toBe("");
  });
});
