// Contrat 3.5 : l'apporteur dont la déclaration tombe sur une entreprise déjà prise EN CHARGE par la
// Société est informé que l'entreprise n'est pas disponible, sans qu'on dise qui l'occupe. Avant,
// la ligne naissait écartée et en file, et aucune réponse ne partait (rien dans « À traiter » non plus).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  prises: [] as Array<Record<string, unknown>>,
  attente: "en_attente" as "en_attente" | "file_complete",
  envoyes: [] as Array<Record<string, unknown>>,
  envoi: "envoye" as string,
  ligneAttente: null as { id: string } | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (v: string) => v, decryptPii: (v: string) => v }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "h" }));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(),
  lireEtablissementParSiret: vi.fn(),
}));
vi.mock("../envois", () => ({
  avecTexteLibre: (p: Record<string, unknown>) => p,
  envoyer: vi.fn(async (e: Record<string, unknown>) => {
    h.envoyes.push(e);
    return h.envoi;
  }),
}));
vi.mock("../file-attente", async (orig) => ({
  ...(await orig<typeof import("../file-attente")>()),
  mettreEnAttente: vi.fn(async () => h.attente),
}));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, vrai.AVANT_2_6] as const)),
    enregistrerEtablissement: vi.fn(async () => undefined),
  };
});
vi.mock("@/lib/prisma", () => {
  const api = {
    apporteurReseau: { findUnique: async () => ({ statut: "signe", signatureApporteur: null }) },
    presentationEntreprise: {
      findMany: async () => [],
      create: async () => ({ id: "NEW" }),
      findUnique: async () => ({
        id: "NEW",
        statut: "deja_connue",
        contactEnvoyeAt: null,
        siren: "732829320",
        denomination: "Entreprise Test",
        recueAt: new Date("2026-11-20T10:00:00Z"),
        personneNom: "Personne Test",
        personneEmail: "p@exemple.fr",
        apporteur: {
          id: "APP",
          prenom: "Jeanne",
          nom: "Martin",
          email: "j@m.fr",
          signatureApporteur: null,
        },
      }),
    },
    declarationEnAttente: { findUnique: async () => h.ligneAttente },
    presentationReservation: { findMany: async () => [], create: async () => ({}) },
    apporteurAvenant: { findFirst: async () => null, findMany: async () => [] },
    priseEnChargeSociete: { findMany: async () => h.prises },
    teamMemberDemande: { findMany: async () => [] },
    $executeRaw: async () => 0,
  };
  return { prisma: { ...api, $transaction: async (f: (t: unknown) => unknown) => f(api) } };
});

import { creerPresentation, renvoyerReponse } from "../presentations";
import { D } from "./prise-en-charge-faux";

const saisie = {
  apporteurId: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  siret: "73282932000074",
  denomination: "Entreprise Test",
  personneNom: "Personne Test",
  personneFonction: null,
  personneEmail: "p@exemple.fr",
  personneTelephone: null,
  besoin: null,
  dateEchange: null,
};
const prisePosee = {
  siret: null,
  enregistreeAt: D("2026-11-01T10:00:00Z"),
  reserveeJusquAt: D("2026-12-30T22:59:59.999Z"),
  protegeeJusquAt: D("2027-05-01T10:00:00Z"),
  echueAt: null,
  rendezVousPrisAt: null,
  termineeAt: null,
};

beforeEach(() => {
  h.prises = [];
  h.attente = "en_attente";
  h.envoyes = [];
  h.envoi = "envoye";
  h.ligneAttente = null;
});

describe("entreprise déjà prise en charge : l'apporteur reçoit « pas disponible »", () => {
  it("file ouverte : un seul e-mail « pas disponible », déclaration conservée, sans nommer l'occupant", async () => {
    h.prises = [prisePosee];
    const r = await creerPresentation(saisie, D("2026-11-20T10:00:00Z"));
    expect(r).toMatchObject({ ok: true, attente: "en_attente" });
    expect(h.envoyes).toHaveLength(1);
    const e = h.envoyes[0]!;
    expect(e).toMatchObject({
      gabarit: "apporteur-presentation-refusee",
      destinataire: "j@m.fr",
      entityType: "PresentationEntreprise",
      entityId: "NEW",
      jobId: "apporteur-presentation-refusee-NEW",
    });
    expect(e.payload).toMatchObject({ motif: "pas-disponible", attente: "conservee" });
    expect(JSON.stringify(e)).not.toMatch(/soci[ée]t[ée]|prise en charge|Axion/i);
  });

  it("file complète : l'e-mail le dit (non conservée)", async () => {
    h.prises = [prisePosee];
    h.attente = "file_complete";
    await creerPresentation(saisie, D("2026-11-20T10:00:00Z"));
    expect(h.envoyes[0]!.payload).toMatchObject({ attente: "file_complete" });
  });

  it("entreprise libre : aucun e-mail (la ligne reste dans « À traiter »)", async () => {
    await creerPresentation(saisie, D("2026-11-20T10:00:00Z"));
    expect(h.envoyes).toEqual([]);
  });

  it("un envoi en panne n'annule pas la déclaration", async () => {
    h.prises = [prisePosee];
    h.envoi = "indisponible";
    const r = await creerPresentation(saisie, D("2026-11-20T10:00:00Z"));
    expect(r.ok).toBe(true);
  });
});

describe("renvoi d'un e-mail de réponse non parti", () => {
  const options = { civilite: "" as const, nomFamille: "" };

  it("même gabarit, même clé d'envoi, attente relue en base", async () => {
    h.ligneAttente = { id: "a" };
    const r = await renvoyerReponse("NEW", "pas_disponible", options);
    expect(r.ok).toBe(true);
    expect(h.envoyes).toHaveLength(1);
    expect(h.envoyes[0]).toMatchObject({
      gabarit: "apporteur-presentation-refusee",
      jobId: "apporteur-presentation-refusee-NEW",
    });
    expect(h.envoyes[0]!.payload).toMatchObject({ attente: "conservee" });
  });

  it("réponse qui ne correspond pas au statut : rien ne part", async () => {
    expect((await renvoyerReponse("NEW", "hors_champ", options)).ok).toBe(false);
    expect((await renvoyerReponse("NEW", "bien_recu", options)).ok).toBe(false);
    expect(h.envoyes).toEqual([]);
  });

  it("toujours en panne : le dit, sans succès", async () => {
    h.envoi = "indisponible";
    expect((await renvoyerReponse("NEW", "deja_connue", options)).ok).toBe(false);
  });
});

describe("e-mail de réponse qui ne partira jamais : pas de « Renvoyer », pas de code", () => {
  const options = { civilite: "" as const, nomFamille: "" };

  it.each([
    ["fiche-retiree", "retiré du réseau"],
    ["retenu", "adresse est bloquée"],
  ])("%s : dit en clair", async (envoi, attendu) => {
    h.envoi = envoi;
    h.ligneAttente = { id: "a" };
    const r = await renvoyerReponse("NEW", "pas_disponible", options);
    expect(r.ok).toBe(false);
    expect(r.message).toContain(attendu);
    expect(r.message).not.toContain(envoi);
  });
});
