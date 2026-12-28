/** « À traiter » : files ajoutées, compléments comptés, panne dite, réglage éteint = ligne absente. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const JOUR = 86_400_000;
const MAINTENANT = new Date("2026-12-20T12:00:00Z");
const ilYA = (jours: number) => new Date(MAINTENANT.getTime() - jours * JOUR);

const h = vi.hoisted(() => ({
  avenants: vi.fn(),
  apporteurs: vi.fn(),
  commandes: vi.fn(),
  primes: vi.fn(),
  versements: vi.fn(),
  contestees: vi.fn(),
  factures: vi.fn(),
  commissions: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurAvenant: { findMany: h.avenants },
    apporteurReseau: { findMany: h.apporteurs },
    challengePrime: { findMany: h.primes },
    challengePrimeVersement: { findMany: h.versements },
    apporteurChangementEmail: { findMany: h.contestees },
    apporteurFactureRecue: { findMany: h.factures },
    commissionApporteur: { findMany: h.commissions, findFirst: async () => null },
    apporteurChangementIban: { findMany: async () => [] },
    apporteurControleRegistre: { findMany: async () => [] },
    releveMensuelApporteur: { count: async () => 0 },
    pieceApporteur: { findMany: async () => [] },
    presentationEntreprise: { findMany: async () => [] },
  },
}));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  idsRetires: async () => new Set(["retire"]),
}));
vi.mock("@/features/apporteurs-reseau/annulations-console", () => ({
  lireAnnulationsConsole: async () => ({ aQualifier: [] }),
}));
vi.mock("@/features/apporteurs-reseau/requetes-changements-iban", () => ({
  listerDemandesConsole: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/commandes-a-attribuer", () => ({
  lireCommandesAAttribuer: h.commandes,
}));
vi.mock("@/features/apporteurs-reseau/versements-en-examen", () => ({
  lireVersementsEnExamen: async () => [],
}));

import { ListeATraiter } from "@/components/admin/apporteurs/v10/ListeATraiter";
import { lireComplementATraiter } from "@/server/admin/apporteurs-complement-a-traiter";
import {
  CLES_FILES_A_TRAITER,
  type CompteursATraiter,
} from "@/server/admin/apporteurs-compteurs-a-traiter";

const compteurs = Object.fromEntries(
  CLES_FILES_A_TRAITER.map((cle) => [cle, { cle, compte: null, filtre: "" }]),
) as unknown as CompteursATraiter;

const lire = async () => (await lireComplementATraiter("/fr/p", MAINTENANT)).ajouts;
const ligne = async (cle: string) => (await lire()).find((a) => a.cle === cle);

beforeEach(() => {
  vi.unstubAllEnvs();
  for (const f of Object.values(h)) f.mockReset().mockResolvedValue([]);
});

describe("files ajoutées", () => {
  it("avenants acceptés : retirés, effacés et résiliés exclus, lien vers la liste filtrée", async () => {
    h.avenants.mockResolvedValue([
      { apporteurId: "a", accepteAt: ilYA(5) },
      { apporteurId: "retire", accepteAt: ilYA(9) },
      { apporteurId: "efface", accepteAt: ilYA(9) },
    ]);
    h.apporteurs.mockImplementation(async (a: { where: { resilieAt?: null } }) =>
      a.where.resilieAt === null ? [{ id: "a" }, { id: "retire" }] : [],
    );
    expect(await ligne("avenants-a-enregistrer")).toMatchObject({
      nombre: 1,
      plusAncien: ilYA(5),
      href: "/fr/p/apporteurs?file=avenants-a-enregistrer",
    });
  });

  it("commandes à attribuer : en retard au 15e jour, lecture en panne dite sans cacher les autres", async () => {
    h.commandes.mockResolvedValue([{ creeAt: ilYA(15) }]);
    const html = async () =>
      renderToStaticMarkup(
        <ListeATraiter
          base="/fr/p"
          compteurs={compteurs}
          active={null}
          ajouts={await lire()}
          maintenant={MAINTENANT}
        />,
      );
    expect(await html()).toContain("15 j · en retard");

    h.commandes.mockRejectedValue(new Error("base muette"));
    expect((await ligne("commandes-a-attribuer"))?.nombre).toBeNull();
    expect((await ligne("releves-prepares"))?.nombre).toBe(0);
    expect(await html()).toContain("Nombre indisponible pour le moment.");
  });

  it("un réglage éteint : ni ligne ni lecture", async () => {
    const cles = (await lire()).map((a) => a.cle);
    expect(cles).not.toContain("adresses-contestees");
    expect(cles).not.toContain("factures-a-controler");
    expect(cles).not.toContain("origines-a-dire");
    expect(h.factures).not.toHaveBeenCalled();
    expect(h.contestees).not.toHaveBeenCalled();
  });

  it("adresse contestée : levée par une correction console postérieure", async () => {
    vi.stubEnv("APPORTEUR_CHANGEMENT_EMAIL_ENABLED", "true");
    h.apporteurs.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    h.contestees.mockImplementation(async (q: { where: { motifAbandon?: string } }) =>
      q.where.motifAbandon
        ? [
            { apporteurId: "a", opposeeAt: ilYA(4) },
            { apporteurId: "b", opposeeAt: ilYA(4) },
          ]
        : [{ apporteurId: "b", confirmeeAt: ilYA(1) }],
    );
    expect((await ligne("adresses-contestees"))?.nombre).toBe(1);
  });

  it("autofactures bloquées : ni facture à établir par la personne, ni solde négatif", async () => {
    h.commissions.mockResolvedValue([
      { autofactureAttenteMotif: "le SIRET", autofactureAttenteDepuis: ilYA(2) },
      {
        autofactureAttenteMotif: "la facture à établir par l'apporteur",
        autofactureAttenteDepuis: null,
      },
      { autofactureAttenteMotif: "solde négatif : 1", autofactureAttenteDepuis: null },
    ]);
    expect((await ligne("autofactures-bloquees"))?.nombre).toBe(1);
  });

  it("compléments à valider : comptés avec les primes, une fois par prime validée", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    h.primes.mockImplementation(async (q: { where: { statut: string } }) =>
      q.where.statut === "a_valider" ? [{ creeAt: ilYA(1) }] : [{ id: "p1" }],
    );
    h.versements.mockResolvedValue([
      { primeId: "p1", creeAt: ilYA(8) },
      { primeId: "p1", creeAt: ilYA(7) },
      { primeId: "pas-validee", creeAt: ilYA(9) },
    ]);
    expect(await ligne("primes-a-valider")).toMatchObject({ nombre: 2, plusAncien: ilYA(8) });
  });
});
