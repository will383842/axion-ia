// Contrat 2.8, art. 3.4 bis : une nouvelle présentation de la MÊME entreprise par le MÊME apporteur,
// après le terme de la précédente, suppose un NOUVEAU CONTACT daté APRÈS ce terme (le 61e jour est le
// premier accepté). Contrôle rendu SOUS le verrou par SIREN, avec le contrôle de doublon.
//
// Par la vraie porte `creerPresentation`, sur une base en mémoire dont le verrou advisory est un vrai
// mutex (les corps de transaction passent l'un après l'autre).
//
// Mutations qui font rougir (prouvées à la main, cf. la PR) :
//   · M1 : `dateContact > jourParis(terme)` devient `>=` (le jour du terme passerait) ;
//   · M2 : retirer l'appel à `refusSousVerrou` (ni art. 3.4 bis, ni doublon sous verrou) ;
//   · M3 : `terminee` validée rend `null` au lieu de `protegeeJusquAt` ;
//   · M4 : `jourParis(terme)` remplacé par le jour UTC (cas 22 h 30 UTC) ;
//   · M5 : `termeLePlusTardif` prend le DERNIER terme de la liste au lieu du plus tardif.
// Angle mort : la base est simulée ; la course réelle sur Postgres (deux connexions) n'est pas rejouée ici.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Pres = {
  id: string;
  apporteurId: string;
  siren: string;
  statut: string;
  protegeeJusquAt: Date | null;
  recueAt: Date;
  siret: string;
  dateEchange: Date | null;
};
type Ligne = {
  presentationId: string;
  regle: string;
  reserveeJusquAt: Date;
  echueAt: Date | null;
  rendezVousPrisAt: Date | null;
  rendezVousAt: Date | null;
  rendezVousCle: string | null;
  validationSource: string | null;
  valideeAt: Date | null;
};

const m = vi.hoisted(() => ({
  pres: [] as unknown[],
  lignes: [] as unknown[],
  signature: { version: "2.8" } as Record<string, unknown>,
  // mutex : le verrou advisory
  verrou: Promise.resolve() as Promise<void>,
  n: 0,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: unknown) => v,
  encryptPii: (v: unknown) => v,
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (v: string) => v.trim().toLowerCase(),
}));
vi.mock("../interrupteur-rendez-vous", () => ({ validationParRendezVousActive: () => true }));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(),
  lireEtablissementParSiret: vi.fn(),
}));
vi.mock("../registre-presentation", () => ({
  constaterRegistre: vi.fn(async () => ({ etat: "active", ville: null })),
  enregistrerConstat: vi.fn(async () => undefined),
}));
vi.mock("../occupation", () => ({ priseEnChargeSocieteOccupe: vi.fn(async () => false) }));
vi.mock("../file-attente", () => ({
  mettreEnAttente: vi.fn(),
  fenetreOuverteParUnAutre: vi.fn(async () => false),
}));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(
        ids.map(
          (id) =>
            [
              id,
              {
                siret: (m.pres as Pres[]).find((p) => p.id === id)?.siret ?? null,
                entreprise: false,
                exclus: [],
              },
            ] as const,
        ),
      ),
    enregistrerEtablissement: vi.fn(async () => undefined),
  };
});
vi.mock("../reservation-presentation", async (orig) => {
  const vrai = await orig<typeof import("../reservation-presentation")>();
  return {
    ...vrai,
    lireReservations: async (ids: readonly string[]) =>
      new Map(
        (m.lignes as Ligne[])
          .filter((l) => ids.includes(l.presentationId))
          .map((l) => [l.presentationId, l]),
      ),
    enregistrerReservation: vi.fn(async (presentationId: string, reserveeJusquAt: Date) => {
      (m.lignes as Ligne[]).push({
        presentationId,
        regle: "rendez_vous",
        reserveeJusquAt,
        echueAt: null,
        rendezVousPrisAt: null,
        rendezVousAt: null,
        rendezVousCle: null,
        validationSource: null,
        valideeAt: null,
      });
    }),
  };
});
vi.mock("@/lib/prisma", () => {
  const prisma: Record<string, unknown> = {
    apporteurReseau: {
      findUnique: vi.fn(async () => ({
        statut: "signe",
        signatureApporteur: m.signature,
        emailHash: "apporteur@exemple.fr",
        telephone: "06 11 22 33 44",
      })),
    },
    presentationEntreprise: {
      findMany: vi.fn(
        async (a: { where: { apporteurId: string; siren: string; statut: { in: string[] } } }) =>
          (m.pres as Pres[]).filter(
            (p) =>
              p.apporteurId === a.where.apporteurId &&
              p.siren === a.where.siren &&
              a.where.statut.in.includes(p.statut),
          ),
      ),
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        const id = `P${++m.n}`;
        (m.pres as Pres[]).push({
          id,
          apporteurId: a.data.apporteurId as string,
          siren: a.data.siren as string,
          statut: (a.data.statut as string) ?? "reservee",
          protegeeJusquAt: null,
          recueAt: a.data.recueAt as Date,
          siret: SIRET_COURANT.valeur,
          dateEchange: a.data.dateEchange as Date | null,
        });
        return { id };
      }),
    },
    apporteurAvenant: { findFirst: vi.fn(async () => null), findMany: vi.fn(async () => []) },
    teamMemberDemande: { findMany: async () => [] },
    $executeRaw: vi.fn(),
  };
  prisma.$transaction = async (f: (t: unknown) => Promise<unknown>) => {
    // Verrou advisory réel : un seul corps de transaction à la fois, jusqu'à la fin (commit).
    let relacher!: () => void;
    const tx = {
      ...prisma,
      teamMemberDemande: { findMany: async () => [] },
      $executeRaw: async () => {
        const avant = m.verrou;
        m.verrou = new Promise<void>((r) => (relacher = r));
        await avant;
      },
    };
    try {
      return await f(tx);
    } finally {
      relacher?.();
    }
  };
  return { prisma };
});

