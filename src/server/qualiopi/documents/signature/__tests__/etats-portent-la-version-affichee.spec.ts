/** Les lectures qui servent un écran de signature rendent, avec le texte, la version de CE texte. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { documentGenere: bd } }));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Organisme d'essai" }),
}));

import {
  lireContratsTravailConsole,
  lireContratsTravailDuFormateur,
} from "../contrat-travail-queries";
import {
  lireEtatSignatureLettreMissionConsole,
  lireLettresMissionDuFormateur,
} from "../lettre-mission-queries";
import { mentionCompleteDocument, type VersionMentionDocument } from "../mentions-document";
import { circuitPour } from "../parties-requises";
import { lireEtatSignatureReleve, lireEtatSignatureReleveConsole } from "../releve-queries";
import type { PartieSignataire } from "../document-signature-hash";

const T = "22222222-2222-4222-8222-222222222222";
const PIECE = {
  id: "33333333-3333-4333-8333-333333333333",
  numero: "AXI-1",
  statutSignature: "en_attente",
  metadata: {},
  createdAt: new Date("2026-12-01T00:00:00Z"),
  trainerId: T,
  trainer: { contratType: "cdi" },
  signatures: [],
  session: {
    id: "s",
    numero: "AXI-SES-1",
    titreSession: "Session d'essai",
    formateurPrincipalId: T,
    coFormateurs: [],
    sessionFormateurs: [],
  },
};

beforeEach(() => {
  bd.findFirst.mockResolvedValue(PIECE);
  bd.findMany.mockResolvedValue([PIECE]);
});

interface Etat {
  mentions: string[];
  mentionVersion: string;
}
const CAS: Array<[string, string, PartieSignataire, () => Promise<Etat | null | undefined>]> = [
  ["relevé, formateur", "releve_connexion", "formateur", () => lireEtatSignatureReleve("s", T)],
  [
    "relevé, console",
    "releve_connexion",
    "responsable_pedagogique",
    () => lireEtatSignatureReleveConsole("s", "admin"),
  ],
  [
    "lettre, formateur",
    "lettre_mission",
    "formateur",
    async () => (await lireLettresMissionDuFormateur(T))[0],
  ],
  [
    "lettre, console",
    "lettre_mission",
    "axionia",
    () => lireEtatSignatureLettreMissionConsole("s", "admin"),
  ],
  [
    "contrat, salarié",
    "contrat_travail",
    "formateur",
    async () => (await lireContratsTravailDuFormateur(T))[0],
  ],
  [
    "contrat, console",
    "contrat_travail",
    "axionia",
    async () => (await lireContratsTravailConsole(T, "admin"))[0],
  ],
];

describe("texte et version concordent", () => {
  it.each(CAS)("%s", async (_nom, type, partie, lire) => {
    const etat = await lire();
    expect(etat?.mentionVersion).toBe("doc-v4");
    expect(etat?.mentions).toStrictEqual(
      mentionCompleteDocument(
        partie,
        {
          pieceLibelle: circuitPour(type)!.libelle,
          pieceNumero: "AXI-1",
          organisme: "Organisme d'essai",
        },
        true,
        false,
        etat!.mentionVersion as VersionMentionDocument,
      ),
    );
  });
});
