/** « À traiter » en sept familles, avec ancienneté ; lecture en panne dite, jamais un faux zéro. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  challenges: false,
  panne: false,
  dossiers: vi.fn(),
  pieces: vi.fn(),
}));

const JOUR = 86_400_000;
const MAINTENANT = new Date("2026-12-20T12:00:00Z");
const ilYA = (jours: number) => new Date(MAINTENANT.getTime() - jours * JOUR);

vi.mock("@/lib/prisma", () => ({
  prisma: {
    commissionApporteur: { findFirst: async () => ({ creeAt: ilYA(1) }) },
    apporteurReseau: { findMany: (a: unknown) => h.dossiers(a) },
    pieceApporteur: { findMany: (a: unknown) => h.pieces(a) },
    presentationEntreprise: { findMany: async () => [] },
    challengePrime: { findMany: async () => [{ creeAt: ilYA(2) }] },
  },
}));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  idsRetires: async () => new Set(["retire-1"]),
}));
vi.mock("@/features/apporteurs-reseau/annulations-console", () => ({
  lireAnnulationsConsole: async () => ({ aQualifier: [], enAttenteDeReport: [] }),
}));
vi.mock("@/features/apporteurs-reseau/requetes-changements-iban", () => ({
  listerDemandesConsole: async () => [
    { decidable: true, demandeeAt: ilYA(9) },
    { decidable: false, demandeeAt: ilYA(30) },
  ],
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => h.challenges,
}));
vi.mock("@/server/admin/demandes-nav-counts", () => ({ compterPastilleDemandes: async () => 0 }));

import { FAMILLES_A_TRAITER, ListeATraiter } from "@/components/admin/apporteurs/v10/ListeATraiter";
import {
  CLES_FILES_A_TRAITER,
  type CompteursATraiter,
} from "@/server/admin/apporteurs-compteurs-a-traiter";

import { lireComplementATraiter } from "./familles";

const compteurs = Object.fromEntries(
  CLES_FILES_A_TRAITER.map((cle) => [cle, { cle, compte: 0, filtre: "" }]),
) as unknown as CompteursATraiter;

async function rendre(): Promise<string> {
  const complement = await lireComplementATraiter("/fr/p", MAINTENANT);
  return renderToStaticMarkup(
    <ListeATraiter
      base="/fr/p"
      compteurs={compteurs}
      active={null}
      maintenant={MAINTENANT}
      {...complement}
    />,
  );
}

const ligne = (html: string, cle: string) =>
  html.match(new RegExp(`<li data-ligne="${cle}".*?</li>`))?.[0] ?? "";

beforeEach(() => {
  h.challenges = false;
  h.dossiers
    .mockReset()
    .mockResolvedValue([{ signeParApporteurAt: ilYA(6) }, { signeParApporteurAt: ilYA(1) }]);
  h.pieces.mockReset().mockResolvedValue([]);
});

describe("À traiter : sept familles", () => {
  it("les sept familles sont là, dans l'ordre, même sans rien à traiter", async () => {
    const html = await rendre();
    expect([...html.matchAll(/data-famille="([^"]+)"/g)].map((m) => m[1])).toEqual([
      ...FAMILLES_A_TRAITER,
    ]);
    expect(html).toContain("Les challenges sont éteints");
    expect(html).not.toContain("primes-a-valider");
  });

  it("dit l'ancienneté du plus vieux, et « en retard » au-delà de 3 jours", async () => {
    const html = await rendre();
    expect(ligne(html, "dossiers-a-contresigner")).toContain("Le plus ancien : 6 j · en retard");
    expect(ligne(html, "changements-de-compte")).toContain("Le plus ancien : 9 j · en retard");
    expect(ligne(html, "changements-de-compte")).toContain('aria-label="1 à traiter"');
    expect(ligne(html, "pieces-a-juger")).not.toContain("Le plus ancien");
  });

  it("les dossiers retirés du réseau ne sont pas comptés", async () => {
    await rendre();
    expect(h.dossiers.mock.calls[0]![0]).toMatchObject({ where: { id: { notIn: ["retire-1"] } } });
    expect(h.pieces.mock.calls[0]![0]).toMatchObject({
      where: { apporteurId: { notIn: ["retire-1"] } },
    });
  });

  it("challenges allumés : les primes à valider ont leur ligne", async () => {
    h.challenges = true;
    expect(ligne(await rendre(), "primes-a-valider")).toContain("Le plus ancien : 2 j<");
  });

  it("lecture en panne : « indisponible », pas zéro, et le reste s'affiche", async () => {
    h.pieces.mockRejectedValue(new Error("panne"));
    const html = await rendre();
    expect(ligne(html, "pieces-a-juger")).toContain("Nombre indisponible");
    expect(ligne(html, "dossiers-a-contresigner")).toContain("en retard");
  });
});
