// Changement d'avis sur l'issue d'un échange apporteur (audit du 2026-12-07).
//   · B3 : « Non retenu » puis « Retenu » (ou toute issue qui ne clôt pas) remet la fiche en cours ;
//   · B4 : « Non retenu » est REFUSÉ tant qu'un dossier d'apporteur est ouvert (aperçu ET enregistrement) ;
//   · B6 : le dossier ne s'ouvre jamais avant le contrôle de la confirmation.

import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));
vi.mock("@/lib/rgpd-erase", () => ({ ERASED_PLACEHOLDER: "[effacé]" }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));

const db = {
  evenement: null as Record<string, unknown> | null,
  details: {} as Record<string, unknown>,
  /** L'issue déjà enregistrée pour CE rendez-vous (avant le nouvel enregistrement). */
  issueAvant: null as string | null,
};
const upsert = vi.fn();
const preparer = vi.fn();
const envoyer = vi.fn(async () => null);
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: { findUnique: vi.fn(async () => db.evenement) },
    submission: { findUnique: vi.fn(async () => ({ details: db.details })) },
    rendezVousSuivi: {
      upsert: (...a: unknown[]) => upsert(...a),
      findUnique: vi.fn(async () => (db.issueAvant ? { issue: db.issueAvant } : null)),
    },
    activityLog: { create: vi.fn(async () => ({})) },
  },
}));
vi.mock("../issue-apporteur-envoi", () => ({
  trouverFicheDuRendezVous: vi.fn(async () => null),
  preparerIssueApporteur: (...a: unknown[]) => preparer(...a),
  envoyerIssue: (...a: unknown[]) => envoyer(...(a as [])),
}));
const dossier = vi.fn();
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  ouvrirDossierDepuisCandidature: (...a: unknown[]) => dossier(...a),
}));
vi.mock("@/features/apporteurs-reseau/verification", () => ({ envoyerLien: vi.fn() }));
const appliquerTransition = vi.fn();
vi.mock("@/features/admin-submissions/transitions", () => ({
  appliquerTransition: (...a: unknown[]) => appliquerTransition(...a),
}));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: vi.fn(async () => 0),
}));
vi.mock("@/lib/email/templates", () => ({ renderEmailTemplate: vi.fn() }));
vi.mock("@/server/calendly/rattachement-orphelins", () => ({ NOTE_RATTACHEMENT_AUTO: "" }));
vi.mock("@/server/calendly/assurer-fiche-apporteur", () => ({
  assurerFicheApporteur: vi.fn(async () => ({ etat: "deja_rattache", submissionId: "sub_1" })),
}));

import {
  apercuIssueApporteurAction,
  enregistrerIssueApporteurAction,
  ouvrirDossierEtEnvoyerLienAction,
} from "../issue-apporteur-actions";

const INITIAL = { etat: "initial" } as const;
const REFUS = /Un contrat est déjà ouvert pour cette personne/;

function fd(champs: Record<string, string>): FormData {
  const f = new FormData();
  f.set("calendlyEventId", "evt_1");
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}

function prep(details: Record<string, unknown> = {}, envoi: unknown = null) {
  return {
    ok: true,
    evenement: { id: "evt_1", startTime: null, linkedSubmissionId: "sub_1" },
    fiche: { id: "sub_1", contactEmailHash: "h", details },
    lignes: ["sub_1"],
    absencesAnterieures: 0,
    envoi,
    sansEmail: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ user: { id: "adm_1", email: "will@axion-ia.com", role: "admin" } });
  db.evenement = {
    id: "evt_1",
    eventTypeName: "Échange apporteur d'affaires (15 min)",
    typeRendezVous: "apporteur",
    linkedSubmissionId: "sub_1",
  };
  db.details = {};
  db.issueAvant = "non_retenu";
  upsert.mockResolvedValue({});
  appliquerTransition.mockResolvedValue({ ok: true });
  preparer.mockResolvedValue(prep());
  dossier.mockResolvedValue({ ok: false, message: "Aucun dossier." });
});

const OUVERT = { ok: true, apporteurId: "a1", versionLien: 1, email: "x", prenom: "X" };