const SIRET_COURANT = { valeur: "73282932000074" };

import { finReservation, jourParis } from "../regle-attribution";
import {
  MESSAGE_COORDONNEES_APPORTEUR,
  MESSAGE_DATE_NOUVEAU_CONTACT,
  MESSAGE_DOUBLON_CONSOLE,
  creerPresentation,
  messageApresTerme,
} from "../presentations";

const APP = "APP1";
const SIRET = "73282932000074";
const AUTRE_ETAB = "73282932000009";
const SIREN = SIRET.slice(0, 9);
const MAINTENANT = new Date("2026-11-05T10:00:00Z");

function saisie(over: Record<string, unknown> = {}) {
  return {
    apporteurId: APP,
    siret: SIRET,
    denomination: "Boulangerie Martin",
    personneNom: "Claire Durand",
    personneFonction: null,
    personneEmail: "claire@exemple.fr",
    personneTelephone: "06 12 34 56 78",
    besoin: null,
    dateEchange: "2026-11-05",
    ...over,
  };
}

function precedente(o: {
  statut: "terminee" | "confirmee" | "reservee";
  recueAt: Date;
  termeReservation?: Date;
  protegeeJusquAt?: Date | null;
  valideeAt?: Date | null;
  avecLigne?: boolean;
  siret?: string;
}) {
  const id = `OLD${++m.n}`;
  (m.pres as Pres[]).push({
    id,
    apporteurId: APP,
    siren: SIREN,
    statut: o.statut,
    protegeeJusquAt: o.protegeeJusquAt ?? null,
    recueAt: o.recueAt,
    siret: o.siret ?? SIRET,
    dateEchange: null,
  });
  if (o.avecLigne !== false)
    (m.lignes as Ligne[]).push({
      presentationId: id,
      regle: "rendez_vous",
      reserveeJusquAt: o.termeReservation ?? finReservation(o.recueAt),
      echueAt: o.statut === "terminee" ? (o.termeReservation ?? finReservation(o.recueAt)) : null,
      rendezVousPrisAt: null,
      rendezVousAt: null,
      rendezVousCle: null,
      validationSource: null,
      valideeAt: o.valideeAt ?? null,
    });
  return id;
}

beforeEach(() => {
  m.pres = [];
  m.lignes = [];
  m.signature = { version: "2.8" };
  m.verrou = Promise.resolve();
  m.n = 0;
  SIRET_COURANT.valeur = SIRET;
});

