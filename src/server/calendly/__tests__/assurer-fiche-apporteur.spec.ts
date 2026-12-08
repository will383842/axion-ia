// `assurerFicheApporteur` : la fonction commune qui garantit qu'un RDV apporteur a sa fiche
// (PLAN-FICHE-MANQUANTE § 2). Chaque règle du plan a son test.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fauxInterdictions } from "./faux-interdictions";

vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string | null) => v,
  decryptPii: (v: string | null) => v,
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (v: string | null | undefined) =>
    v && v.includes("@") ? `h:${v.trim().toLowerCase()}` : null,
}));
vi.mock("@/lib/rgpd-erase", () => ({ ERASED_PLACEHOLDER: "[effacé]" }));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: vi.fn() }));

const fetchInvitee = vi.fn();
vi.mock("../api", () => ({ fetchCalendlyInvitee: (...a: unknown[]) => fetchInvitee(...a) }));

type Ligne = Record<string, unknown>;
const etat = vi.hoisted(() => ({
  evenements: [] as Record<string, unknown>[],
  submissions: [] as Record<string, unknown>[],
  journal: [] as Record<string, unknown>[],
  ordre: [] as string[],
  fichesNom: [] as Array<{ id: string; nom: string | null; email: string | null }>,
  courseSurLien: false,
  dernierUpdateMany: null as unknown,
}));

vi.mock("../rattachement-apporteur", async () => {
  const reel = await vi
    .importActual<typeof import("../rattachement-apporteur")>("../rattachement-apporteur")
    .catch(() => null);
  return {
    ...(reel ?? {}),
    chargerFichesPourNoms: async () => etat.fichesNom,
    chargerFichesPourNomsAvecPlafond: async () => ({
      fiches: etat.fichesNom,
      plafondAtteint: false,
    }),
    fichesAuNomDans: (
      liste: Array<{ id: string; nom: string | null; email: string | null }>,
      nom: string | null | undefined,
    ) => {
      const mots = (nom ?? "")
        .toLowerCase()
        .split(/\s+/)
        .filter((m) => m.length >= 3);
      if (mots.length < 2) return [];
      return liste
        .filter((f) => mots.every((m) => (f.nom ?? "").toLowerCase().includes(m)))
        .map((f) => f.id);
    },
  };
});

let compteur = 0;
vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: async (..._a: unknown[]) => {
      etat.ordre.push("verrou");
      return 0;
    },
    submission: {
      findMany: async (a: { where: Ligne }) => {
        etat.ordre.push("findMany");
        const h = a.where["contactEmailHash"];
        return etat.submissions
          .filter((s) => s["contactEmailHash"] === h && s["deletedAt"] == null)
          .sort((x, y) => +(y["submittedAt"] as Date) - +(x["submittedAt"] as Date))
          .map((s) => ({ id: s["id"], details: s["details"] }));
      },
      create: async (a: { data: Ligne }) => {
        etat.ordre.push("create");
        const id = `fiche-${++compteur}`;
        etat.submissions.push({ id, deletedAt: null, submittedAt: new Date(), ...a.data });
        return { id };
      },
    },
    calendlyEvent: {
      updateMany: async (a: { where: Ligne; data: Ligne }) => {
        etat.ordre.push("updateMany");
        etat.dernierUpdateMany = a;
        if (etat.courseSurLien) return { count: 0 };
        const e = etat.evenements.find((x) => x["id"] === a.where["id"]);
        if (!e || e["linkedSubmissionId"] || e["linkedJobApplicationId"]) return { count: 0 };
        Object.assign(e, a.data);
        return { count: 1 };
      },
    },
    activityLog: {
      create: async (a: { data: Ligne }) => {
        etat.journal.push(a.data);
        return {};
      },
    },
  };
  return {
    prisma: {
      calendlyEvent: {
        findUnique: async (a: { where: { id: string } }) =>
          etat.evenements.find((e) => e["id"] === a.where.id) ?? null,
        findMany: async () => etat.evenements,
      },
      submission: tx.submission,
      interdictionReservation: { findFirst: (a: never) => fauxInterdictions.findFirst(a) },
      $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => {
        const sub = etat.submissions.map((s) => ({ ...s }));
        const ev = etat.evenements.map((e) => ({ ...e }));
        const jr = [...etat.journal];
        try {
          return await fn(tx);
        } catch (e) {
          etat.submissions.splice(0, etat.submissions.length, ...sub);
          etat.evenements.splice(0, etat.evenements.length, ...ev);
          etat.journal.splice(0, etat.journal.length, ...jr);
          throw e;
        }
      },
    },
  };
});

