/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  envoyer: vi.fn(),
  apporteur: vi.fn(),
  maj: vi.fn(),
  evenement: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: h.apporteur },
    teamMemberDemande: { updateMany: h.maj, findUnique: async () => ({ regime: null }) },
    teamMemberEvent: { create: h.evenement },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyer: h.envoyer }));

import { informerCollaborateur, type DemandeAInformer, type DonneesDemande } from "../informer";

const demande = (sur: Partial<DemandeAInformer> = {}): DemandeAInformer => ({
  id: "demande-1",
  memberId: "22222222-2222-4222-8222-222222222222",
  apporteurId: "33333333-3333-4333-8333-333333333333",
  siret: "73282932000074",
  informe: "avec_coordonnees",
  avenantPageId: null,
  ...sur,
});
const donnees = (sur: Partial<DonneesDemande> = {}): DonneesDemande => ({
  contact: { nom: "Paul Martin", email: "paul@example.invalid", telephone: "0600000000" },
  message: "Bonjour, un projet.",
  ville: "Lyon",
  entreprise: "Martin SARL",
  rappelSouhaite: true,
  recueAt: new Date("2026-12-05T13:10:00Z"),
  ...sur,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.envoyer.mockResolvedValue("envoye");
  h.apporteur.mockResolvedValue({ prenom: "Marie", email: "marie@example.invalid" });
  h.maj.mockResolvedValue({ count: 1 });
  h.evenement.mockResolvedValue({});
});