describe("art. 3.4 bis — terminée 2.8 au terme T", () => {
  const recue = new Date("2026-09-01T10:00:00Z");
  const terme = finReservation(recue); // fin du 60e jour, heure de Paris
  const jourT = jourParis(terme);

  it("le jour de T lui-même : refusé, avec le message de l'art. 3.4 bis (sans indice sur un autre)", async () => {
    precedente({ statut: "terminee", recueAt: recue });
    const r = await creerPresentation(saisie({ dateEchange: jourT }), MAINTENANT);
    expect(r).toMatchObject({ ok: false, refus: "apres_terme" });
    if (r.ok) return;
    expect(r.message).toBe(messageApresTerme(terme));
    expect(r.message).toContain("Vous avez déjà présenté cette entreprise jusqu'au");
    expect(r.message).toContain("nouveau contact avec elle, daté après le");
    expect(r.message).not.toContain("!");
    expect(r.message.toLowerCase()).not.toContain("autre apporteur");
    expect(m.pres).toHaveLength(1); // rien n'est écrit
  });

  it("l'ancienne date (avant T) : refusée", async () => {
    precedente({ statut: "terminee", recueAt: recue });
    const r = await creerPresentation(saisie({ dateEchange: "2026-08-20" }), MAINTENANT);
    expect(r).toMatchObject({ ok: false, refus: "apres_terme" });
  });

  it("T + 1 jour (le 61e) : acceptée, nouvelle réservation de 60 jours à SON horodatage", async () => {
    precedente({ statut: "terminee", recueAt: recue });
    const [a, mo, j] = jourT.split("-").map(Number);
    const lendemain = new Date(Date.UTC(a!, mo! - 1, j! + 1)).toISOString().slice(0, 10);
    const r = await creerPresentation(saisie({ dateEchange: lendemain }), MAINTENANT);
    expect(r.ok).toBe(true);
    const nouvelle = (m.lignes as Ligne[]).at(-1)!;
    expect(nouvelle.reserveeJusquAt.getTime()).toBe(finReservation(MAINTENANT).getTime());
    expect(nouvelle.reserveeJusquAt.getTime()).toBeGreaterThan(terme.getTime());
  });

  it("passage heure d'été/hiver : la frontière suit le JOUR de Paris du terme", async () => {
    // 10 fév. 2026 → 60e jour = 10 avril (heure d'été depuis le 29 mars).
    const r0 = new Date("2026-02-10T10:00:00Z");
    precedente({ statut: "terminee", recueAt: r0 });
    const t = finReservation(r0);
    expect(jourParis(t)).toBe("2026-04-10");
    expect((await creerPresentation(saisie({ dateEchange: "2026-04-10" }), MAINTENANT)).ok).toBe(
      false,
    );
    expect((await creerPresentation(saisie({ dateEchange: "2026-04-11" }), MAINTENANT)).ok).toBe(
      true,
    );
  });

  it("terme à 23 h 59 Paris en hiver (22:59 UTC) : le jour de Paris, pas le jour UTC", async () => {
    const r0 = new Date("2026-11-20T10:00:00Z"); // 60e jour : 18 janvier 2027
    precedente({ statut: "terminee", recueAt: r0 });
    expect(jourParis(finReservation(r0))).toBe("2027-01-18");
    const r = await creerPresentation(
      saisie({ dateEchange: "2027-01-18" }),
      new Date("2027-02-01T10:00:00Z"),
    );
    expect(r).toMatchObject({ ok: false, refus: "apres_terme" });
    expect(
      (
        await creerPresentation(
          saisie({ dateEchange: "2027-01-19" }),
          new Date("2027-02-01T10:00:00Z"),
        )
      ).ok,
    ).toBe(true);
  });

  it("saisie console sans date alors qu'un terme existe : « Indiquez la date du nouveau contact »", async () => {
    precedente({ statut: "terminee", recueAt: recue });
    const r = await creerPresentation(saisie({ dateEchange: null }), MAINTENANT);
    expect(r).toEqual({
      ok: false,
      message: MESSAGE_DATE_NOUVEAU_CONTACT,
      refus: "date_nouveau_contact",
    });
  });

  it("aucun terme (première présentation) : sans date, rien ne change", async () => {
    const r = await creerPresentation(saisie({ dateEchange: null }), MAINTENANT);
    expect(r.ok).toBe(true);
  });
});