const DETAILS_APPORTEUR = { unifiedType: "recrutement", subType: "candidature-commerciale" };

function rdv(extra: Ligne = {}): Ligne {
  return {
    id: "rdv-1",
    status: "scheduled",
    eventTypeName: "Échange apporteur d'affaires",
    typeRendezVous: "apporteur",
    linkedSubmissionId: null,
    linkedJobApplicationId: null,
    inviteeName: "ANDELE",
    inviteeEmail: "forge@exemple.fr",
    inviteePhone: null,
    inviteeUri: "https://api.calendly.com/scheduled_events/x/invitees/y",
    eventUri: "https://api.calendly.com/scheduled_events/x",
    rawPayload: { invitee: { email: " Fambisconsulting@Gmail.com ", name: "ANDELE" } },
    ...extra,
  };
}

function fiche(id: string, hash: string, extra: Ligne = {}): Ligne {
  return {
    id,
    contactEmailHash: hash,
    deletedAt: null,
    submittedAt: new Date("2026-01-01"),
    details: DETAILS_APPORTEUR,
    ...extra,
  };
}

import { assurerFicheApporteur } from "../assurer-fiche-apporteur";

beforeEach(() => {
  fauxInterdictions.reinitialiser();
  fauxInterdictions.inserer("adresse-interdite-test@example.com");
  etat.evenements = [];
  etat.submissions = [];
  etat.journal = [];
  etat.ordre = [];
  etat.fichesNom = [];
  etat.courseSurLien = false;
  etat.dernierUpdateMany = null;
  compteur = 0;
  fetchInvitee.mockReset();
});

describe("assurerFicheApporteur — création", () => {
  it("nom en UN mot, aucune fiche : crée, rattache, marque nomAVerifier, aucun e-mail", async () => {
    etat.evenements = [rdv()];
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(r.etat).toBe("cree");
    expect(etat.submissions).toHaveLength(1);
    const d = etat.submissions[0]!["details"] as Record<string, unknown>;
    expect(d["nomAVerifier"]).toBe(true);
    expect(d["origine"]).toBe("rendez-vous-apporteur");
    expect(d["creationAutomatique"]).toBeUndefined();
    expect(d["vsl"]).toBeUndefined();
    expect(etat.evenements[0]!["linkedSubmissionId"]).toBe(etat.submissions[0]!["id"]);
    expect(etat.journal).toHaveLength(1);
    expect(etat.journal[0]!["action"]).toBe("rendez_vous.fiche_assuree");
  });

  it("adresse en MAJUSCULES / espaces : même empreinte, rattache la fiche existante", async () => {
    etat.evenements = [rdv()];
    etat.submissions = [fiche("f1", "h:fambisconsulting@gmail.com")];
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(r).toEqual({ etat: "rattache", submissionId: "f1", critere: "email" });
    expect(etat.submissions).toHaveLength(1);
  });

  it("2 fiches à l'adresse : la plus récente non supprimée ; une supprimée plus récente est ignorée", async () => {
    etat.evenements = [rdv()];
    etat.submissions = [
      fiche("ancienne", "h:fambisconsulting@gmail.com", { submittedAt: new Date("2026-01-01") }),
      fiche("recente", "h:fambisconsulting@gmail.com", { submittedAt: new Date("2026-03-01") }),
      fiche("supprimee", "h:fambisconsulting@gmail.com", {
        submittedAt: new Date("2026-05-01"),
        deletedAt: new Date(),
      }),
    ];
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(r).toMatchObject({ etat: "rattache", submissionId: "recente" });
  });

  it("seulement des fiches suspectes : fiche_suspecte_a_verifier, rien d'écrit", async () => {
    etat.evenements = [rdv()];
    etat.submissions = [
      fiche("robot", "h:fambisconsulting@gmail.com", {
        details: { ...DETAILS_APPORTEUR, vsl: { suspect: true } },
      }),
    ];
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(r).toEqual({ etat: "ignore", motif: "fiche_suspecte_a_verifier" });
    expect(etat.submissions).toHaveLength(1);
    expect(etat.journal).toHaveLength(0);
  });
});

