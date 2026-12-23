/**
 * Plan 39-4 (relecture) : une adresse NEUTRALISÉE (`effaceLe`, e-mail `erased:…@erased.local`)
 * n'est jamais l'adresse d'envoi du suivi de rencontre, et n'est ni lue ni affichée comme
 * « contactable » (fiche personne, vue e-mail de suivi).
 *
 * Mutation qui fait rougir : retirer `where: { effaceLe: null }` de la relation `adresses`
 * dans `lireDonneesEmailSuivi` ou `lirePersonnesDuClient` (la base simulée applique ce filtre
 * comme Prisma).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  prisma: {
    clientContact: { findMany: vi.fn() },
    rencontreParticipant: { groupBy: vi.fn() },
    projetContact: { findMany: vi.fn() },
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: hoisted.prisma }));

import { lireDonneesEmailSuivi, destinataireDuSuivi } from "../passes/etapes-a-la-demande";
import { lirePersonnesDuClient } from "@/features/dossier-client/queries";

const PSEUDO = `erased:${"c".repeat(64)}@erased.local`;
type Filtre = { effaceLe?: null } | undefined;
const LIGNES = [
  { email: PSEUDO, nature: "pro", effaceLe: new Date("2026-12-01") },
  { email: "vivante@exemple.fr", nature: "perso", effaceLe: null },
];
const lues = (f: Filtre) =>
  LIGNES.filter((l) => (f?.effaceLe === null ? l.effaceLe === null : true));

describe("une adresse effacée ne reçoit plus le suivi", () => {
  it("lireDonneesEmailSuivi : l'adresse d'envoi n'est jamais le pseudonyme", async () => {
    const db = {
      rencontre: {
        findUnique: vi.fn(async () => ({
          clientId: "cl1",
          titre: "RDV",
          debutReel: null,
          debutPrevu: null,
          participants: [{ contactId: "c1", role: "client" }],
        })),
      },
      clientContact: {
        findUnique: vi.fn(async (a: { select: { adresses: { where?: Filtre } } }) => ({
          id: "c1",
          nom: "Marie",
          origine: "saisie",
          statut: "actif",
          clientId: "cl1",
          adresses: lues(a.select.adresses.where),
        })),
      },
      fait: { findMany: vi.fn(async () => []) },
      emailSuivi: { count: vi.fn(async () => 0) },
    };
    const r = await lireDonneesEmailSuivi(db as never, "r1", "c1");
    if (!r.ok) throw new Error("lecture attendue");
    expect(r.donnees.contact.adresses.map((a) => a.email)).not.toContain(PSEUDO);
    expect(destinataireDuSuivi(r.donnees)).not.toBe(PSEUDO);
    expect(destinataireDuSuivi(r.donnees)).toBe("vivante@exemple.fr");
  });

  it("lirePersonnesDuClient : la fiche n'affiche pas l'adresse effacée comme contactable", async () => {
    hoisted.prisma.clientContact.findMany.mockImplementation(
      async (a: { select: { adresses: { where?: Filtre } } }) => [
        {
          id: "c1",
          nom: "Marie",
          fonction: null,
          telephone: null,
          statut: "actif",
          estContactFacturation: false,
          oppositionIaLe: null,
          adresses: lues(a.select.adresses.where),
        },
      ],
    );
    hoisted.prisma.rencontreParticipant.groupBy.mockResolvedValue([]);
    hoisted.prisma.projetContact.findMany.mockResolvedValue([]);
    const [p] = await lirePersonnesDuClient("cl1");
    expect(p?.adresses.map((a) => a.email)).toEqual(["vivante@exemple.fr"]);
  });

  it("VueEmailSuivi : le compte d'adresses ignore les lignes effacées", () => {
    const src = readFileSync(
      join(process.cwd(), "src/components/admin/visio/VueEmailSuivi.tsx"),
      "utf8",
    );
    expect(src).toMatch(/adresses:\s*\{\s*where:\s*\{\s*effaceLe:\s*null\s*\}/);
  });
});