describe("art. 3.4 bis — confirmée échue", () => {
  it("même règle sur protegeeJusquAt ; le plus TARDIF des termes l'emporte", async () => {
    precedente({
      statut: "confirmee",
      recueAt: new Date("2026-02-01T10:00:00Z"),
      protegeeJusquAt: new Date("2026-08-01T10:00:00Z"),
      valideeAt: new Date("2026-02-10T10:00:00Z"),
    });
    expect((await creerPresentation(saisie({ dateEchange: "2026-08-01" }), MAINTENANT)).ok).toBe(
      false,
    );
    expect((await creerPresentation(saisie({ dateEchange: "2026-08-02" }), MAINTENANT)).ok).toBe(
      true,
    );
  });

  it("deux précédentes : c'est le terme le plus tardif qui gouverne (le plus tardif en PREMIER)", async () => {
    precedente({
      statut: "confirmee",
      recueAt: new Date("2026-02-01T10:00:00Z"),
      protegeeJusquAt: new Date("2026-09-15T10:00:00Z"),
      valideeAt: new Date("2026-02-10T10:00:00Z"),
    });
    precedente({ statut: "terminee", recueAt: new Date("2026-03-01T10:00:00Z") }); // terme ~ 29 avril
    expect((await creerPresentation(saisie({ dateEchange: "2026-09-15" }), MAINTENANT)).ok).toBe(
      false,
    );
    expect((await creerPresentation(saisie({ dateEchange: "2026-09-16" }), MAINTENANT)).ok).toBe(
      true,
    );
  });

  it("terme à 00 h 30 le 2 août à Paris (22 h 30 UTC le 1er) : refus le 2, acceptation le 3", async () => {
    precedente({
      statut: "confirmee",
      recueAt: new Date("2026-02-01T10:00:00Z"),
      protegeeJusquAt: new Date("2026-08-01T22:30:00Z"),
      valideeAt: new Date("2026-02-10T10:00:00Z"),
    });
    expect((await creerPresentation(saisie({ dateEchange: "2026-08-02" }), MAINTENANT)).ok).toBe(
      false,
    );
    expect((await creerPresentation(saisie({ dateEchange: "2026-08-03" }), MAINTENANT)).ok).toBe(
      true,
    );
  });

  it("précédente validée puis passée `terminee` par le balayage : la PROTECTION fait le terme", async () => {
    precedente({
      statut: "terminee",
      recueAt: new Date("2026-02-01T10:00:00Z"),
      protegeeJusquAt: new Date("2026-08-01T10:00:00Z"),
      valideeAt: new Date("2026-02-10T10:00:00Z"),
    });
    expect((await creerPresentation(saisie({ dateEchange: "2026-08-01" }), MAINTENANT)).ok).toBe(
      false,
    );
    expect((await creerPresentation(saisie({ dateEchange: "2026-08-02" }), MAINTENANT)).ok).toBe(
      true,
    );
  });

  it("date de nouveau contact inexistante ou future : traitée comme absente", async () => {
    precedente({ statut: "terminee", recueAt: new Date("2026-03-01T10:00:00Z") });
    for (const d of ["2026-02-30", "2026-11-06"]) {
      const r = await creerPresentation(saisie({ dateEchange: d }), MAINTENANT);
      expect(r).toMatchObject({ ok: false, refus: "date_nouveau_contact" });
    }
  });
});

