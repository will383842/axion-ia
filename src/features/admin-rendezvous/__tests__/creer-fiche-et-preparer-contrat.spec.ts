// « Créer la fiche et préparer le contrat » : un seul geste, aucun e-mail, aucun doublon.

import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));
vi.mock("@/lib/rgpd-erase", () => ({ ERASED_PLACEHOLDER: "[effacé]" }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));

const db = vi.hoisted(() => ({ rdv: null as Record<string, unknown> | null }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: { findUnique: vi.fn(async () => db.rdv) },
    apporteurReseau: { findUnique: vi.fn(async () => null), findMany: vi.fn(async () => []) },
    activityLog: { create: vi.fn(async () => ({})) },
  },
}));
vi.mock("../issue-apporteur-envoi", () => ({
  preparerIssueApporteur: vi.fn(),
  envoyerIssue: vi.fn(),
}));
vi.mock("@/features/admin-submissions/transitions", () => ({ appliquerTransition: vi.fn() }));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  ouvrirDossierDepuisCandidature: vi.fn(),
}));
const envoyerLien = vi.fn();
vi.mock("@/features/apporteurs-reseau/verification", () => ({
  envoyerLien: (...a: unknown[]) => envoyerLien(...a),
}));
const enqueueEmail = vi.fn();
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: (...a: unknown[]) => enqueueEmail(...a) }));

const creer = vi.fn();
vi.mock("@/server/calendly/assurer-fiche-apporteur", () => ({
  assurerFicheApporteur: (...a: unknown[]) => creer(...a),
}));
const invite = vi.fn();
vi.mock("@/server/calendly/api", () => ({
  fetchCalendlyInvitee: (...a: unknown[]) => invite(...a),
}));
vi.mock("@/server/calendly/rattachement-orphelins", () => ({ NOTE_RATTACHEMENT_AUTO: " note" }));
const apercu = vi.fn();
vi.mock("../apercu-contrat-apporteur", () => ({
  apercuContratApporteurAction: (...a: unknown[]) => apercu(...a),
}));

import { revalidatePath, updateTag } from "next/cache";

import { creerFicheEtPreparerContratAction } from "../issue-apporteur-actions";

const APERCU = { etat: "apercu", sujet: "S", destinataire: "l***@x.fr", apercu: {} };

function rdvLibre(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "evt_1",
    eventTypeName: "Échange apporteur",
    typeRendezVous: "apporteur",
    linkedSubmissionId: null,
    linkedJobApplicationId: null,
    status: "scheduled",
    inviteeUri: "https://api.calendly.com/scheduled_events/e/invitees/i",
    eventUri: "https://api.calendly.com/scheduled_events/e",
    rawPayload: { invitee: { email: "lea@x.fr" } },
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  db.rdv = rdvLibre();
  auth.mockResolvedValue({ user: { id: "u_1", email: "a@axion-ia.com", role: "admin" } });
  invite.mockResolvedValue({
    ok: true,
    data: { inviteeEmail: "Lea@x.fr", inviteeName: "Léa Calendly", inviteePhone: "0600000000" },
  });
  creer.mockResolvedValue({ etat: "cree", submissionId: "sub_new" });
  apercu.mockResolvedValue(APERCU);
});

function aucunEmail(): void {
  expect(envoyerLien).not.toHaveBeenCalled();
  expect(enqueueEmail).not.toHaveBeenCalled();
}

