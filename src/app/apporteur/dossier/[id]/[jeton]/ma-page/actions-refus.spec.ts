/**
 * @vitest-environment node
 *
 * Actions « Je ne souhaite pas de page » et « Finalement… » : mêmes contrôles que le reste de « Ma page web » v2
 * (lien, dossier signé, éligibilité, interrupteur), aucune écriture sinon, aucun e-mail.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const m = vi.hoisted(() => ({
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
  dossier: vi.fn(),
  actif: vi.fn(),
  demandable: vi.fn(),
  enregistrer: vi.fn(),
  annuler: vi.fn(),
  sentry: vi.fn(),
  fiche: vi.fn(),
  retirer: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-retrait", () => ({
  retirerPageEquipeDeLApporteur: m.retirer,
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@sentry/nextjs", () => ({ captureException: m.sentry }));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "",
  getClientUserAgent: async () => "",
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({
  maPageV2Active: m.actif,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe", () => ({ demanderMaPage: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/page-equipe-brouillon", () => ({
  enregistrerBrouillon: vi.fn(),
  lirePhotoBrouillon: vi.fn(),
  viderBrouillon: vi.fn(),
  codePhoto: () => "photo_format",
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: vi.fn(),
  pageEquipeDemandable: m.demandable,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-refus", () => ({
  enregistrerRefus: m.enregistrer,
  annulerRefus: m.annuler,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findUnique: m.fiche } } }));
vi.mock("@/server/equipe/textes/ecrire", () => ({ ecrireTexte: vi.fn() }));

import { annulerRefusAction, refuserMaPageAction } from "./actions-v2";

const fd = (o: Record<string, string> = { id: ID, jeton: "jeton" }) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const aller = async (a: (f: FormData) => Promise<void>, f: FormData) =>
  a(f).then(
    () => "",
    (e: Error) => e.message,
  );

beforeEach(() => {
  vi.clearAllMocks();
  m.dossier.mockResolvedValue({ id: ID, statut: "signe", restreint: undefined });
  m.actif.mockResolvedValue(true);
  m.demandable.mockResolvedValue(true);
  m.fiche.mockResolvedValue(null);
  m.retirer.mockResolvedValue({ etat: "retiree", ecritures: true, revalidee: true });
});

describe("actions de refus", () => {
  it("refuser : écrit le refus (source espace) et revient sur « Ma page web »", async () => {
    expect(await aller(refuserMaPageAction, fd())).toBe(
      `REDIRECT:/apporteur/dossier/${ID}/jeton/ma-page`,
    );
    expect(m.enregistrer).toHaveBeenCalledWith(ID, "espace");
  });

  it("annuler : pose l'annulation et revient sur « Ma page web »", async () => {
    expect(await aller(annulerRefusAction, fd())).toBe(
      `REDIRECT:/apporteur/dossier/${ID}/jeton/ma-page`,
    );
    expect(m.annuler).toHaveBeenCalledWith(ID);
  });

  it("lien faux, interrupteur éteint, non éligible, identifiant d'exemple : aucune écriture", async () => {
    m.dossier.mockResolvedValueOnce(null);
    await aller(refuserMaPageAction, fd());
    m.actif.mockResolvedValueOnce(false);
    await aller(refuserMaPageAction, fd());
    m.demandable.mockResolvedValueOnce(false);
    await aller(annulerRefusAction, fd());
    await aller(refuserMaPageAction, fd({ id: "", jeton: "" }));
    expect(m.enregistrer).not.toHaveBeenCalled();
    expect(m.annuler).not.toHaveBeenCalled();
  });

  it("écriture en échec : retour avec ?e=erreur, rien dans Sentry hors message neutre", async () => {
    m.enregistrer.mockRejectedValueOnce(new Error("secret@exemple.test"));
    expect(await aller(refuserMaPageAction, fd())).toBe(
      `REDIRECT:/apporteur/dossier/${ID}/jeton/ma-page?e=erreur`,
    );
    expect(JSON.stringify(m.sentry.mock.calls)).not.toContain("secret@exemple.test");
  });
});

describe("refus d'une page déjà en ligne ou pas encore en ligne", () => {
  it("version en ligne : le refus est écrit puis la page est retirée par le retrait existant", async () => {
    m.fiche.mockResolvedValue({ status: "publie" });
    expect(await aller(refuserMaPageAction, fd())).toBe(
      `REDIRECT:/apporteur/dossier/${ID}/jeton/ma-page`,
    );
    expect(m.enregistrer).toHaveBeenCalledWith(ID, "espace");
    expect(m.retirer).toHaveBeenCalledWith(ID, "personne");
  });

  it.each(["brouillon", "en_apercu", "a_valider", "en_preparation", "provisoire"])(
    "version pas encore en ligne (%s) : aucun retrait, ce qui est en ligne ne bouge pas par le retrait",
    async (status) => {
      m.fiche.mockResolvedValue({ status });
      await aller(refuserMaPageAction, fd());
      expect(m.enregistrer).toHaveBeenCalled();
      expect(m.retirer).not.toHaveBeenCalled();
    },
  );

  it("retrait en échec : la personne le voit (?e=erreur)", async () => {
    m.fiche.mockResolvedValue({ status: "publie" });
    m.retirer.mockResolvedValue({ etat: "erreur" });
    expect(await aller(refuserMaPageAction, fd())).toBe(
      `REDIRECT:/apporteur/dossier/${ID}/jeton/ma-page?e=erreur`,
    );
  });
});