describe("B3 : « Retenu » après « Non retenu »", () => {
  const SANS_SUITE = { sansSuiteAt: "2026-12-01T10:00:00.000Z" };

  it("🔴 enregistrement avec e-mail : la fiche classée sans suite est remise en cours", async () => {
    preparer.mockResolvedValue(prep(SANS_SUITE));
    const r = await enregistrerIssueApporteurAction(INITIAL, fd({ issue: "retenu" }));
    expect(r.etat).toBe("ok");
    expect(appliquerTransition).toHaveBeenCalledWith("sub_1", "remettre", "adm_1");
  });

  it("🔴 « Noter retenu sans envoyer » : même remise en cours", async () => {
    db.details = SANS_SUITE;
    const r = await enregistrerIssueApporteurAction(INITIAL, fd({ issueSansEmail: "retenu" }));
    expect(r.etat).toBe("ok");
    expect(appliquerTransition).toHaveBeenCalledWith("sub_1", "remettre", "adm_1");
  });

  it("« À revoir » après « Non retenu » la remet aussi en cours", async () => {
    db.details = SANS_SUITE;
    await enregistrerIssueApporteurAction(INITIAL, fd({ issueSansEmail: "a_revoir" }));
    expect(appliquerTransition).toHaveBeenCalledWith("sub_1", "remettre", "adm_1");
  });

  it("🔴 « Absent » sur une fiche « Sans suite » ne la rouvre pas", async () => {
    db.details = SANS_SUITE;
    await enregistrerIssueApporteurAction(INITIAL, fd({ issueSansEmail: "absent" }));
    expect(appliquerTransition).not.toHaveBeenCalled();
  });

  it("🔴 « Sans suite » manuel + « Retenu » sur un autre échange (pas de « Non retenu » ici) : pas rouverte", async () => {
    db.details = SANS_SUITE;
    db.issueAvant = null;
    await enregistrerIssueApporteurAction(INITIAL, fd({ issueSansEmail: "retenu" }));
    expect(appliquerTransition).not.toHaveBeenCalled();
    db.issueAvant = "absent";
    await enregistrerIssueApporteurAction(INITIAL, fd({ issueSansEmail: "retenu" }));
    expect(appliquerTransition).not.toHaveBeenCalled();
  });

  it("« Retenu » sur une fiche « Sans suite » posée ailleurs : le message le dit", async () => {
    db.details = SANS_SUITE;
    db.issueAvant = null;
    const r = await enregistrerIssueApporteurAction(INITIAL, fd({ issueSansEmail: "retenu" }));
    expect(r.etat === "ok" && r.message).toMatch(/reste classée sans suite/);
  });

  it("le message complet : « La fiche reste classée sans suite : remettez-la en cours si besoin. »", async () => {
    db.details = SANS_SUITE;
    db.issueAvant = null;
    const r = await enregistrerIssueApporteurAction(INITIAL, fd({ issueSansEmail: "retenu" }));
    expect(r.etat === "ok" && r.message).toContain(
      "La fiche reste classée sans suite : remettez-la en cours si besoin.",
    );
    expect(appliquerTransition).not.toHaveBeenCalled();
  });

  it("une fiche qui n'est pas « Sans suite » n'est pas touchée", async () => {
    const r = await enregistrerIssueApporteurAction(INITIAL, fd({ issueSansEmail: "retenu" }));
    expect(r.etat).toBe("ok");
    expect(appliquerTransition).not.toHaveBeenCalled();
  });
});