describe("informerCollaborateur [E4b]", () => {
  it("#7 : nom de l'entreprise seul, aucune coordonnée ; jobId déterministe ; transmiseAt posé", async () => {
    const maintenant = new Date("2026-12-05T13:11:00Z");
    const r = await informerCollaborateur(demande(), donnees(), maintenant);
    expect(r).toEqual({ informe: true, motif: "avec_coordonnees" });
    expect(h.envoyer).toHaveBeenCalledTimes(1);
    const e = h.envoyer.mock.calls[0]![0];
    expect(e.gabarit).toBe("apporteur-demande-via-page");
    expect(e.entityType).toBe("ApporteurReseau");
    expect(e.entityId).toBe("33333333-3333-4333-8333-333333333333");
    expect(e.jobId).toBe("apporteur-demande-via-page-demande-1");
    expect(e.destinataire).toBe("marie@example.invalid");
    expect(e.payload).toMatchObject({
      prenom: "Marie",
      avecCoordonnees: true,
      demandeId: "demande-1",
      rappelSouhaite: true,
      entreprise: "Martin SARL",
    });
    const charge = JSON.stringify(e.payload);
    for (const interdit of [
      "73282932000074",
      "Paul Martin",
      "paul@example.invalid",
      "0600000000",
      "Lyon",
      "Bonjour, un projet.",
    ])
      expect(charge).not.toContain(interdit);
    for (const cle of [
      "siret",
      "contactNom",
      "contactEmail",
      "contactTelephone",
      "ville",
      "message",
    ])
      expect(e.payload).not.toHaveProperty(cle);
    expect(e.payload.recueLe).toBe("5 décembre 2026 à 14 h 10");
    expect(e.payload.lienDeclaration).toBeUndefined();
    expect(e.payload.fenetreFin).toBeUndefined();
    expect(h.maj).toHaveBeenCalledWith({
      where: { id: "demande-1", transmiseAt: null },
      data: { transmiseAt: maintenant },
    });
    expect(h.evenement.mock.calls[0]![0].data).toMatchObject({
      memberId: "22222222-2222-4222-8222-222222222222",
      action: "demande.information_envoyee",
    });
  });

  it("#17 : aucune coordonnée, aucun SIRET dans la charge", async () => {
    const r = await informerCollaborateur(
      demande({ informe: "sans_coordonnees_deja_suivie" }),
      donnees(),
    );
    expect(r.informe).toBe(true);
    const p = JSON.stringify(h.envoyer.mock.calls[0]![0].payload);
    expect(h.envoyer.mock.calls[0]![0].payload.avecCoordonnees).toBe(false);
    for (const secret of [
      "73282932000074",
      "paul@example",
      "0600000000",
      "Paul",
      "Martin",
      "Lyon",
      "Bonjour",
    ]) {
      expect(p).not.toContain(secret);
    }
  });

  it("jobId déterministe : deux appels pour la même demande → le même job", async () => {
    await informerCollaborateur(demande(), donnees(), new Date("2026-12-05T13:11:00Z"));
    await informerCollaborateur(demande(), donnees(), new Date("2026-12-05T15:42:00Z"));
    const ids = h.envoyer.mock.calls.map((c) => c[0].jobId);
    expect(ids).toEqual([
      "apporteur-demande-via-page-demande-1",
      "apporteur-demande-via-page-demande-1",
    ]);
  });

  it("le message du client ne part jamais dans la charge", async () => {
    await informerCollaborateur(demande(), donnees({ message: "a".repeat(1500) }));
    expect(h.envoyer.mock.calls[0]![0].payload).not.toHaveProperty("message");
  });

  it("jamais de coordonnées dans l'événement de journal", async () => {
    await informerCollaborateur(demande(), donnees());
    const j = JSON.stringify(h.evenement.mock.calls[0]![0]);
    for (const secret of ["73282932000074", "paul@example", "0600000000", "Martin"]) {
      expect(j).not.toContain(secret);
    }
  });

  it("fenetreFin seulement avec un avenant de page", async () => {
    await informerCollaborateur(demande({ avenantPageId: "av-1" }), donnees());
    // E9b n'existe pas encore : la date n'est pas calculée, donc absente.
    expect(h.envoyer.mock.calls[0]![0].payload.fenetreFin).toBeUndefined();
  });

  it.each([
    ["en-validation", true, null],
    ["envoye", true, null],
    ["retenu", false, "non_envoye_opposition"],
    ["fiche-retiree", false, "non_envoye_erreur"],
    ["indisponible", false, "non_envoye_erreur"],
  ] as const)("résultat %s → informe %s, motif %s", async (resultat, ok, motif) => {
    h.envoyer.mockResolvedValue(resultat);
    const r = await informerCollaborateur(demande(), donnees());
    expect(r.informe).toBe(ok);
    if (ok) {
      expect(h.maj).toHaveBeenCalledTimes(1);
      expect(h.evenement).toHaveBeenCalledTimes(1);
    } else {
      expect(r.motif).toBe(motif);
      expect(h.maj).toHaveBeenCalledWith({
        where: { id: "demande-1", transmiseAt: null },
        data: { informe: motif },
      });
      expect(h.evenement).not.toHaveBeenCalled();
    }
  });

  it("apporteur introuvable ou adresse vide → non_envoye_erreur, rien n'est envoyé", async () => {
    h.apporteur.mockResolvedValue(null);
    expect((await informerCollaborateur(demande(), donnees())).motif).toBe("non_envoye_erreur");
    h.apporteur.mockResolvedValue({ prenom: "Marie", email: "" });
    expect((await informerCollaborateur(demande(), donnees())).informe).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("sans dossier apporteur → non_envoye_erreur", async () => {
    const r = await informerCollaborateur(demande({ apporteurId: null }), donnees());
    expect(r).toEqual({ informe: false, motif: "non_envoye_erreur" });
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("motif « non envoyé » : aucun envoi", async () => {
    const r = await informerCollaborateur(demande({ informe: "non_envoye_pause" }), donnees());
    expect(r.informe).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("préavis (W33) : envoyé normalement, sans lire la résiliation", async () => {
    h.apporteur.mockResolvedValue({
      prenom: "Marie",
      email: "marie@example.invalid",
      statut: "signe",
    });
    const r = await informerCollaborateur(demande(), donnees());
    expect(r.informe).toBe(true);
    expect(h.envoyer).toHaveBeenCalledTimes(1);
  });

  it("préavis (W33) : le code d'E4b ne lit jamais la résiliation", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const source = readFileSync(join(__dirname, "..", "informer.ts"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(source).not.toMatch(/resiliation|resilie/i);
  });

  it.each([
    ["retenu", "non_envoye_opposition"],
    ["indisponible", "non_envoye_erreur"],
    ["fiche-retiree", "non_envoye_erreur"],
  ])(
    "e-mail d'offre refusé ou rebondi (« %s ») : jamais « transmis », jamais d'événement « envoyé »",
    async (reponse, motif) => {
      h.envoyer.mockResolvedValue(reponse);
      const r = await informerCollaborateur(demande(), donnees());
      expect(r).toEqual({ informe: false, motif });
      const ecrit = h.maj.mock.calls.map((c) => JSON.stringify(c[0]?.data ?? {})).join(" ");
      expect(ecrit).not.toContain("transmiseAt");
      expect(h.evenement).not.toHaveBeenCalled();
    },
  );

  it("e-mail garé en validation : compte comme transmis", async () => {
    h.envoyer.mockResolvedValue("en-validation");
    expect((await informerCollaborateur(demande(), donnees())).informe).toBe(true);
  });

  it("envoyer qui lève → non_envoye_erreur, sans propager", async () => {
    h.envoyer.mockRejectedValue(new Error("boom"));
    const r = await informerCollaborateur(demande(), donnees());
    expect(r).toEqual({ informe: false, motif: "non_envoye_erreur" });
  });
});
