// Lot 2-D1 (V-11) : « Mon compte » montre TOUS les avenants acceptés, chacun avec son document, et
// jamais ceux d'un autre apporteur. La vraie lecture (`avenant/depot`) tourne sur une base simulée.
// Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lignes: [] as Array<Record<string, unknown>>,
  stockageEnPanne: false,
  contrat211: true,
  liensSignes: 0,
}));
type Where = { apporteurId: string; statut: string | { in: string[] } };
const filtrer = (w: Where) =>
  h.lignes
    .filter(
      (l) =>
        l.apporteurId === w.apporteurId &&
        (typeof w.statut === "string"
          ? l.statut === w.statut
          : w.statut.in.includes(l.statut as string)),
    )
    .sort((a, b) => (a.numero as number) - (b.numero as number));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurAvenant: {
      findMany: async ({ where }: { where: Where }) => filtrer(where),
      findFirst: async ({ where }: { where: Where }) => filtrer(where).at(-1) ?? null,
    },
    // Lues par le bloc « attestation » : aucune commission, aucune pièce.
    commissionApporteur: {
      aggregate: async () => ({ _sum: { montantCents: null } }),
      count: async () => 0,
    },
    pieceApporteur: { count: async () => 0 },
  },
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-11", () => ({
  contrat2_11Actif: () => h.contrat211,
}));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireSectionCompte: async () => ({ etat: { etat: "absente" } }),
}));
vi.mock("../../changement-email-lecture", () => ({ lireVueEmail: async () => null }));
vi.mock("../../actions-email", () => ({
  demanderChangementEmailAction: vi.fn(),
  annulerChangementEmailAction: vi.fn(),
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  getSignedUrlR2: async (cle: string) => {
    h.liensSignes += 1;
    if (h.stockageEnPanne) throw new Error("stockage");
    return `https://stockage.test/${cle}`;
  },
}));
vi.mock("@/features/apporteurs-reseau/documents-prives", () => ({ lireLivret: async () => null }));
vi.mock("../../actions-compte", () => ({
  demanderChangementCompteAction: vi.fn(),
  annulerChangementCompteAction: vi.fn(),
}));
vi.mock("../../actions", () => ({ deposerPieceAction: vi.fn() }));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import type { ContexteEspace } from "../../_vues/contexte";
import { VueMonCompteV10 } from "../VueMonCompteV10";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const ligne = (apporteurId: string, numero: number, versionCible: string, jour: string) => ({
  id: `${apporteurId}-${numero}`,
  apporteurId,
  numero,
  versionCible,
  versionDepart: "2.6",
  statut: "enregistre",
  accepteAt: new Date(`${jour}T10:00:00Z`),
  enregistreAt: new Date(`${jour}T12:00:00Z`),
  preuve: null,
  texteContratSha256: String(numero).repeat(64),
  pdfCle: `${apporteurId}/avenant-${numero}.pdf`,
});

const rendre = async (dossierId: string, ctx?: ContexteEspace) =>
  renderToStaticMarkup(
    await VueMonCompteV10({
      ctx: ctx ?? {
        mode: "apporteur",
        id: dossierId,
        jeton: "j",
        base: `/apporteur/dossier/${dossierId}/j`,
      },
      dossierId,
      statut: "signe",
      aContratSigne: true,
      pieces: [],
    }),
  )
    .replace(/&#x27;/g, "'")
    .replace(/<!-- -->/g, "");

beforeEach(() => {
  h.stockageEnPanne = false;
  h.contrat211 = true;
  h.liensSignes = 0;
  h.lignes = [
    ligne(A, 1, "2.8", "2026-10-01"),
    ligne(A, 2, "2.11", "2026-10-02"),
    ligne(A, 3, "2.12", "2026-10-03"),
    ligne(A, 4, "9.9", "2026-10-04"), // version inconnue, fictive
    ligne(B, 1, "2.8", "2026-10-05"),
  ];
});

describe("Mon compte V10 : tous les avenants acceptés (V-11)", () => {
  it("quatre avenants, dont un de version inconnue : tous listés, chacun avec son document", async () => {
    const html = await rendre(A);
    for (const n of [1, 2, 3, 4])
      expect(html).toContain(`https://stockage.test/${A}/avenant-${n}.pdf`);
    expect(html.match(/data-avenant=/g)).toHaveLength(4);
    expect(html).toContain("Avenant, version 9.9 (accepté le");
    // La version inconnue n'emprunte jamais le titre ni le contrat d'une autre.
    expect(html.match(/Avenant 2\.8 \(/g)).toHaveLength(1);
    expect(html).not.toContain(`contrat-2.8-${"4".repeat(16)}`);
  });

  it("le contrat remis avec chaque version connue, et « en vigueur » une seule fois", async () => {
    const html = await rendre(A);
    for (const [v, n] of [
      ["2.8", "1"],
      ["2.11", "2"],
      ["2.12", "3"],
    ] as const)
      expect(html).toContain(`contrat-${v}-${n.repeat(16)}.pdf`);
    expect(html.match(/Votre contrat en vigueur est la version/g)).toHaveLength(1);
    expect(html).toContain("Version signée : 2.6.");
  });

  it("avenant n° 4 : son titre, son contrat et la fiche acceptée, même contrat 2.11 éteint", async () => {
    h.contrat211 = false;
    const cle = `documents-apporteurs/fiche-commissions/${"f".repeat(64)}.pdf`;
    h.lignes = [
      { ...ligne(A, 1, "2.13", "2027-02-10"), preuve: { ficheCommissions: { cle, sha256: "f" } } },
    ];
    const html = await rendre(A);
    expect(html).toContain("Avenant n° 4, version 2.13");
    expect(html).toContain(`contrat-2.13-${"1".repeat(16)}.pdf`);
    expect(html).toContain(`https://stockage.test/${cle}`);
  });

  it("contrat 2.11 éteint : le n° 1 seul garde son PDF, sans lien de contrat (comme l'espace actuel)", async () => {
    h.contrat211 = false;
    const html = await rendre(B);
    expect(html).toContain(`${B}/avenant-1.pdf`);
    expect(html).not.toContain(`contrat-2.8-`);
  });

  it("deux apporteurs : aucun ne voit les pièces de l'autre", async () => {
    expect(await rendre(A)).not.toContain(B);
    const b = await rendre(B);
    expect(b).not.toContain(A);
    expect(b.match(/data-avenant=/g)).toHaveLength(1);
  });

  it("vide : « Aucun avenant en attente »", async () => {
    h.lignes = [];
    const html = await rendre(A);
    expect(html).toContain("Aucun avenant en attente.");
    expect(html).not.toContain("data-avenant=");
  });

  it("stockage en panne : l'avenant reste listé et le dit, sans lien mort", async () => {
    h.stockageEnPanne = true;
    const html = await rendre(A);
    expect(html.match(/data-avenant=/g)).toHaveLength(4);
    expect(html).toContain("momentanément indisponible");
    expect(html).not.toContain("stockage.test");
  });

  it("vue de l'équipe : aucun lien signé", async () => {
    const html = await rendre(A, { mode: "console", id: A, base: "/fr/console/x/espace" });
    expect(html).not.toContain("stockage.test");
    expect(html.match(/data-avenant=/g)).toHaveLength(4);
    expect(h.liensSignes).toBe(0);
  });

  it("chaque lien d'avenant dit sa version", async () => {
    const html = await rendre(A);
    for (const v of ["2.8", "2.11", "2.12", "9.9"])
      expect(html.split(`Ouvrir l'avenant ${v} (PDF)`)).toHaveLength(2);
  });
});