describe("B4 : « Non retenu » refusé si un dossier est ouvert", () => {
  it.each(["dossier_en_cours", "a_completer", "a_verifier", "signe"])(
    "🔴 %s : aperçu refusé",
    async (statut) => {
      dossier.mockResolvedValue({ ...OUVERT, statut });
      const r = await apercuIssueApporteurAction({ calendlyEventId: "evt_1", issue: "non_retenu" });
      expect(r).toMatchObject({ etat: "erreur" });
      expect(r.etat === "erreur" && r.message).toMatch(REFUS);
      expect(dossier).toHaveBeenCalledWith("sub_1", { creer: false });
    },
  );

  it("🔴 enregistrement avec e-mail refusé : rien n'est écrit, rien n'est classé", async () => {
    dossier.mockResolvedValue({ ...OUVERT, statut: "signe" });
    const r = await enregistrerIssueApporteurAction(
      INITIAL,
      fd({ issue: "non_retenu", confirmer: "oui" }),
    );
    expect(r.etat === "erreur" && r.message).toMatch(REFUS);
    expect(upsert).not.toHaveBeenCalled();
    expect(appliquerTransition).not.toHaveBeenCalled();
    expect(envoyer).not.toHaveBeenCalled();
  });

  it("🔴 « sans e-mail » refusé aussi", async () => {
    dossier.mockResolvedValue({ ...OUVERT, statut: "dossier_en_cours" });
    const r = await enregistrerIssueApporteurAction(INITIAL, fd({ issueSansEmail: "non_retenu" }));
    expect(r.etat === "erreur" && r.message).toMatch(REFUS);
    expect(upsert).not.toHaveBeenCalled();
    expect(appliquerTransition).not.toHaveBeenCalled();
  });

  it("un dossier refusé ou résilié ne bloque pas", async () => {
    dossier.mockResolvedValue({ ...OUVERT, statut: "resilie" });
    const r = await enregistrerIssueApporteurAction(INITIAL, fd({ issueSansEmail: "non_retenu" }));
    expect(r.etat).toBe("ok");
  });

  it("🔴 un contrat ouvert entre le contrôle et l'écriture : la fiche n'est PAS classée", async () => {
    dossier
      .mockResolvedValueOnce({ ok: false, message: "Aucun dossier." })
      .mockResolvedValueOnce({ ...OUVERT, statut: "dossier_en_cours" });
    const r = await enregistrerIssueApporteurAction(INITIAL, fd({ issueSansEmail: "non_retenu" }));
    expect(appliquerTransition).not.toHaveBeenCalled();
    expect(r.etat === "ok" && r.message).toMatch(/PAS classée/);
  });

  it("🔴 classement refusé à la dernière seconde : l'e-mail « Non retenu » ne part pas", async () => {
    preparer.mockResolvedValue(
      prep({}, { gabarit: "apporteur-issue-non-retenu", destinataire: "x" }),
    );
    dossier
      .mockResolvedValueOnce({ ok: false, message: "Aucun dossier." })
      .mockResolvedValueOnce({ ok: false, message: "Aucun dossier." })
      .mockResolvedValueOnce({ ...OUVERT, statut: "signe" });
    const r = await enregistrerIssueApporteurAction(
      INITIAL,
      fd({ issue: "non_retenu", confirmer: "oui" }),
    );
    expect(appliquerTransition).not.toHaveBeenCalled();
    expect(envoyer).not.toHaveBeenCalled();
    expect(r.etat === "ok" && r.message).toMatch(/PAS classée/);
  });

  it("sans dossier ouvert, « Non retenu » passe et classe la fiche", async () => {
    const r = await enregistrerIssueApporteurAction(INITIAL, fd({ issueSansEmail: "non_retenu" }));
    expect(r.etat).toBe("ok");
    expect(appliquerTransition).toHaveBeenCalledWith("sub_1", "sans-suite", "adm_1");
  });
});

describe("B6 : la confirmation se contrôle avant d'ouvrir le dossier", () => {
  it("🔴 e-mail prévu sans confirmer=oui : aucune préparation n'ouvre le dossier", async () => {
    preparer.mockResolvedValue(prep({}, { gabarit: "apporteur-issue-retenu" }));
    const r = await enregistrerIssueApporteurAction(INITIAL, fd({ issue: "retenu" }));
    expect(r.etat === "erreur" && r.message).toMatch(/aperçu/);
    for (const appel of preparer.mock.calls) {
      expect(appel[0]).not.toMatchObject({ ouvrirDossier: true });
    }
    expect(upsert).not.toHaveBeenCalled();
  });

  it("confirmé : le dossier s'ouvre à la préparation d'écriture", async () => {
    preparer.mockResolvedValue(prep({}, { gabarit: "apporteur-issue-retenu", destinataire: "x" }));
    await enregistrerIssueApporteurAction(INITIAL, fd({ issue: "retenu", confirmer: "oui" }));
    expect(
      preparer.mock.calls.some((c) => (c[0] as { ouvrirDossier?: boolean }).ouvrirDossier),
    ).toBe(true);
  });
});

describe("B7 : un appel client n'ouvre jamais un contrat", () => {
  it("🔴 « Ouvrir le dossier et envoyer le lien » refuse un rendez-vous qui n'est pas un échange apporteur", async () => {
    db.evenement = {
      id: "evt_1",
      eventTypeName: "Audit client (30 min)",
      typeRendezVous: "audit",
      linkedSubmissionId: "sub_1",
    };
    const r = await ouvrirDossierEtEnvoyerLienAction({ calendlyEventId: "evt_1" });
    expect(r).toMatchObject({ etat: "erreur" });
    expect(r.etat === "erreur" && r.message).toMatch(/pas un échange apporteur/);
    expect(dossier).not.toHaveBeenCalled();
  });
});