describe("art. 3.4 bis — ce qui ne change pas", () => {
  const recue = new Date("2026-09-01T10:00:00Z");

  it("autre établissement du même SIREN, hors périmètre : acceptée sans nouveau contact", async () => {
    precedente({ statut: "terminee", recueAt: recue, siret: AUTRE_ETAB });
    const r = await creerPresentation(saisie({ dateEchange: "2026-09-01" }), MAINTENANT);
    expect(r.ok).toBe(true);
  });

  it("apporteur 2.6 sans avenant : comportement d'aujourd'hui (aucun contrôle de terme)", async () => {
    m.signature = { version: "2.6" };
    precedente({ statut: "terminee", recueAt: recue });
    const r = await creerPresentation(saisie({ dateEchange: "2026-09-01" }), MAINTENANT);
    expect(r.ok).toBe(true);
    expect((m.lignes as Ligne[]).length).toBe(1); // pas de réservation : règle d'avant
  });

  it("précédente 2.6 (sans ligne de réservation) chez un apporteur 2.8 : inchangé", async () => {
    precedente({ statut: "terminee", recueAt: recue, avecLigne: false });
    const r = await creerPresentation(saisie({ dateEchange: "2026-09-01" }), MAINTENANT);
    expect(r.ok).toBe(true);
  });

  it("précédente encore en cours : doublon, message de la console", async () => {
    precedente({ statut: "reservee", recueAt: new Date("2026-11-01T10:00:00Z") });
    const r = await creerPresentation(saisie(), MAINTENANT);
    expect(r).toEqual({ ok: false, message: MESSAGE_DOUBLON_CONSOLE, refus: "doublon" });
  });

  it("réservée dont la réservation est échue mais pas encore balayée : le terme s'applique", async () => {
    precedente({ statut: "reservee", recueAt: recue });
    const r = await creerPresentation(saisie({ dateEchange: "2026-10-30" }), MAINTENANT);
    expect(r).toMatchObject({ ok: false, refus: "apres_terme" });
  });
});

describe("anti-abus : les coordonnées de l'apporteur lui-même", () => {
  it("e-mail de l'apporteur (casse et espaces ignorés) : refusé", async () => {
    const r = await creerPresentation(
      saisie({ personneEmail: "  Apporteur@Exemple.FR " }),
      MAINTENANT,
    );
    expect(r).toMatchObject({
      ok: false,
      message: MESSAGE_COORDONNEES_APPORTEUR,
      refus: "coordonnees_apporteur",
    });
    expect(m.pres).toHaveLength(0);
  });

  it("téléphone de l'apporteur sous une autre forme (+33) : refusé", async () => {
    const r = await creerPresentation(
      saisie({ personneTelephone: "+33 6 11 22 33 44" }),
      MAINTENANT,
    );
    expect(r).toMatchObject({ ok: false, refus: "coordonnees_apporteur" });
  });

  it("autres coordonnées : acceptée", async () => {
    expect((await creerPresentation(saisie(), MAINTENANT)).ok).toBe(true);
  });
});

describe("course du double envoi (verrou par SIREN)", () => {
  it("deux creerPresentation en parallèle : UNE seule présentation, l'autre est un doublon", async () => {
    const [a, b] = await Promise.all([
      creerPresentation(saisie(), MAINTENANT),
      creerPresentation(saisie(), MAINTENANT),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(m.pres).toHaveLength(1);
    const refuse = a.ok ? b : a;
    expect(refuse).toMatchObject({ ok: false, refus: "doublon" });
  });

  it("deux redéclarations parallèles après le terme : UNE seule nouvelle réservation", async () => {
    precedente({ statut: "terminee", recueAt: new Date("2026-09-01T10:00:00Z") });
    const rs = await Promise.all([
      creerPresentation(saisie({ dateEchange: "2026-11-02" }), MAINTENANT),
      creerPresentation(saisie({ dateEchange: "2026-11-02" }), MAINTENANT),
    ]);
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect((m.pres as Pres[]).filter((p) => p.statut === "reservee")).toHaveLength(1);
  });
});

describe("structure : le contrôle est sous le verrou", () => {
  it("refusSousVerrou est appelé APRÈS pg_advisory_xact_lock, dans la transaction", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const src = readFileSync(join(__dirname, "..", "presentations.ts"), "utf8");
    const verrou = src.indexOf("pg_advisory_xact_lock");
    const appel = src.indexOf("await refusSousVerrou(");
    const creation = src.indexOf("tx.presentationEntreprise.create");
    expect(verrou).toBeGreaterThan(0);
    expect(appel).toBeGreaterThan(verrou);
    expect(creation).toBeGreaterThan(appel);
  });
});
