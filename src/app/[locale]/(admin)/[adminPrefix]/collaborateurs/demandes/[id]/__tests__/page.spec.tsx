/**
 * @vitest-environment node
 * Fiche d'une demande : le bloc « Appel » (#appel) est derrière la MÊME garde d'accès que la fiche et n'apparaît que
 * si l'interrupteur est allumé. Éteint : la page est celle d'avant, aucune lecture du journal des appels.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const garde = vi.hoisted(() => vi.fn());
const interrupteur = vi.hoisted(() => vi.fn());
const lectureDemande = vi.hoisted(() => vi.fn());
const lectureBloc = vi.hoisted(() => vi.fn());
const introuvable = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
);

vi.mock("@/features/dossier-client/acces", () => ({ gardeLectureEchanges: garde }));
vi.mock("next/navigation", () => ({
  notFound: introuvable,
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    consoleAppels: "equipe.console_appels",
    emailsDemandeAppel: "equipe.e_mails_demande_appel",
    affectationForcee: "equipe.affectation_forcee",
  },
  interrupteurEquipeActif: interrupteur,
}));
vi.mock("@/server/equipe/demandes/console", () => ({
  hhMm: () => "10:00",
  jjmm: () => "21/12",
  lireDemande: lectureDemande,
}));
vi.mock("@/server/equipe/demandes/bloc-appel", () => ({ lireBlocAppel: lectureBloc }));
vi.mock("@/features/apporteurs-reseau/affectations-console", () => ({
  lireAffectationDeLaDemande: vi.fn(async () => null),
  lireCollaborateursAffectables: vi.fn(async () => []),
}));
vi.mock("@/components/admin/apporteurs/fiche/AffecterDeForce", () => ({
  AffecterDeForce: () => null,
}));
vi.mock("@/server/actions/equipe/gestes-equipe", () => ({
  reprendreDemande: vi.fn(),
  ajouterSiret: vi.fn(),
  neplusRelancer: vi.fn(),
}));
vi.mock("@/server/actions/equipe/appel-equipe", () => ({
  enregistrerAppelEquipe: vi.fn(),
  corrigerAppel: vi.fn(),
  reessayerOppositionAppel: vi.fn(),
}));
vi.mock("@/server/actions/equipe/examen-appel", () => ({
  ouvrirExamenAppel: vi.fn(),
  cloreExamenAppel: vi.fn(),
}));
vi.mock("@/server/actions/equipe/question-appel", () => ({ poserQuestionAppel: vi.fn() }));

import FicheDemandePage from "../page";

const D = "11111111-1111-4111-8111-111111111111";
const L = "22222222-2222-4222-8222-222222222222";
const PARAMS = Promise.resolve({ locale: "fr" as const, adminPrefix: "admin", id: D });
const FICHE = {
  ligne: {
    entreprise: "Boulangerie Dupont",
    recueAt: new Date("2026-12-20T10:00:00Z"),
    pageDe: "Alex",
  },
  submissionId: "s1",
  apporteurId: null,
  siret: null,
  message: "Bonjour",
  journal: [],
  anterieures: [],
};
const BLOC = {
  demandeId: D,
  lignes: [
    {
      id: L,
      auteur: "societe",
      nature: "essai",
      moyen: "telephone",
      suite: null,
      faitAt: new Date("2026-12-20T11:00:00Z"),
      controle: "coherent",
      controleAt: null,
      remplacee: false,
    },
  ],
  derniereLigneId: L,
  peutReprendre: true,
  peutAjouterSiret: true,
  peutExclure: true,
  examenOuvert: null,
};
const rendre = async () => renderToStaticMarkup(await FicheDemandePage({ params: PARAMS }));

describe("fiche d'une demande : bloc « Appel »", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    garde.mockResolvedValue({ autorise: true, role: "admin" });
    interrupteur.mockResolvedValue(false);
    lectureDemande.mockResolvedValue(FICHE);
    lectureBloc.mockResolvedValue(BLOC);
  });

  it("interrupteur éteint : aucun bloc, aucune lecture du journal des appels", async () => {
    const h = await rendre();
    expect(h).not.toContain('id="appel"');
    expect(h).not.toContain("Reprendre cette demande");
    expect(h).toContain("Message de l&#x27;entreprise");
    expect(lectureBloc).not.toHaveBeenCalled();
  });

  it("interrupteur illisible : comme éteint", async () => {
    interrupteur.mockRejectedValue(new Error("panne"));
    const h = await rendre();
    expect(h).not.toContain('id="appel"');
    expect(lectureBloc).not.toHaveBeenCalled();
  });

  it("garde refusée : message d'accès, ni fiche, ni interrupteur, ni bloc", async () => {
    garde.mockResolvedValue({ autorise: false, role: "viewer", motif: "Réservé." });
    const h = await rendre();
    expect(h).not.toContain('id="appel"');
    expect(lectureDemande).not.toHaveBeenCalled();
    expect(interrupteur).not.toHaveBeenCalled();
    expect(lectureBloc).not.toHaveBeenCalled();
  });

  it("interrupteur allumé : bloc #appel avec journal, formulaire d'appel et les trois gestes", async () => {
    interrupteur.mockResolvedValue(true);
    const h = await rendre();
    expect(h).toContain('id="appel"');
    expect(h).toContain("Pas de réponse");
    expect(h).toContain("Reprendre cette demande");
    expect(h).toContain("Ajouter le SIRET");
    expect(h).toContain("Ne plus relancer");
    expect(h).toContain("Ne demandez jamais au client de confirmer l&#x27;appel.");
    expect(h).not.toContain("<main");
    expect(lectureBloc).toHaveBeenCalledWith(D);
    // L'examen est réservé au super administrateur.
    expect(h).not.toContain("Ouvrir un examen");
  });

  it("super administrateur : l'examen d'un appel est proposé", async () => {
    interrupteur.mockResolvedValue(true);
    garde.mockResolvedValue({ autorise: true, role: "super_admin" });
    expect(await rendre()).toContain("Ouvrir un examen");
  });

  it("question à l'apporteur : seulement si les e-mails de suivi sont allumés aussi", async () => {
    garde.mockResolvedValue({ autorise: true, role: "super_admin" });
    lectureBloc.mockResolvedValue({
      ...BLOC,
      lignes: [{ ...BLOC.lignes[0], auteur: "apporteur" }],
    });
    interrupteur.mockImplementation(async (cle: string) => cle === "equipe.console_appels");
    expect(await rendre()).not.toContain("Envoyer la question");
    interrupteur.mockResolvedValue(true);
    expect(await rendre()).toContain("Envoyer la question");
  });

  it("journal illisible : message, jamais un journal vide", async () => {
    interrupteur.mockResolvedValue(true);
    lectureBloc.mockRejectedValue(new Error("panne"));
    const h = await rendre();
    expect(h).toContain("Le journal des appels n&#x27;a pas pu être lu");
    expect(h).not.toContain("Aucun appel noté");
  });
});
