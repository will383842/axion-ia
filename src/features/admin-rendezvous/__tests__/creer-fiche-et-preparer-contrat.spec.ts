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
    apporteurReseau: { findUnique: vi.fn(async () => null) },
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
vi.mock("@/server/calendly/fiche-rendez-vous-apporteur", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/calendly/fiche-rendez-vous-apporteur")>()),
  creerFicheDepuisRendezVous: (...a: unknown[]) => creer(...a),
}));
const invite = vi.fn();
vi.mock("@/server/calendly/api", () => ({
  fetchCalendlyInvitee: (...a: unknown[]) => invite(...a),
}));
const rattacher = vi.fn();
vi.mock("@/server/calendly/rattachement-orphelins", () => ({
  NOTE_RATTACHEMENT_AUTO: " note",
  rattacherRendezVousOrphelin: (...a: unknown[]) => rattacher(...a),
}));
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
  creer.mockResolvedValue({ cree: true, submissionId: "sub_new" });
  rattacher.mockResolvedValue({ ficheId: null, rattache: false });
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
      expect.objectContaining({
        email: "lea@x.fr",
        nom: "Léa Calendly",
        telephone: "0600000000",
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

  it("fiche existante unique à la même adresse : rattache, pas de doublon", async () => {
    creer.mockResolvedValue({ cree: false, motif: "fiche_existante", submissionId: "sub_9" });
    rattacher.mockResolvedValue({ ficheId: "sub_9", rattache: true });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(creer).toHaveBeenCalledTimes(1);
    expect(rattacher).toHaveBeenCalledWith("evt_1", expect.anything());
    expect(r).toEqual({ ...APERCU, ficheCreee: false });
    aucunEmail();
  });

  it("plusieurs fiches (rattachement impossible) : refus, renvoi vers « Même adresse e-mail »", async () => {
    creer.mockResolvedValue({ cree: false, motif: "fiche_existante" });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r.etat).toBe("erreur");
    expect(r).toMatchObject({ ficheCreee: false });
    expect((r as { message: string }).message).toContain("Même adresse e-mail");
    expect((r as { message: string }).message).toContain("rattachement impossible");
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
    creer.mockResolvedValue({ cree: false, motif: "annule" });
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

  it("rattaché entre-temps après création : refus, ficheCreee vrai, dit où", async () => {
    creer.mockResolvedValue({ cree: false, motif: "rattache_entre_temps", submissionId: "sub_n" });
    const r = await creerFicheEtPreparerContratAction({ calendlyEventId: "evt_1" });
    expect(r).toMatchObject({ etat: "erreur", ficheCreee: true });
    expect((r as { message: string }).message).toContain("Fiche créée");
    expect(apercu).not.toHaveBeenCalled();
  });

  it("🔴 rattaché entre-temps après création : la page et le compteur sont rafraîchis", async () => {
    creer.mockResolvedValue({ cree: false, motif: "rattache_entre_temps", submissionId: "sub_n" });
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