describe("creerFicheEtPreparerContratAction", () => {
  it("rendez-vous libre : crée la fiche, rend l'aperçu, n'envoie rien", async () => {
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(creer).toHaveBeenCalledTimes(1);
    // Les valeurs CONFIRMÉES par Calendly créent la fiche, pas les colonnes.
    expect(creer).toHaveBeenCalledWith(
      "evt_1",
      expect.objectContaining({
        source: "console",
        forcerSiHomonymes: true,
        confirme: expect.objectContaining({
          email: "lea@x.fr",
          nom: "Léa Calendly",
          telephone: "0600000000",
        }),
      }),
    );
    expect(r).toEqual({ ...APERCU, ficheCreee: true });
    aucunEmail();
  });

  it("déjà rattaché : ne crée rien, rend l'aperçu", async () => {
    db.rdv = rdvLibre({ linkedSubmissionId: "sub_1" });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(creer).not.toHaveBeenCalled();
    expect(r).toEqual({ ...APERCU, ficheCreee: false });
    aucunEmail();
  });

  it("fiche existante à la même adresse : rattachée, pas de doublon, pas de « fiche créée »", async () => {
    creer.mockResolvedValue({ etat: "rattache", submissionId: "sub_9", critere: "email" });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(creer).toHaveBeenCalledTimes(1);
    expect(r).toEqual({ ...APERCU, ficheCreee: false });
    aucunEmail();
  });

  it("seulement une fiche suspecte (robot) à l'adresse : refus, un humain tranche", async () => {
    creer.mockResolvedValue({ etat: "ignore", motif: "fiche_suspecte_a_verifier" });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r.etat).toBe("erreur");
    expect(r).toMatchObject({ ficheCreee: false });
    expect((r as { message: string }).message).toContain("suspecte");
    expect(apercu).not.toHaveBeenCalled();
    aucunEmail();
  });

  it("adresse non confirmée : refus, aucune fiche", async () => {
    db.rdv = rdvLibre({ rawPayload: {} });
    // (Calendly répond, mais la charge brute ne porte pas d'adresse)
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r.etat).toBe("erreur");
    expect(creer).not.toHaveBeenCalled();
    aucunEmail();
  });

  it("rendez-vous annulé : refus", async () => {
    creer.mockResolvedValue({ etat: "ignore", motif: "annule" });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r.etat).toBe("erreur");
    expect(apercu).not.toHaveBeenCalled();
    aucunEmail();
  });

  it("pas un échange apporteur : refus, aucune fiche", async () => {
    db.rdv = rdvLibre({ eventTypeName: "Audit client", typeRendezVous: "audit" });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r.etat).toBe("erreur");
    expect(creer).not.toHaveBeenCalled();
  });

  it("sans session : refus", async () => {
    auth.mockResolvedValue(null);
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r.etat).toBe("erreur");
    expect(creer).not.toHaveBeenCalled();
  });

  it("sans le droit (rôle éditeur) : refus, aucune fiche", async () => {
    auth.mockResolvedValue({ user: { id: "u_2", role: "editor" } });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r.etat).toBe("erreur");
    expect(creer).not.toHaveBeenCalled();
    aucunEmail();
  });

  it("aperçu en erreur après création : dit que la fiche est créée", async () => {
    apercu.mockResolvedValue({ etat: "erreur", message: "Dossier refusé" });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r).toEqual({ etat: "erreur", message: "Dossier refusé", ficheCreee: true });
  });

  it("adresse falsifiée (charge brute = A, Calendly = B) : refus, aucune fiche", async () => {
    db.rdv = rdvLibre({ rawPayload: { invitee: { email: "victime@x.fr" } } });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r.etat).toBe("erreur");
    expect((r as { message: string }).message).toContain("non confirmée par Calendly");
    expect(creer).not.toHaveBeenCalled();
    aucunEmail();
  });

  it("Calendly injoignable : refus, aucune fiche", async () => {
    invite.mockResolvedValue({ ok: false, reason: "network_error" });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r.etat).toBe("erreur");
    expect(creer).not.toHaveBeenCalled();
  });

  it("rendez-vous lié à une candidature : refus, aucune fiche", async () => {
    db.rdv = rdvLibre({ linkedJobApplicationId: "job_1" });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r.etat).toBe("erreur");
    expect((r as { message: string }).message).toContain("candidature");
    expect(creer).not.toHaveBeenCalled();
    expect(apercu).not.toHaveBeenCalled();
  });

  it("annulé mais déjà rattaché : refus, pas d'aperçu", async () => {
    db.rdv = rdvLibre({ status: "canceled", linkedSubmissionId: "sub_1" });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r.etat).toBe("erreur");
    expect((r as { message: string }).message).toContain("annulé");
    expect(apercu).not.toHaveBeenCalled();
  });

  it("rattaché entre-temps : la création est annulée avec la transaction, refus, ficheCreee faux", async () => {
    creer.mockResolvedValue({ etat: "ignore", motif: "rattache_entre_temps" });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r).toMatchObject({ etat: "erreur", ficheCreee: false });
    expect((r as { message: string }).message).toContain("rattaché entre-temps");
    expect(apercu).not.toHaveBeenCalled();
  });

  it("🔴 rattaché entre-temps : la page et le compteur sont rafraîchis", async () => {
    creer.mockResolvedValue({ etat: "ignore", motif: "rattache_entre_temps" });
    await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(revalidatePath).toHaveBeenCalledTimes(3);
    expect(updateTag).toHaveBeenCalledTimes(1);
  });

  it("🔴 annulé chez Calendly (réponse fraîche) alors que la base le croit actif : refus, aucune fiche", async () => {
    invite.mockResolvedValue({
      ok: true,
      data: {
        inviteeEmail: "Lea@x.fr",
        inviteeName: "Léa",
        inviteePhone: null,
        calendlyStatus: "canceled",
      },
    });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r).toMatchObject({ etat: "erreur", ficheCreee: false });
    expect((r as { message: string }).message).toContain("annulé");
    expect(creer).not.toHaveBeenCalled();
    expect(apercu).not.toHaveBeenCalled();
  });
});
