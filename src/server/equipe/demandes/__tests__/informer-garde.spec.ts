/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  envoyer: vi.fn(),
  apporteur: vi.fn(),
  maj: vi.fn(),
  evenement: vi.fn(),
  reprendre: vi.fn(),
  regime: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: h.apporteur },
    teamMemberDemande: { updateMany: h.maj, findUnique: h.regime },
    teamMemberEvent: { create: h.evenement },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string) => v,
  encryptPii: (v: string) => `enc:v1:${Buffer.from(v).toString("hex")}`,
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyer: h.envoyer }));
vi.mock("../fenetre", () => ({
  fenetreRappelActive: async () => true,
  calculerFenetre: () => ({
    fin: new Date("2026-12-16T13:00:00Z"),
    libelle: "aujourd'hui à 14 h 00",
  }),
  reprendreSansFenetre: h.reprendre,
}));

import { informerCollaborateur, type DemandeAInformer, type DonneesDemande } from "../informer";

const demande: DemandeAInformer = {
  id: "demande-1",
  memberId: "22222222-2222-4222-8222-222222222222",
  apporteurId: "33333333-3333-4333-8333-333333333333",
  siret: "73282932000074",
  informe: "avec_coordonnees",
  avenantPageId: null,
};
const donnees: DonneesDemande = {
  contact: { nom: "Paul Martin", email: "paul@example.invalid", telephone: "0600000000" },
  message: "Bonjour, un projet.",
  ville: "Lyon",
  entreprise: "Martin SARL",
  rappelSouhaite: true,
  recueAt: new Date("2026-12-16T09:00:00Z"),
};
const NOW = new Date("2026-12-16T09:01:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  h.envoyer.mockResolvedValue("envoye");
  h.apporteur.mockResolvedValue({ prenom: "Marie", email: "marie@example.invalid" });
  h.maj.mockResolvedValue({ count: 1 });
  h.evenement.mockResolvedValue({});
  h.regime.mockResolvedValue({ regime: null });
});

describe("informerCollaborateur : régime garde (L3)", () => {
  it("garde posée : AUCUNE coordonnée du client dans la charge (ni claire ni chiffrée), heure limite annoncée, pas de fenêtre de 4 h", async () => {
    const r = await informerCollaborateur(demande, donnees, NOW, {
      statut: "garde",
      gardeJusquAt: new Date("2026-12-16T17:00:00Z"),
      promesseClientAt: new Date("2026-12-16T18:00:00Z"),
    });
    expect(r.informe).toBe(true);
    const p = h.envoyer.mock.calls[0]![0].payload as Record<string, unknown>;
    expect(p.gardeJusqu).toBe("18 h 00");
    expect(p.fenetreRappelFin).toBeUndefined();
    // Verdict G4 : nom, e-mail, téléphone et message du client ne partent PAS avant l'acceptation, même chiffrés.
    for (const k of ["contactNom", "contactEmail", "contactTelephone", "message"]) {
      expect(p).not.toHaveProperty(k);
    }
    expect(p.rappelSouhaite).toBe(donnees.rappelSouhaite);
    // Minimisation : le SIRET n'a aucune finalité sous le régime, il ne part pas dans la charge du job.
    expect(p).not.toHaveProperty("siret");
    expect(JSON.stringify(p)).not.toContain(demande.siret!);
    expect(JSON.stringify(p)).not.toContain("paul@example.invalid");
    expect(JSON.stringify(p)).not.toContain("0600000000");
    expect(JSON.stringify(p)).not.toContain("Paul Martin");
    // Pas de fenêtre de 4 h, pas de reprise « sans fenêtre » après l'envoi.
    expect(h.maj.mock.calls[0]![0].data).toEqual({ transmiseAt: NOW });
    expect(h.reprendre).not.toHaveBeenCalled();
  });

  it("régime de la ligne illisible : l'appelant reçoit l'erreur, aucun e-mail ne part, aucune écriture, pas de repli sur l'ancien parcours", async () => {
    h.regime.mockRejectedValue(new Error("base muette"));
    await expect(informerCollaborateur(demande, donnees, NOW)).rejects.toThrow(/base muette/);
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.maj).not.toHaveBeenCalled();
  });

  it("hors régime : parcours habituel, rien ne change", async () => {
    await informerCollaborateur(demande, donnees, NOW, { statut: "hors_regime" });
    const p = h.envoyer.mock.calls[0]![0].payload as Record<string, unknown>;
    expect(p.gardeJusqu).toBeUndefined();
    expect(p.entreprise).toBe(donnees.entreprise);
    for (const k of ["contactNom", "contactEmail", "contactTelephone", "message", "siret", "ville"])
      expect(p).not.toHaveProperty(k);
    expect(p.fenetreRappelFin).toBe("aujourd'hui à 14 h 00");
  });
});