describe("assurerFicheApporteur — nom (adresse relais)", () => {
  const nomComplet = { rawPayload: { invitee: { email: "a@b.fr", name: "Marie Dupont" } } };

  it("1 fiche au nom : rattache par nom", async () => {
    etat.evenements = [rdv(nomComplet)];
    etat.fichesNom = [{ id: "fn1", nom: "Marie Dupont", email: "relais@indeedemail.com" }];
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(r).toEqual({ etat: "rattache", submissionId: "fn1", critere: "nom" });
  });

  it("2 homonymes : homonymes_a_verifier ; avec forcerSiHomonymes : crée", async () => {
    etat.evenements = [rdv(nomComplet)];
    etat.fichesNom = [
      { id: "fn1", nom: "Marie Dupont", email: "r1@indeedemail.com" },
      { id: "fn2", nom: "Marie Dupont", email: "r2@indeedemail.com" },
    ];
    expect(await assurerFicheApporteur("rdv-1", { source: "rattrapage" })).toEqual({
      etat: "ignore",
      motif: "homonymes_a_verifier",
    });
    const r = await assurerFicheApporteur("rdv-1", { source: "console", forcerSiHomonymes: true });
    expect(r.etat).toBe("cree");
  });
});

describe("assurerFicheApporteur — gardes", () => {
  it("déjà rattaché (même à une fiche non apporteur) : deja_rattache, aucune écriture", async () => {
    etat.evenements = [rdv({ linkedSubmissionId: "client-1" })];
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(r).toEqual({ etat: "deja_rattache", submissionId: "client-1" });
    expect(etat.journal).toHaveLength(0);
    expect(etat.ordre).toEqual([]);
  });

  it.each([
    ["lié à une candidature", { linkedJobApplicationId: "cand-1" }, "lie_a_une_candidature"],
    ["annulé", { status: "canceled" }, "annule"],
    ["effacé RGPD", { inviteeName: "[effacé]" }, "efface_rgpd"],
    [
      "pas apporteur",
      { eventTypeName: "Diagnostic IA", typeRendezVous: "diagnostic" },
      "pas_apporteur",
    ],
    [
      "détaché à la main",
      { rawPayload: { invitee: { email: "a@b.fr" }, _detacheALaMain: { par: "adm" } } },
      "detache_a_la_main",
    ],
  ])("%s : ignoré", async (_n, extra, motif) => {
    etat.evenements = [rdv(extra as Ligne)];
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(r).toEqual({ etat: "ignore", motif });
    expect(etat.submissions).toHaveLength(0);
  });

  it("introuvable", async () => {
    expect(await assurerFicheApporteur("nope", { source: "rattrapage" })).toEqual({
      etat: "ignore",
      motif: "introuvable",
    });
  });

  it("_detacheALaMain + source console : l'humain reprend la main, traité", async () => {
    etat.evenements = [
      rdv({ rawPayload: { invitee: { email: "a@b.fr" }, _detacheALaMain: { par: "adm" } } }),
    ];
    const r = await assurerFicheApporteur("rdv-1", { source: "console" });
    expect(r.etat).toBe("cree");
  });
});

