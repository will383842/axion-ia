// @vitest-environment node
// Les actions de « Mon compte bancaire » de l'espace apporteur : garde du lien (jeton + contrat signé),
// refus nets avant tout traitement (IBAN absent ou démesuré, RIB absent ou trop gros), transmission au
// cœur du changement d'IBAN avec les octets du RIB, annulation. Cœur et lecture du dossier simulés.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const lireDossierParLien = vi.fn();
const demanderChangementIban = vi.fn();
const annulerDemande = vi.fn();

vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: (...a: unknown[]) => lireDossierParLien(...a),
}));
vi.mock("@/features/apporteurs-reseau/changement-iban", () => ({
  demanderChangementIban: (...a: unknown[]) => demanderChangementIban(...a),
  annulerDemande: (...a: unknown[]) => annulerDemande(...a),
}));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => "agent-test",
}));

import { annulerChangementCompteAction, demanderChangementCompteAction } from "./actions-compte";
import { TEXTES_COMPTE as T } from "./textes-compte";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCd";
const IBAN = "FR76 3000 6000 0112 3456 7890 189";

function formulaire(extra: Record<string, string | File> = {}): FormData {
  const fd = new FormData();
  fd.set("id", ID);
  fd.set("jeton", JETON);
  fd.set("iban", IBAN);
  fd.set("rib", new File([new Uint8Array([1, 2, 3])], "rib.pdf", { type: "application/pdf" }));
  for (const [k, v] of Object.entries(extra)) fd.set(k, v);
  return fd;
}

beforeEach(() => {
  vi.clearAllMocks();
  lireDossierParLien.mockResolvedValue({ id: ID, statut: "signe", restreint: false });
  demanderChangementIban.mockResolvedValue({ ok: true });
  annulerDemande.mockResolvedValue({ ok: true });
});

describe("demanderChangementCompteAction", () => {
  it("lien inconnu, dossier non signé ou mode restreint : réponse neutre, rien n'est demandé", async () => {
    for (const dossier of [
      null,
      { id: ID, statut: "dossier_en_cours", restreint: false },
      { id: ID, statut: "signe", restreint: true },
    ]) {
      lireDossierParLien.mockResolvedValueOnce(dossier);
      expect(await demanderChangementCompteAction(formulaire())).toEqual({
        ok: false,
        message: T.erreurNeutre,
      });
    }
    expect(demanderChangementIban).not.toHaveBeenCalled();
  });

  it("IBAN absent ou démesuré : refusé avant tout traitement", async () => {
    const sans = formulaire();
    sans.delete("iban");
    expect(await demanderChangementCompteAction(sans)).toEqual({
      ok: false,
      message: T.erreurIbanInvalide,
    });
    expect(await demanderChangementCompteAction(formulaire({ iban: "X".repeat(61) }))).toEqual({
      ok: false,
      message: T.erreurIbanInvalide,
    });
    expect(demanderChangementIban).not.toHaveBeenCalled();
  });

  it("RIB absent, vide ou de plus de 25 Mo : refusé", async () => {
    const sans = formulaire();
    sans.delete("rib");
    expect(await demanderChangementCompteAction(sans)).toEqual({
      ok: false,
      message: T.erreurRibManque,
    });
    expect(
      await demanderChangementCompteAction(formulaire({ rib: new File([], "vide.pdf") })),
    ).toEqual({ ok: false, message: T.erreurRibManque });
    const gros = new File([new Uint8Array(25 * 1024 * 1024 + 1)], "gros.pdf");
    expect(await demanderChangementCompteAction(formulaire({ rib: gros }))).toEqual({
      ok: false,
      message: T.erreurFichier,
    });
    expect(demanderChangementIban).not.toHaveBeenCalled();
  });

  it("demande valide : le cœur reçoit l'apporteur du LIEN (jamais un identifiant du formulaire), l'IBAN, les octets du RIB et l'IP", async () => {
    expect(await demanderChangementCompteAction(formulaire({ apporteurId: "autre" }))).toEqual({
      ok: true,
    });
    const arg = demanderChangementIban.mock.calls[0]![0] as {
      apporteurId: string;
      iban: string;
      rib: { nom: string; octets: Uint8Array };
      ip: string | null;
      userAgent: string | null;
    };
    expect(arg.apporteurId).toBe(ID);
    expect(arg.iban).toBe(IBAN);
    expect(arg.rib.nom).toBe("rib.pdf");
    expect([...arg.rib.octets]).toEqual([1, 2, 3]);
    expect(arg.ip).toBe("203.0.113.9");
    expect(arg.userAgent).toBe("agent-test");
  });

  it("le refus du cœur remonte tel quel à l'apporteur", async () => {
    demanderChangementIban.mockResolvedValueOnce({ ok: false, message: T.erreurTrop });
    expect(await demanderChangementCompteAction(formulaire())).toEqual({
      ok: false,
      message: T.erreurTrop,
    });
  });
});

describe("annulerChangementCompteAction", () => {
  it("lien non valide : neutre, rien n'est annulé", async () => {
    lireDossierParLien.mockResolvedValueOnce(null);
    const fd = formulaire({ demandeId: "d1" });
    expect(await annulerChangementCompteAction(fd)).toEqual({ ok: false, message: T.erreurNeutre });
    expect(annulerDemande).not.toHaveBeenCalled();
  });

  it("annule la demande de L'apporteur du lien", async () => {
    expect(await annulerChangementCompteAction(formulaire({ demandeId: "d1" }))).toEqual({
      ok: true,
    });
    expect(annulerDemande).toHaveBeenCalledWith({
      apporteurId: ID,
      demandeId: "d1",
      ip: "203.0.113.9",
    });
  });
});
