// @vitest-environment node

/**
 * REFONTE-486 — une convention (v13), une convention tripartite (v10), un contrat-cadre (v4) ou une
 * lettre de mission (v3) émis AVANT le dessin accepté se rejouent OCTET POUR OCTET. Les empreintes
 * ont été relevées par ce même test sur les gabarits en service, avant toute retouche.
 *
 * ⛔ Si une empreinte rougit, NE PAS la mettre à jour : c'est l'exemplaire d'une pièce signée qui
 * vient de changer.
 */

import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.fn();
const findMany = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    documentGenere: { findUnique: (...a: unknown[]) => findUnique(...a) },
    documentSignature: { findMany: (...a: unknown[]) => findMany(...a) },
  },
}));
vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { registerPdfTestFontsFallback } from "@/server/qualiopi/documents/register-pdf-test-fonts";
import { rendreExemplaireSigne } from "@/server/qualiopi/documents/signature/exemplaire-signe";

import {
  CONTRAT_486,
  CONTRAT_ORGANISME_486,
  CONVENTION_486,
  IDENTITE_486,
  TRIPARTITE_486,
  lettre486,
} from "./cas-486.spec-util";

/** Une lettre émise AVANT le dessin accepté : sa photo ne porte pas `dessin`. */
const { dessin: _dessin, ...LETTRE_AVANT } = lettre486();

const CAS = [
  {
    nom: "convention v13",
    type: "convention",
    version: 13,
    data: CONVENTION_486,
    parties: ["client", "axionia"],
    sha: "f7267da76dd5fdcfe6e32e1d78e127b2fb9de6119c2643587c681f5db9679350",
  },
  {
    // REFONTE-507 — la phrase de la garantie figée : le seuil « 10 000 € » porte une espace fine.
    nom: "convention v13, Journée IA",
    type: "convention",
    version: 13,
    data: { ...CONVENTION_486, journeeIa: true },
    parties: ["client", "axionia"],
    sha: "c5ae2cc68d7e5de77c655a5e5418b0eb3b58cffbee09cfb156db8e0edcf132f7",
  },
  {
    nom: "convention tripartite v10",
    type: "convention_tripartite",
    version: 10,
    data: TRIPARTITE_486,
    parties: ["client", "financeur", "axionia"],
    sha: "879026033dab444db990e3bfc03b0d8c21382f3318fe022cd69b2dc837b36409",
  },
  {
    nom: "contrat-cadre v4 indépendant",
    type: "contrat_sous_traitance",
    version: 4,
    data: CONTRAT_486,
    parties: ["sous_traitant", "axionia"],
    sha: "4f5c63dd32db2491b5403c8be67eec9163fd5787e35e6b7da066bb546d153f71",
  },
  {
    nom: "contrat-cadre v4 organisme",
    type: "contrat_sous_traitance",
    version: 4,
    data: CONTRAT_ORGANISME_486,
    parties: ["sous_traitant", "axionia"],
    sha: "367c42bc19cc12e7f051cbccb8d8990a3e20b792f6966e720e6e998832bf6d8e",
  },
  {
    nom: "lettre de mission v3",
    type: "lettre_mission",
    version: 3,
    data: LETTRE_AVANT,
    parties: ["formateur", "axionia"],
    sha: "f57e7e0ab30f6b377699237f9b498a1ef9e86cf8a4dc6fad97c729fb0294e759",
  },
];

beforeAll(() => {
  registerPdfTestFontsFallback();
  vi.useFakeTimers({ toFake: ["Date"] });
});
beforeEach(() => {
  vi.setSystemTime(new Date("2026-11-05T10:00:00Z"));
});
afterAll(() => {
  vi.useRealTimers();
});

async function exemplaire(cas: (typeof CAS)[number]) {
  findUnique.mockResolvedValueOnce({
    numero: cas.data.numero,
    type: cas.type,
    metadata: {
      renderData: JSON.parse(
        JSON.stringify({ data: cas.data, identite: IDENTITE_486, gabaritVersion: cas.version }),
      ),
    },
    client: null,
    session: null,
  });
  findMany.mockResolvedValueOnce(
    cas.parties.map((partie, i) => ({
      partie,
      signataireNom: `Signataire ${partie}`,
      signataireQualite: "Représentant",
      signeAt: new Date(Date.UTC(2026, 10, 5, 9, 15 + i)),
      selfHash: String(i).repeat(64),
      methode: "trace",
      signatureKey: null,
      imagePurgeeAt: null,
      hashVersion: 1,
      choixOffre: null,
      choixOffreSha256: null,
    })),
  );
  return rendreExemplaireSigne("doc-id");
}

describe("🔴 REFONTE-486 — les pièces déjà émises se rejouent à l'identique", () => {
  for (const cas of CAS) {
    it(`${cas.nom} — mêmes octets qu'avant le dessin accepté`, async () => {
      const r = await exemplaire(cas);
      expect(r.ok, r.ok ? "" : r.message).toBe(true);
      if (!r.ok) return;
      expect(createHash("sha256").update(r.buffer).digest("hex")).toBe(cas.sha);
    }, 120_000);
  }
});