describe("assurerFicheApporteur — adresse", () => {
  const sansAdresse = { rawPayload: { invitee: {} }, inviteeEmail: "forge@exemple.fr" };

  it("colonne falsifiée, rien de confirmé, pas de relecture : adresse_non_confirmee", async () => {
    etat.evenements = [rdv(sansAdresse)];
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(r).toEqual({ etat: "ignore", motif: "adresse_non_confirmee" });
    expect(fetchInvitee).not.toHaveBeenCalled();
    expect(etat.submissions).toHaveLength(0);
  });

  it("charge capturée par la route publique (_ipHash) jamais rafraîchie : l'adresse n'est PAS confirmée", async () => {
    etat.evenements = [
      rdv({
        rawPayload: { _ipHash: "x", invitee: { email: "victime@exemple.fr", name: "Vic Time" } },
      }),
    ];
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(r).toEqual({ etat: "ignore", motif: "adresse_non_confirmee" });
    expect(etat.submissions).toHaveLength(0);
  });

  it("la même charge, rafraîchie par l'API (_refreshedAt) : confirmée", async () => {
    etat.evenements = [
      rdv({
        rawPayload: {
          _ipHash: "x",
          _refreshedAt: "2026-12-07T10:00:00Z",
          invitee: { email: "vrai@exemple.fr", name: "Vrai Nom" },
        },
      }),
    ];
    expect((await assurerFicheApporteur("rdv-1", { source: "rattrapage" })).etat).toBe("cree");
  });

  it("🔴 réservation bloquée : created_at de l'API antérieur à l'interdiction, capture postérieure → fiche gardée", async () => {
    etat.evenements = [
      rdv({
        capturedAt: new Date("2026-12-08T10:00:00Z"),
        rawPayload: {
          _refreshedAt: "2026-12-08T10:00:00Z",
          invitee: {
            email: "adresse-interdite-test@example.com",
            name: "Vrai Nom",
            created_at: "2026-11-01T10:00:00Z",
          },
        },
      }),
    ];
    expect((await assurerFicheApporteur("rdv-1", { source: "rattrapage" })).etat).toBe("cree");
  });

  it("témoin : même adresse, réservation postérieure à l'interdiction → aucune fiche", async () => {
    etat.evenements = [
      rdv({
        capturedAt: new Date("2026-12-08T10:00:00Z"),
        rawPayload: {
          _refreshedAt: "2026-12-08T10:00:00Z",
          invitee: {
            email: "adresse-interdite-test@example.com",
            name: "Vrai Nom",
            created_at: "2026-12-08T09:00:00Z",
          },
        },
      }),
    ];
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(r).toEqual({ etat: "ignore", motif: "annule" });
    expect(etat.submissions).toHaveLength(0);
  });

  it("avec relireCalendly : lit l'API et utilise l'adresse confirmée", async () => {
    etat.evenements = [rdv(sansAdresse)];
    fetchInvitee.mockResolvedValue({
      ok: true,
      data: {
        inviteeEmail: "Vrai@Exemple.fr",
        inviteeName: "ANDELE",
        inviteePhone: null,
        calendlyStatus: "active",
      },
    });
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage", relireCalendly: true });
    expect(r.etat).toBe("cree");
    expect(fetchInvitee).toHaveBeenCalledTimes(1);
    expect(etat.submissions[0]!["contactEmailHash"]).toBe("h:vrai@exemple.fr");
  });

  it("relecture : invité annulé côté Calendly → annule", async () => {
    etat.evenements = [rdv(sansAdresse)];
    fetchInvitee.mockResolvedValue({
      ok: true,
      data: { inviteeEmail: "v@e.fr", inviteeName: "X", calendlyStatus: "canceled" },
    });
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage", relireCalendly: true });
    expect(r).toEqual({ etat: "ignore", motif: "annule" });
  });

  it("adresseSaisieParAdmin : la colonne vaut confirmation", async () => {
    etat.evenements = [rdv({ ...sansAdresse, inviteeEmail: "Saisie@Exemple.fr " })];
    const r = await assurerFicheApporteur("rdv-1", {
      source: "console",
      adresseSaisieParAdmin: true,
    });
    expect(r.etat).toBe("cree");
    expect(etat.submissions[0]!["contactEmailHash"]).toBe("h:saisie@exemple.fr");
  });
});

