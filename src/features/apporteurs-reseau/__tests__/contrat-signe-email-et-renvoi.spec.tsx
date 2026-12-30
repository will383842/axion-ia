// E-mail « contrat signé » : il oriente vers le lien du dossier (formulaire de déclaration)
// et non plus vers « écrivez-nous par e-mail » ; le bouton « Renvoyer » est réservé à l'admin.

import { render } from "@react-email/render";
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
const renvoyerContratSigne = vi.fn();
vi.mock("../verification", () => ({
  apercuDecision: vi.fn(),
  appliquerDecision: vi.fn(),
  envoyerLien: vi.fn(),
  preparerLien: vi.fn(),
  jugerPiece: vi.fn(),
  ouvrirDossierManuel: vi.fn(),
  renvoyerContratSigne: (...a: unknown[]) => renvoyerContratSigne(...a),
}));

import {
  ApporteurContratSigneEmail,
  COPY_DEMARRAGE,
  texteParDefaut,
} from "@/lib/email/templates/apporteur-demarrage";

import { renvoyerContratSigneAction } from "../actions-apporteurs";

const URL_DOSSIER =
  "https://axion-ia.com/apporteur/dossier/6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b/jeton";

async function html(payload: Record<string, unknown>): Promise<string> {
  return render(<ApporteurContratSigneEmail locale="fr" payload={payload} />);
}

describe("e-mail « contrat signé » (D5)", () => {
  it("avec le lien du dossier : bouton « Déclarer une entreprise » vers ce lien", async () => {
    const h = await html({ contactName: "Claire", dossierUrl: URL_DOSSIER });
    expect(h).toContain(URL_DOSSIER);
    expect(h).toContain(COPY_DEMARRAGE.contratSigne.cta);
  });

  it("ne dit plus d'écrire par e-mail pour présenter une entreprise", async () => {
    for (const h of [
      await html({ contactName: "Claire", dossierUrl: URL_DOSSIER }),
      await html({ contactName: "Claire" }),
    ]) {
      expect(h).not.toMatch(/Répondez simplement à cet e-mail, ou écrivez-nous/);
      expect(h).not.toMatch(/date de votre e-mail/);
      expect(h).not.toMatch(/Nouvelle entreprise/);
      expect(h).toContain("lien personnel");
    }
  });

  it("plus de barème (ni €, ni %, ni lignes par prestation) : le parrainage seul reste, le montant vit dans la fiche", async () => {
    const h = await html({ contactName: "Claire", dossierUrl: URL_DOSSIER });
    const t = texteParDefaut("apporteur-contrat-signe", { contactName: "Claire" })!;
    for (const x of [h, t]) {
      expect(x).not.toMatch(/Formation : 500/);
      expect(x).not.toContain("Audit :");
      expect(x).not.toContain("Intégration :");
      expect(x).toContain(
        "Parrainage : si vous présentez une personne qui devient elle-même apporteur",
      );
      expect(x).toContain("10 % des commissions nées de ses commandes signées pendant les 6 mois");
    }
    expect(h).toContain(`href="${URL_DOSSIER}/documents"`);
    // Sans `regleRendezVous` : règle du silence (texte d'origine), jamais la règle par rendez-vous.
    expect(t).toContain("Une fois l'entreprise attribuée");
    expect(t).not.toContain("premier rendez-vous");
  });

  it("règle par rendez-vous (regleRendezVous: true) : règle 2.8 complète, sans lien vers le PDF", async () => {
    const h = await html({
      contactName: "Claire",
      dossierUrl: URL_DOSSIER,
      regleRendezVous: true,
      departSixMois: "rendez_vous",
    });
    const t = h
      .replace(/<[^>]+>/g, " ")
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/\s+/g, " ");
    expect(t).toContain("L'entreprise vous est réservée 60 jours à partir de votre déclaration.");
    expect(t).toContain(
      "Elle vous est attribuée dès son premier rendez-vous avec nous, s'il a été pris pendant ces 60 jours (même s'il a lieu après ; un rendez-vous annulé par Axion-IA.com compte comme tenu), ou dès qu'elle signe une commande pendant ces 60 jours.",
    );
    expect(t).toContain("qui suivent ce rendez-vous ou cette commande");
    expect(h).not.toContain("comment-ca-marche.pdf");
    const d = texteParDefaut("apporteur-contrat-signe", {
      contactName: "Claire",
      regleRendezVous: true,
      departSixMois: "rendez_vous",
    })!;
    expect(d).toContain("ou dès qu'elle signe une commande pendant ces 60 jours");
    const ancien = texteParDefaut("apporteur-contrat-signe", { contactName: "Claire" })!;
    expect(ancien).not.toContain("premier rendez-vous");
    expect(ancien).not.toContain("comment-ca-marche.pdf");
  });

  it("le texte par défaut (« Modifier le texte ») dit la même chose que le gabarit", () => {
    const t = texteParDefaut("apporteur-contrat-signe", { contactName: "Claire" })!;
    expect(t).toContain("lien personnel");
    expect(t).not.toMatch(/Répondez simplement|Nouvelle entreprise|écrivez-nous/i);
    expect(t).toContain("Votre contrat signé des deux parties est en pièce jointe.");
  });

  it("le bouton reste présent quand Will réécrit le texte", async () => {
    const h = await html({
      contactName: "Claire",
      dossierUrl: URL_DOSSIER,
      texteLibre: "Un texte à moi.",
    });
    expect(h).toContain("Un texte à moi.");
    expect(h).toContain(URL_DOSSIER);
  });
});

