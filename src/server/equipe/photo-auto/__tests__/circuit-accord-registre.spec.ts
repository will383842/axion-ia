/**
 * @vitest-environment node
 */
// L'accord photo s'inscrit au registre de preuve quand le geste le pose.
// Données fictives.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 120_000 });
vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({
  faux: null as unknown as ReturnType<typeof import("./faux").creerFaux>,
  modele: vi.fn(),
}));
vi.mock("@/lib/prisma", async () => {
  const { creerFaux } = await import("./faux");
  m.faux = creerFaux();
  return { prisma: m.faux.prisma };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({ revalidateAndPurge: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterPhotoApporteur: vi.fn(async () => "envoye"),
}));
vi.mock("@/server/content-gen/pages-collaborateurs/appel-modele", async (orig) => ({
  ...(await orig<typeof import("@/server/content-gen/pages-collaborateurs/appel-modele")>()),
  appelerModele: m.modele,
}));
vi.mock("@/server/equipe/textes/plafonds", () => ({
  verifierPlafonds: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/server/clients/claude-search", () => ({ computeClaudeCost: () => 0.01 }));

import { viderCacheInterrupteursEquipe } from "../../interrupteurs";
import {
  changerPhotoApporteur,
  retirerPhotoParLaPersonne,
  revenirPhotoPrecedente,
} from "../circuit";
import { DOSSIER, IMG_OK, allumer, dossiersTemporaires, fiche, imageNette, vider } from "./faux";

const CLE = "e".repeat(64);
const registre = () => m.faux.etat.consentements.map((c) => [c["action"], c["consentVersion"]]);
const deposer = async () =>
  changerPhotoApporteur({ dossier: DOSSIER, octets: await imageNette(), origine: "espace" });

beforeEach(() => {
  vi.clearAllMocks();
  vider(m.faux.etat);
  viderCacheInterrupteursEquipe();
  dossiersTemporaires();
  m.faux.etat.members.push(fiche({ contactEmailHash: CLE }));
  allumer(m.faux.etat, true, true);
  m.modele.mockResolvedValue({ texte: IMG_OK, jetonsEntree: 1500, jetonsSortie: 10 });
});

describe("registre de preuve de l'accord photo", () => {
  it("dépôt, retrait, retour : optin, optout, optin", async () => {
    await deposer();
    await retirerPhotoParLaPersonne({ dossier: DOSSIER });
    await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(registre()).toEqual([
      ["optin", "team-photo-v2"],
      ["optout", "team-photo-v2"],
      ["optin", "team-photo-v2"],
    ]);
    for (const c of m.faux.etat.consentements) {
      expect(c["personKey"]).toBe(CLE);
      expect(c["formRef"]).toBe("team-profile-photo");
    }
  });

  it("accord déjà en place : changer de photo n'en ajoute pas", async () => {
    await deposer();
    await deposer();
    expect(registre()).toEqual([["optin", "team-photo-v2"]]);
  });
});