describe("informerCollaborateur : tous les statuts du régime (correction 1)", () => {
  for (const statut of ["doublon"] as const) {
    it(`${statut} : aucune coordonnée du client, aucune fenêtre de 4 h, texte « sans boutons »`, async () => {
      const r = await informerCollaborateur(demande, donnees, NOW, { statut });
      expect(r.informe).toBe(true);
      const p = h.envoyer.mock.calls[0]![0].payload as Record<string, unknown>;
      for (const k of ["contactNom", "contactEmail", "contactTelephone", "message"]) {
        expect(p).not.toHaveProperty(k);
      }
      expect(JSON.stringify(p)).not.toContain("paul@example.invalid");
      expect(JSON.stringify(p)).not.toContain("0600000000");
      expect(JSON.stringify(p)).not.toContain("Paul Martin");
      expect(p.fenetreRappelFin).toBeUndefined();
      expect(p.gardeJusqu).toBeUndefined();
      expect(p.repriseGarde).toBe(true);
      // Pas de fenêtre écrite, pas de reprise « sans fenêtre ».
      expect(h.maj.mock.calls[0]![0].data).toEqual({ transmiseAt: NOW });
      expect(h.reprendre).not.toHaveBeenCalled();
    });
  }

  // RGPD C1 : un apporteur dont la demande est prise en charge par la Société ne reçoit AUCUNE coordonnée du client (art. 5.1.c).
  for (const statut of ["prise_en_charge"] as const) {
    it(`${statut} : ni nom, ni e-mail, ni téléphone, ni message dans la charge`, async () => {
      const r = await informerCollaborateur(demande, donnees, NOW, { statut });
      expect(r.informe).toBe(true);
      const p = h.envoyer.mock.calls[0]![0].payload as Record<string, unknown>;
      for (const k of [
        "contactNom",
        "contactEmail",
        "contactTelephone",
        "message",
        "entreprise",
        "siret",
      ]) {
        expect(p[k]).toBeUndefined();
      }
      expect(p.avecCoordonnees).toBe(false);
      expect(p.repriseGarde).toBe(true);
      const brut = JSON.stringify(p);
      for (const v of [
        donnees.contact.email,
        donnees.contact.telephone ?? "",
        donnees.contact.nom,
        donnees.message,
      ]) {
        expect(brut).not.toContain(v);
      }
    });
  }

  // Verdict n° 2, R1 : sous le régime, un échec d'écriture de l'offre échoue FERMÉ (aucune coordonnée), jamais l'ancien envoi.
  it("R1 non_ecrit : AUCUNE coordonnée ne part (ni claire ni chiffrée), aucune promesse d'offre", async () => {
    const r = await informerCollaborateur(demande, donnees, NOW, { statut: "non_ecrit" });
    expect(r.informe).toBe(true);
    const p = h.envoyer.mock.calls[0]![0].payload as Record<string, unknown>;
    for (const k of [
      "contactNom",
      "contactEmail",
      "contactTelephone",
      "message",
      "entreprise",
      "siret",
    ]) {
      expect(p).not.toHaveProperty(k);
    }
    expect(p.avecCoordonnees).toBe(false);
    expect(p.gardeJusqu).toBeUndefined();
    // Verdict n° 3 (C3) : fermé ET honnête : « sans boutons », la Société reprend (passage planifié).
    expect(p.repriseGarde).toBe(true);
    const brut = JSON.stringify(p);
    for (const v of [
      donnees.contact.email,
      donnees.contact.telephone ?? "",
      donnees.contact.nom,
      donnees.message,
    ]) {
      expect(brut).not.toContain(v);
    }
  });

  it("C3 non_ecrit : AUCUNE fenêtre de 4 h (ni écrite, ni reprise « sans fenêtre »), texte « sans boutons »", async () => {
    await informerCollaborateur(demande, donnees, NOW, { statut: "non_ecrit" });
    const p = h.envoyer.mock.calls[0]![0].payload as Record<string, unknown>;
    expect(p.fenetreRappelFin).toBeUndefined();
    expect(p.repriseMotif).toBe("occupee");
    expect(h.maj.mock.calls[0]![0].data).toEqual({ transmiseAt: NOW });
    expect(h.reprendre).not.toHaveBeenCalled();
  });

  it("hors_regime : parcours habituel, aucune coordonnée dans la charge (elles sont dans l'espace)", async () => {
    await informerCollaborateur(demande, donnees, NOW, { statut: "hors_regime" });
    const p = h.envoyer.mock.calls[0]![0].payload as Record<string, unknown>;
    expect(p).not.toHaveProperty("contactEmail");
    expect(JSON.stringify(p)).not.toContain("paul@example.invalid");
    expect(p.repriseGarde).toBeUndefined();
  });

  it("garde absente : parcours habituel, aucune coordonnée dans la charge", async () => {
    await informerCollaborateur(demande, donnees, NOW);
    const p = h.envoyer.mock.calls[0]![0].payload as Record<string, unknown>;
    expect(p).not.toHaveProperty("contactEmail");
    expect(JSON.stringify(p)).not.toContain("paul@example.invalid");
  });

  // Verdict n° 2, B4 : deux motifs distincts portés par la charge, pour que le gabarit rende deux textes.
  it("B4 : doublon → repriseMotif « doublon » ; prise_en_charge (occupée par un autre) → « occupee »", async () => {
    await informerCollaborateur(demande, donnees, NOW, { statut: "doublon" });
    expect((h.envoyer.mock.calls[0]![0].payload as Record<string, unknown>).repriseMotif).toBe(
      "doublon",
    );
    h.envoyer.mockClear();
    await informerCollaborateur(demande, donnees, NOW, { statut: "prise_en_charge" });
    expect((h.envoyer.mock.calls[0]![0].payload as Record<string, unknown>).repriseMotif).toBe(
      "occupee",
    );
  });
});

