// Art. 3.5 : une déclaration saisie PENDANT une prise en charge de la Société ne peut pas recevoir
// « Bien reçu » (message console seulement) ; la réponse « Pas disponible » la met en file
// d'attente, et la troisième déclaration du périmètre est refusée (file complète). Ici le VRAI
// `appliquerReponse`, le VRAI `refusBienRecu` et la VRAIE `mettreEnAttente` : seuls la base (en
// mémoire) et l'envoi d'e-mail sont simulés.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { D } from "./file-attente-faux";

const m = vi.hoisted(() => ({
  envoyes: [] as Array<Record<string, unknown>>,
  prises: [] as Array<Record<string, unknown>>,
  faux: null as null | { etat: { file: Array<Record<string, unknown>> } },
}));

vi.mock("../offre-acceptee", async (orig) => ({
  ...(await orig<typeof import("../offre-acceptee")>()),
  presentationNeeDUneAcceptation: async () => false,
}));
vi.mock("../opposition-adresse", () => ({ adresseEnOpposition: async () => false }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: unknown) => v,
  encryptPii: (v: unknown) => v,
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (v: string) => v }));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(),
  lireEtablissementParSiret: vi.fn(),
}));
vi.mock("../apercu-envoi", () => ({
  apercu: vi.fn(async (e: Record<string, unknown>) => ({ ...e, sujet: "s", html: "" })),
}));
vi.mock("../envois", () => ({
  avecTexteLibre: (p: Record<string, unknown>) => p,
  envoyer: vi.fn(async (e: Record<string, unknown>) => {
    m.envoyes.push(e);
    return "envoye";
  }),
}));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(
        ids.map((id) => [id, { siret: "12345678200017", entreprise: false, exclus: [] }] as const),
      ),
    lireSiretsDevis: async () => new Map(),
    lireDecisionsAAttribuer: async () => new Map(),
    lireAAttribuerEnAttente: async () => [],
    ouvrirAAttribuer: vi.fn(async () => true),
    enregistrerEtablissement: vi.fn(async () => undefined),
  };
});
vi.mock("@/lib/prisma", async () => {
  const { creerFaux: creer, presentation: pres, D: d } = await import("./file-attente-faux");
  const faux = creer({
    presentations: [1, 2, 3].map((n) =>
      pres(`P${n}`, {
        apporteurId: `APP${n}`,
        recueAt: d(`2026-11-1${n}T10:00:00Z`), // reçues APRÈS la prise en charge du 01/11
        statut: "reservee",
        contactEnvoyeAt: null,
        personneNom: "Durand",
        personneEmail: "d@acme.fr",
        apporteur: { id: `APP${n}`, prenom: "Ana", nom: "Bel", email: "ana@x.fr" },
      }),
    ),
  });
  m.faux = faux as never;
  const base = faux.db as unknown as Record<string, Record<string, unknown>>;
  const lignes = faux.etat.presentations;
  const prisma = {
    ...base,
    // Verrou advisory par SIREN (#2699) : sans effet sur le faux.
    $executeRaw: async () => 0,
    $transaction: async (f: (t: unknown) => unknown) => f(prisma),
    presentationReservation: { findMany: async () => [] },
    priseEnChargeSociete: { findMany: async () => m.prises },
    presentationEntreprise: {
      ...base.presentationEntreprise,
      findMany: async () => [],
      findUnique: async (a: { where: { id: string } }) =>
        lignes.find((l) => l.id === a.where.id) ?? null,
      updateMany: async (a: { where: { id: string }; data: Record<string, unknown> }) => {
        const l = lignes.find((x) => x.id === a.where.id && x.statut === "reservee");
        if (l) Object.assign(l, a.data);
        return { count: l ? 1 : 0 };
      },
      update: async () => ({}),
    },
  };
  return { prisma };
});

import { appliquerReponse, MESSAGE_PRISE_EN_CHARGE_SOCIETE } from "../presentations";
import { MESSAGE_SOCIETE_PREMIERE } from "../validation-rendez-vous";

const opts = { civilite: "" as const, nomFamille: "" };
const MAINT = D("2026-11-20T10:00:00Z");

beforeEach(() => {
  m.envoyes = [];
  m.prises = [
    {
      siret: "12345678200017",
      enregistreeAt: D("2026-11-01T10:00:00Z"),
      reserveeJusquAt: D("2026-12-30T22:59:59.999Z"),
      protegeeJusquAt: null,
      echueAt: null,
      rendezVousPrisAt: null,
    },
  ];
});

describe("déclaration saisie pendant une prise en charge de la Société", () => {
  it("« Bien reçu » refusé, « Pas disponible » met en file, la 3e déclaration trouve la file complète", async () => {
    const file = () => m.faux!.etat.file;

    const refus = await appliquerReponse("P1", "bien_recu", opts, MAINT);
    expect(refus).toEqual({ ok: false, message: MESSAGE_PRISE_EN_CHARGE_SOCIETE });
    expect(m.envoyes).toEqual([]);
    expect(file()).toHaveLength(0);

    const r1 = await appliquerReponse("P1", "pas_disponible", opts, MAINT);
    expect(r1.ok).toBe(true);
    expect(file().map((l) => [l.presentationId, l.statut])).toEqual([["P1", "en_attente"]]);
    expect(m.envoyes.at(-1)!.payload).toMatchObject({ attente: "conservee" });

    const r2 = await appliquerReponse("P2", "pas_disponible", opts, MAINT);
    expect(r2.ok).toBe(true);
    expect(file()).toHaveLength(2);

    const r3 = await appliquerReponse("P3", "pas_disponible", opts, MAINT);
    expect(r3.ok).toBe(true);
    expect(file()).toHaveLength(2); // la 3e n'entre pas
    expect(m.envoyes.at(-1)!.payload).toMatchObject({ attente: "file_complete" });
    // Rien ne dit à l'entreprise qu'on vérifie l'apporteur : aucun envoi vers l'entreprise.
    expect(m.envoyes.map((e) => e.gabarit)).not.toContain("entreprise-prise-de-contact-apporteur");
  });

  it("🔴 (d) prise en charge tenue à la RÉCEPTION mais plus vivante aujourd'hui : « Bien reçu » refusé (Société première)", async () => {
    // Échue le 16/11, repos de 30 jours fini le 16/12 : à MAINT (20/12) elle n'occupe plus rien,
    // mais elle occupait l'entreprise quand P1 (reçue le 11/11) est arrivée.
    m.prises = [
      {
        siret: "12345678200017",
        enregistreeAt: D("2026-11-01T10:00:00Z"),
        reserveeJusquAt: D("2026-12-30T22:59:59.999Z"),
        protegeeJusquAt: null,
        echueAt: D("2026-11-16T10:00:00Z"),
        rendezVousPrisAt: null,
      },
    ];
    const refus = await appliquerReponse("P1", "bien_recu", opts, D("2026-12-20T10:00:00Z"));
    expect(refus).toEqual({ ok: false, message: MESSAGE_SOCIETE_PREMIERE });
    expect(m.envoyes).toEqual([]);
  });
});