describe("assurerFicheApporteur — verrou, course, idempotence, essai", () => {
  it("le verrou par empreinte est pris AVANT la lecture des fiches", async () => {
    etat.evenements = [rdv()];
    await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(etat.ordre.indexOf("verrou")).toBeGreaterThanOrEqual(0);
    expect(etat.ordre.indexOf("verrou")).toBeLessThan(etat.ordre.indexOf("findMany"));
  });

  it("course : le lien est déjà posé ailleurs → transaction annulée, aucune fiche créée", async () => {
    etat.evenements = [rdv()];
    etat.courseSurLien = true;
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(r).toEqual({ etat: "ignore", motif: "rattache_entre_temps" });
    expect(etat.submissions).toHaveLength(0);
    expect(etat.journal).toHaveLength(0);
  });

  it("n'écrit QUE sur une ligne rattachée à rien — la condition est dans l'écriture", async () => {
    etat.evenements = [rdv()];
    etat.submissions = [fiche("f1", "h:fambisconsulting@gmail.com")];
    await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(etat.dernierUpdateMany).toEqual({
      where: { id: "rdv-1", linkedSubmissionId: null, linkedJobApplicationId: null },
      data: { linkedSubmissionId: "f1" },
    });
  });

  it("une demande client (recrutement sans le sous-type) n'est jamais une fiche apporteur", async () => {
    etat.evenements = [rdv()];
    etat.submissions = [
      fiche("client", "h:fambisconsulting@gmail.com", { details: { unifiedType: "recrutement" } }),
    ];
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(r.etat).toBe("cree");
    expect(etat.dernierUpdateMany).toMatchObject({ data: { linkedSubmissionId: "fiche-1" } });
  });

  it("idempotence : deux appels → une fiche, un journal", async () => {
    etat.evenements = [rdv()];
    await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    const r2 = await assurerFicheApporteur("rdv-1", { source: "rattrapage" });
    expect(r2.etat).toBe("deja_rattache");
    expect(etat.submissions).toHaveLength(1);
    expect(etat.journal).toHaveLength(1);
  });

  it("essai : même décision, aucune écriture, aucun verrou", async () => {
    etat.evenements = [rdv()];
    const r = await assurerFicheApporteur("rdv-1", { source: "rattrapage", essai: true });
    expect(r).toEqual({ etat: "cree", submissionId: "(a-creer)" });
    expect(etat.submissions).toHaveLength(0);
    expect(etat.journal).toHaveLength(0);
    expect(etat.ordre).not.toContain("create");
    expect(etat.ordre).not.toContain("updateMany");
    expect(etat.evenements[0]!["linkedSubmissionId"]).toBeNull();
  });

  it("creer:false et aucune fiche : sans_fiche, rien d'écrit", async () => {
    etat.evenements = [rdv()];
    const r = await assurerFicheApporteur("rdv-1", {
      source: "issue",
      essai: true,
      creer: false,
    });
    expect(r).toEqual({ etat: "sans_fiche" });
    expect(etat.submissions).toHaveLength(0);
  });
});

// ── Audit PR 3285 (2026-12-07) ─────────────────────────────────────────────

describe("audit — prénom et nom séparés dans la charge confirmée", () => {
  it("`first_name` + `last_name` sans `name` : la fiche porte le nom complet, comparable", async () => {
    etat.evenements = [
      rdv({
        rawPayload: {
          invitee: { email: "a@b.fr", name: null, first_name: "Marie", last_name: "Dupont" },
        },
      }),
    ];
    etat.fichesNom = [{ id: "fn1", nom: "Marie Dupont", email: "relais@indeedemail.com" }];
    // Le nom complet se compare : la fiche au nom est trouvée (adresse relais).
    expect(await assurerFicheApporteur("rdv-1", { source: "rattrapage" })).toEqual({
      etat: "rattache",
      submissionId: "fn1",
      critere: "nom",
    });
  });

  it("création : `contactName` = prénom + nom, pas de « nom à vérifier »", async () => {
    etat.evenements = [
      rdv({
        rawPayload: { invitee: { email: "a@b.fr", first_name: "Andele", last_name: "Fambi" } },
      }),
    ];
    expect((await assurerFicheApporteur("rdv-1", { source: "rattrapage" })).etat).toBe("cree");
    expect(etat.submissions[0]!["contactName"]).toBe("Andele Fambi");
    const d = etat.submissions[0]!["details"] as Record<string, unknown>;
    expect(d["nomAVerifier"]).toBeUndefined();
  });
});

describe("audit — liste des fiches au nom tronquée (plafond de lecture)", () => {
  const nomComplet = { rawPayload: { invitee: { email: "a@b.fr", name: "Marie Dupont" } } };

  it("plafond atteint : UNE fiche au nom ne prouve pas l'unicité → à vérifier, rien d'écrit", async () => {
    etat.evenements = [rdv(nomComplet)];
    etat.fichesNom = [{ id: "fn1", nom: "Marie Dupont", email: "relais@indeedemail.com" }];
    const r = await assurerFicheApporteur("rdv-1", {
      source: "rattrapage",
      fichesPourNoms: etat.fichesNom,
      plafondNomsAtteint: true,
    });
    expect(r).toEqual({ etat: "ignore", motif: "homonymes_a_verifier" });
    expect(etat.submissions).toHaveLength(0);
    expect(etat.journal).toHaveLength(0);
  });

  it("plafond atteint, mais un humain force (console) : la création passe", async () => {
    etat.evenements = [rdv(nomComplet)];
    etat.fichesNom = [{ id: "fn1", nom: "Marie Dupont", email: "relais@indeedemail.com" }];
    const r = await assurerFicheApporteur("rdv-1", {
      source: "console",
      fichesPourNoms: etat.fichesNom,
      plafondNomsAtteint: true,
      forcerSiHomonymes: true,
    });
    expect(r.etat).toBe("cree");
  });
});