describe("informerCollaborateur : tous les statuts du régime (correction 1)", () => {
  for (const statut of ["doublon"] as const) {
    it(`${statut} : aucune coordonnée du client, aucune fenêtre de 4 h, texte « sans boutons »`, async () => {
      const r = await informerCollaborateur(demande, donnees, NOW, { statut });
      expect(r.informe).toBe(true);
      const p = h.envoyer.mock.calls[0]![0].payload as Record<string, unknown>;
      for (const k of ["contactNom", "contactEmail", "contactTelephone", "message"]) {
        expect(p).not.toHaveProperty(k);
      }
      expect(JSON.stringify(p)).not.toContain("paul@example.invalid");
      expect(JSON.stringify(p)).not.toContain("0600000000");
      expect(JSON.stringify(p)).not.toContain("Paul Martin");
      expect(p.fenetreRappelFin).toBeUndefined();
      expect(p.gardeJusqu).toBeUndefined();
      expect(p.repriseGarde).toBe(true);
      // Pas de fenêtre écrite, pas de reprise « sans fenêtre ».
      expect(h.maj.mock.calls[0]![0].data).toEqual({ transmiseAt: NOW });
      expect(h.reprendre).not.toHaveBeenCalled();
    });
  }

  // RGPD C1 : un apporteur dont la demande est prise en charge par la Société ne reçoit AUCUNE coordonnée du client (art. 5.1.c).
  for (const statut of ["prise_en_charge"] as const) {
    it(`${statut} : ni nom, ni e-mail, ni téléphone, ni message dans la charge`, async () => {
      const r = await informerCollaborateur(demande, donnees, NOW, { statut });
      expect(r.informe).toBe(true);
      const p = h.envoyer.mock.calls[0]![0].payload as Record<string, unknown>;
      for (const k of [
        "contactNom",
        "contactEmail",
        "contactTelephone",
        "message",
        "entreprise",
        "siret",
      ]) {
        expect(p[k]).toBeUndefined();
      }
      expect(p.avecCoordonnees).toBe(false);
      expect(p.repriseGarde).toBe(true);
      const brut = JSON.stringify(p);
      for (const v of [
        donnees.contact.email,
        donnees.contact.telephone ?? "",
        donnees.contact.nom,
        donnees.message,
      ]) {
        expect(brut).not.toContain(v);
      }
    });
  }
});
