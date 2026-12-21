/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const garde = vi.hoisted(() => vi.fn());
const interrupteur = vi.hoisted(() => vi.fn());
const lecture = vi.hoisted(() => vi.fn());
const datee = vi.hoisted(() => vi.fn());
const rappels = vi.hoisted(() => vi.fn());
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
vi.mock("@/server/actions/equipe/gestes-equipe", () => ({ neplusRelancer: vi.fn() }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { consoleAppels: "equipe.console_appels" },
  interrupteurEquipeActif: interrupteur,
}));
vi.mock("@/server/equipe/demandes/a-relancer", async (original) => ({
  ...(await original<typeof import("@/server/equipe/demandes/a-relancer")>()),
  lireARelancer: lecture,
  noticeEstDatee: datee,
}));

vi.mock("@/server/equipe/demandes/rappels-sans-suite", async (original) => ({
  ...(await original<typeof import("@/server/equipe/demandes/rappels-sans-suite")>()),
  lireRappelsSansSuite: rappels,
}));

import ARelancerPage from "../page";

const PARAMS = Promise.resolve({ locale: "fr" as const, adminPrefix: "admin" });
const VIDE = {
  cartes: [],
  total: 0,
  page: 1,
  totalPages: 1,
  tronquee: false,
  ecarteesCommeTest: 0,
};
const CARTE = {
  demandeId: "d1",
  entreprise: "Boulangerie Dupont",
  raison: "rappel" as const,
  rappelPrevuLe: new Date("2027-01-12T12:00:00Z"),
  dernierEchangeLe: new Date("2026-12-01T10:00:00Z"),
  testProbable: false,
};
const rendre = async (recherche: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await ARelancerPage({ params: PARAMS, searchParams: Promise.resolve(recherche) }),
  );

