// L'e-mail « votre prime est validée » : éteint = rien ; un seul envoi par commission ; avec ou sans facture
// à écrire ; jamais une date quand elle n'est pas sûre.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderEmailTemplate } from "@/lib/email/templates";

const m = vi.hoisted(() => ({
  commission: vi.fn(),
  dejaEnvoye: vi.fn(),
  envoyer: vi.fn(),
  attendues: vi.fn(),
  regime: vi.fn(),
  contrat: vi.fn(),
  primes: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { commissionApporteur: { findUnique: m.commission } } }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({
    raisonSociale: "Société Essai",
    adresseSiege: "1 rue de l'Essai, 75000 Paris",
    siren: "000000000",
    siret: "00000000000000",
    email: "factures@exemple.test",
    tvaIntracom: null,
  }),
}));
vi.mock("../commissions", () => ({ dejaEnvoye: m.dejaEnvoye }));
vi.mock("../envois", () => ({ envoyer: m.envoyer }));
vi.mock("../facture-recue", () => ({ lirePrimesAttendues: m.attendues }));
vi.mock("../tva-pieces", () => ({ regimeApplicableAu: m.regime }));
vi.mock("../echeance-contrat", () => ({ echeanceContratPiece: m.contrat }));
vi.mock("../echeance-prime", () => ({ echeancesPrimes: m.primes }));
vi.mock("../reponse-presentation", () => ({
  dateLongue: (d: Date) => d.toISOString().slice(0, 10),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { annoncerPrimeValidee } from "../prime-validee-annonce";

const E = {
  commissionId: "c1",
  titre: "Janvier 2027",
  complement: false,
  sansAvenant: true,
  maintenant: new Date("2027-02-01T10:00:00Z"),
};
const ligne = (statut = "due") => ({
  apporteurId: "a1",
  factureId: "f1",
  statut,
  montantCents: 100_000,
  autofactureAttenteMotif: null,
  apporteur: { prenom: "Claire", nom: "Essai", email: "claire@exemple.test" },
});
const charge = () => m.envoyer.mock.calls[0]![0].payload as Record<string, unknown>;
const texte = async () =>
  (await renderEmailTemplate("apporteur-prime-validee", "fr", charge())).text.replace(/\s+/g, " ");

describe("e-mail « prime validée »", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("APPORTEURS_EMAIL_PRIME_VALIDEE_ENABLED", "true");
    m.commission.mockResolvedValue(ligne());
    m.dejaEnvoye.mockResolvedValue(false);
    m.envoyer.mockResolvedValue("envoye");
    m.attendues.mockResolvedValue([]);
    m.regime.mockResolvedValue({ regimeTva: "franchise_293b" });
    m.contrat.mockResolvedValue(new Date("2027-03-10T12:00:00Z"));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("éteint : aucune lecture, aucun envoi", async () => {
    vi.stubEnv("APPORTEURS_EMAIL_PRIME_VALIDEE_ENABLED", "");
    expect(await annoncerPrimeValidee(E)).toBe(false);
    expect(m.commission).not.toHaveBeenCalled();
    expect(m.envoyer).not.toHaveBeenCalled();
  });

  it("déjà envoyé : rien de plus", async () => {
    m.dejaEnvoye.mockResolvedValue(true);
    expect(await annoncerPrimeValidee(E)).toBe(false);
    expect(m.envoyer).not.toHaveBeenCalled();
  });

  it("facture à écrire : montant, adresse, mentions, date du règlement", async () => {
    m.attendues.mockResolvedValue([{ datePromise: "2027-04-09", atteintLe: "2027-01-28" }]);
    await annoncerPrimeValidee(E);
    expect(m.envoyer.mock.calls[0]![0]).toMatchObject({
      jobId: "apporteur-prime-validee-c1",
      destinataire: "claire@exemple.test",
    });
    const t = await texte();
    expect(t).toContain("factures@exemple.test");
    expect(t).toContain(
      "au plus tard le 2027-04-09 si nous la recevons au plus tard le 2027-04-02",
    );
    expect(t).toContain("article 293 B");
    expect(t).toContain("Prime du challenge Janvier 2027");
    expect(t).not.toContain("rien à faire");
  });

  it("facture à écrire, régime de TVA inconnu : aucune mention inventée", async () => {
    m.attendues.mockResolvedValue([{ datePromise: null, atteintLe: null }]);
    m.regime.mockResolvedValue({ regimeTva: null });
    await annoncerPrimeValidee(E);
    const t = await texte();
    expect(t).toContain("dans les 30 jours qui suivent sa réception");
    expect(t).toContain("répondez à cet e-mail");
    expect(t).not.toContain("293 B");
  });

  it("facture établie par nous : rien à faire, la date d'une facture établie le jour même", async () => {
    await annoncerPrimeValidee(E);
    expect(m.contrat.mock.calls[0]![2]).toEqual(E.maintenant);
    const t = await texte();
    expect(t).toContain("Vous n'avez rien à faire");
    expect(t).toContain("au plus tard le 2027-03-10");
  });

  it("date promise déjà passée : aucune date dite, la facture la porte", async () => {
    m.contrat.mockResolvedValue(new Date("2027-02-01T12:00:00Z"));
    await annoncerPrimeValidee(E);
    const t = await texte();
    expect(t).toContain("au plus tard à la date écrite sur cette facture");
    expect(t).not.toContain("au plus tard le");
  });

  it("pièces manquantes : aucune date, et jamais « rien à faire »", async () => {
    m.commission.mockResolvedValue(ligne("en_attente_vigilance"));
    await annoncerPrimeValidee(E);
    const t = await texte();
    expect(t).toContain("Des pièces nous manquent encore");
    expect(t).not.toContain("rien à faire");
    const r = await renderEmailTemplate("apporteur-prime-validee", "fr", charge());
    expect(r.subject).toBe("Prime validée : il nous manque des pièces");
    expect(t).not.toContain("au plus tard le");
  });

  it("une panne ne lève jamais", async () => {
    m.commission.mockRejectedValue(new Error("base"));
    await expect(annoncerPrimeValidee(E)).resolves.toBe(false);
  });
});
