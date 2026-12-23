// E4a — la copie conservée de « Une entreprise a écrit depuis votre page » ne garde pas
// les coordonnées de la personne qui a écrit : son destinataire est le collaborateur, pas elle,
// donc l'effacement par adresse ne la retrouverait pas.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ ligne: vi.fn(), ecrire: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: { findFirst: (...a: unknown[]) => h.ligne(...a) },
    emailLogContent: {
      upsert: (...a: unknown[]) => h.ecrire(...a),
      create: (...a: unknown[]) => h.ecrire(...a),
    },
  },
}));

import { enregistrerCopieEnvoi } from "../copie-envoi";

beforeEach(() => {
  vi.clearAllMocks();
  h.ligne.mockResolvedValue({ id: "log-1" });
  h.ecrire.mockResolvedValue({});
});

const ecrit = () => JSON.stringify(h.ecrire.mock.calls);

describe("copie d'un e-mail qui transmet des coordonnées", () => {
  it("garde l'objet et remplace le contenu ; le téléphone n'est pas conservé", async () => {
    await enregistrerCopieEnvoi({
      jobId: "j-1",
      template: "apporteur-demande-via-page",
      subject: "Une entreprise a écrit depuis votre page",
      html: "<p>Téléphone : 06 00 00 00 00</p>",
      text: "Téléphone : 06 00 00 00 00",
    });
    expect(h.ecrire).toHaveBeenCalled();
    expect(ecrit()).not.toContain("06 00 00 00 00");
    expect(ecrit()).toContain("Une entreprise a écrit depuis votre page");
    expect(ecrit()).toContain(
      "[Contenu non conservé : coordonnées d'une demande transmises au collaborateur]",
    );
  });

  it("les autres gabarits gardent leur contenu", async () => {
    await enregistrerCopieEnvoi({
      jobId: "j-2",
      template: "facture-envoi",
      subject: "Facture",
      html: "<p>06 00 00 00 00</p>",
      text: "06 00 00 00 00",
    });
    expect(ecrit()).toContain("06 00 00 00 00");
  });

  it("la copie interne d'une demande (alerte-demande-client) garde l'objet, jamais le contenu", async () => {
    await enregistrerCopieEnvoi({
      jobId: "j-3",
      template: "alerte-demande-client",
      subject: "Nouvelle demande",
      html: "<p>Téléphone : 06 00 00 00 00</p>",
      text: "Téléphone : 06 00 00 00 00",
    });
    expect(h.ecrire).toHaveBeenCalled();
    expect(ecrit()).not.toContain("06 00 00 00 00");
    expect(ecrit()).toContain("Nouvelle demande");
  });
});