describe("écran « À relancer »", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    garde.mockResolvedValue({ autorise: true, role: "admin" });
    interrupteur.mockResolvedValue(true);
    lecture.mockResolvedValue(VIDE);
    datee.mockReturnValue(true);
    rappels.mockResolvedValue({ lignes: [], plus: false, ecarteesCommeTest: 0 });
  });

  it("interrupteur éteint : page introuvable, aucune lecture", async () => {
    interrupteur.mockResolvedValue(false);
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(lecture).not.toHaveBeenCalled();
  });

  it("interrupteur illisible : page introuvable", async () => {
    interrupteur.mockRejectedValue(new Error("panne"));
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(lecture).not.toHaveBeenCalled();
  });

  it("rôle refusé : message d'accès, aucune lecture, ni liste ni interrupteur lu", async () => {
    garde.mockResolvedValue({ autorise: false, motif: "Réservé aux administrateurs." });
    const h = await rendre();
    expect(h).toContain("Réservé aux administrateurs.");
    expect(lecture).not.toHaveBeenCalled();
    expect(interrupteur).not.toHaveBeenCalled();
  });

  it("un seul h1, « Clients à relancer »", async () => {
    const h = await rendre();
    expect(h.match(/<h1[^>]*>[^<]*<\/h1>/g)).toHaveLength(1);
    expect(h).toMatch(/<h1[^>]*>Clients à relancer<\/h1>/);
  });

  it("écran vide sans filtre", async () => {
    const h = await rendre();
    expect(h).toContain("Aucun client à relancer.");
    expect(h).toContain("Cette liste n&#x27;envoie aucun e-mail.");
  });

  it("notice non datée : message dédié, jamais « Aucun client à relancer. », aucune lecture", async () => {
    datee.mockReturnValue(false);
    const h = await rendre();
    expect(h).toContain(
      "La liste s&#x27;ouvrira quand la date de la notice d&#x27;information sera posée.",
    );
    expect(h).not.toContain("Aucun client à relancer.");
    expect(lecture).not.toHaveBeenCalled();
  });

  it("demandes qui ressemblent à un essai : le nombre est annoncé, avec le lien ?tests=1", async () => {
    lecture.mockResolvedValue({ ...VIDE, ecarteesCommeTest: 3 });
    const h = await rendre({ ville: "Lyon" });
    expect(h).toContain(
      "3 demandes qui ressemblent à un essai (mot « test » ou « essai », ou adresse de la maison) ne sont pas affichées.",
    );
    expect(h).toContain("Les afficher.");
    expect(h).toMatch(/href="[^"]*a-relancer\?ville=Lyon&amp;tests=1"/);
  });

  it("une seule demande : phrase au singulier ; aucune : aucune phrase", async () => {
    lecture.mockResolvedValue({ ...VIDE, ecarteesCommeTest: 1 });
    expect(await rendre()).toContain("1 demande qui ressemble à un essai");
    lecture.mockResolvedValue(VIDE);
    expect(await rendre()).not.toContain("ressemble");
  });

  it("?tests=1 : la lecture le demande, l'étiquette « Test ? » s'affiche, lien pour les masquer", async () => {
    lecture.mockResolvedValue({
      ...VIDE,
      cartes: [{ ...CARTE, testProbable: true }],
      total: 1,
    });
    const h = await rendre({ tests: "1" });
    expect(lecture.mock.calls[0]![0]).toEqual({ tests: true });
    expect(h).toContain("Test ?");
    expect(h).toContain("Les masquer.");
    expect(h).not.toContain("ne sont pas affichées");
  });

  it("écran vide avec filtre", async () => {
    const h = await rendre({ ville: "Lyon" });
    expect(h).toContain("Aucun résultat.");
    expect(h).toContain("Enlever les filtres.");
    expect(h).not.toContain("Aucun client à relancer.");
  });

  it("transmet les filtres lus à la lecture, et ignore ceux qui ne sont pas permis", async () => {
    await rendre({
      raison: "rappel",
      ville: "Lyon",
      metier: "Plomberie",
      anciennete: "plus_3_mois",
    });
    expect(lecture.mock.calls[0]![0]).toEqual({
      raison: "rappel",
      ville: "Lyon",
      metier: "Plomberie",
      anciennete: "plus_3_mois",
    });
    await rendre({ raison: "n'importe quoi", anciennete: "hier" });
    expect(lecture.mock.calls[1]![0]).toEqual({});
  });

  it("carte : entreprise, raison, rappel prévu, un seul bouton vers la fiche, ancre #appel", async () => {
    lecture.mockResolvedValue({ ...VIDE, cartes: [CARTE], total: 1 });
    const h = await rendre();
    expect(h).toContain("Boulangerie Dupont");
    expect(h).toContain("Demande à être rappelé");
    expect(h).toContain("Rappel prévu le 12 janvier");
    expect(h).toContain('href="/fr/admin/collaborateurs/demandes/d1#appel"');
    expect(h.match(/>Noter l&#x27;appel</g)).toHaveLength(1);
    expect(h.match(/admin-button"/g) ?? []).toHaveLength(1);
    // « Ne plus relancer » : un bouton cerclé (jamais un second bouton plein), nommé avec l'entreprise.
    expect(h.match(/>Ne plus relancer</g)).toHaveLength(1);
    expect(h).toContain("Ne plus relancer, Boulangerie Dupont");
  });

  it("carte sans date de rappel : dernier échange", async () => {
    lecture.mockResolvedValue({
      ...VIDE,
      cartes: [
        { ...CARTE, rappelPrevuLe: null, dernierEchangeLe: new Date(Date.now() - 95 * 86_400_000) },
      ],
      total: 1,
    });
    expect(await rendre()).toContain("Dernier échange il y a 3 mois");
  });

  it("panne de lecture : message, jamais « aucun client »", async () => {
    lecture.mockRejectedValue(new Error("panne"));
    const h = await rendre();
    expect(h).toContain("La liste n&#x27;a pas pu être lue.");
    expect(h).not.toContain("Aucun client à relancer.");
  });

  it("n'offre ni téléchargement, ni export, ni élément main", async () => {
    lecture.mockResolvedValue({ ...VIDE, cartes: [CARTE], total: 1 });
    const h = await rendre();
    expect(h).not.toMatch(/télécharg|export|download|\.csv|<main/i);
    const src = readFileSync(join(__dirname, "..", "page.tsx"), "utf8");
    expect(src).not.toMatch(/<main\b|download|export (const|async) function (GET|POST)/i);
  });

  describe("section « Rappels annoncés, sans nouvelles »", () => {
    const RAPPEL = {
      demandeId: "d9",
      entreprise: "Atelier Martin",
      rappelAnnonceLe: new Date("2026-11-19T10:00:00Z"),
      testProbable: false,
    };

    it("vide : une phrase, un titre, aucune carte", async () => {
      const h = await rendre();
      expect(h).toContain("Rappels annoncés, sans nouvelles");
      expect(h).toContain("Aucun rappel en attente.");
    });

    it("une ligne : entreprise, date annoncée en mots, lien vers la fiche, rien d'autre", async () => {
      rappels.mockResolvedValue({ lignes: [RAPPEL], plus: false, ecarteesCommeTest: 0 });
      const h = await rendre();
      expect(h).toContain("Atelier Martin");
      expect(h).toContain("Rappel annoncé pour le 19 novembre");
      expect(h).toMatch(/href="[^"]*\/collaborateurs\/demandes\/d9"/);
      expect(h).not.toContain("Noter l&#x27;appel, Atelier Martin");
      expect(h).not.toMatch(/apporteur|total|classement/i);
    });

    it("texte « sans nouvelles depuis », nom qui se coupe, lien assez haut", async () => {
      rappels.mockResolvedValue({ lignes: [RAPPEL], plus: false, ecarteesCommeTest: 0 });
      const h = await rendre();
      expect(h).toContain("sans nouvelles depuis plus de cinq");
      expect(h).not.toContain("sans nouvelle ligne");
      expect(h).toContain("break-words");
      expect(h).toMatch(/class="inline-block py-2 underline"/);
    });

    it("demandes d'essai : la lecture reçoit tests, le nombre est dit, l'étiquette « Test ? » s'affiche", async () => {
      rappels.mockResolvedValue({ lignes: [], plus: false, ecarteesCommeTest: 2 });
      const h = await rendre({ ville: "Lyon" });
      expect(rappels.mock.calls[0]![1]).toEqual({ tests: false });
      expect(h).toContain("2 demandes qui ressemblent à un essai ne sont pas affichées.");
      rappels.mockResolvedValue({
        lignes: [{ ...RAPPEL, testProbable: true }],
        plus: false,
        ecarteesCommeTest: 0,
      });
      const h2 = await rendre({ tests: "1" });
      expect(rappels.mock.calls[1]![1]).toEqual({ tests: true });
      expect(h2).toContain("Test ?");
    });

    it("au-delà de la limite : le dit", async () => {
      rappels.mockResolvedValue({ lignes: [RAPPEL], plus: true, ecarteesCommeTest: 0 });
      expect(await rendre()).toContain("seuls les plus anciens sont affichés");
    });

    it("panne de lecture : message, la liste « À relancer » reste affichée", async () => {
      const trace = vi.spyOn(console, "error").mockImplementation(() => undefined);
      rappels.mockRejectedValue(new Error("panne secrète Atelier"));
      lecture.mockResolvedValue({ ...VIDE, cartes: [CARTE], total: 1 });
      const h = await rendre();
      expect(h).toContain("Cette liste n&#x27;a pas pu être lue.");
      expect(h).toContain("Boulangerie Dupont");
      // Une trace serveur, code fixe, aucune donnée de la demande ni message d'erreur.
      expect(trace).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(trace.mock.calls[0])).toContain("rappels_lecture");
      expect(JSON.stringify(trace.mock.calls[0])).not.toMatch(/secrète|Atelier/);
      trace.mockRestore();
    });

    it("interrupteur éteint : aucune lecture des rappels", async () => {
      interrupteur.mockResolvedValue(false);
      await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
      expect(rappels).not.toHaveBeenCalled();
    });

    it("la section n'emploie aucune classe .admin-* combinée à un utilitaire qu'elle neutralise", () => {
      const src = readFileSync(join(__dirname, "..", "page.tsx"), "utf8");
      const section = src.slice(src.indexOf('aria-labelledby="rappels-sans-nouvelles"'));
      expect(section).not.toMatch(/admin-/);
    });
  });
});