describe("Server Action « Renvoyer le contrat signé »", () => {
  const ID = "11111111-1111-4111-8111-111111111111";
  beforeEach(() => {
    vi.clearAllMocks();
    renvoyerContratSigne.mockResolvedValue({ ok: true, message: "Contrat signé renvoyé." });
  });

  it("réservée aux administrateurs", async () => {
    authMock.mockResolvedValue({ user: { id: "u1", role: "reader" } });
    expect(await renvoyerContratSigneAction({ apporteurId: ID })).toMatchObject({ ok: false });
    authMock.mockResolvedValue(null);
    expect(await renvoyerContratSigneAction({ apporteurId: ID })).toMatchObject({ ok: false });
    expect(renvoyerContratSigne).not.toHaveBeenCalled();
  });

  it("identifiant invalide : refusé avant tout", async () => {
    authMock.mockResolvedValue({ user: { id: "u1", role: "admin" } });
    expect(await renvoyerContratSigneAction({ apporteurId: "pas-un-uuid" })).toMatchObject({
      ok: false,
    });
    expect(renvoyerContratSigne).not.toHaveBeenCalled();
  });

  it("administrateur : le renvoi est lancé", async () => {
    authMock.mockResolvedValue({ user: { id: "u1", role: "admin" } });
    expect(await renvoyerContratSigneAction({ apporteurId: ID })).toEqual({
      ok: true,
      message: "Contrat signé renvoyé.",
    });
    expect(renvoyerContratSigne).toHaveBeenCalledWith(ID);
  });

  it("une panne est rendue en message, jamais en exception", async () => {
    authMock.mockResolvedValue({ user: { id: "u1", role: "super_admin" } });
    renvoyerContratSigne.mockRejectedValue(new Error("boom"));
    expect(await renvoyerContratSigneAction({ apporteurId: ID })).toMatchObject({ ok: false });
  });
});

describe("e-mail « contrat signé » : phrase « Ma page sur le site » (PR 7)", () => {
  const PHRASE =
    "Si vous le souhaitez, vous pouvez créer votre page sur le site d&#x27;Axion-IA.com depuis votre espace, rubrique « Ma page web ». Elle est facultative.";

  it("présente seulement quand la fonction page équipe est allumée", async () => {
    expect(await html({ contactName: "Claire", pageEquipeProposee: true })).toContain(PHRASE);
  });

  it("absente sinon : l'e-mail reste inchangé", async () => {
    expect(await html({ contactName: "Claire" })).not.toContain(PHRASE);
  });
});
