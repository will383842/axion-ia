// @vitest-environment node

/**
 * Un devis signé sous la v7 du gabarit se re-rend OCTET POUR OCTET après le passage en v8
 * (nouveau dessin, charte v2). Cinq cas : classique, conditions particulières, formules, signatures
 * sur papier numérisé, signatures en ligne (DocuSeal). Les empreintes ont été relevées par ce même
 * test sur le gabarit v7 COURANT, avant toute retouche de `devis.tsx` et de `base-layout.tsx`
 * (horloge figée au 2026-11-05T10:00:00Z : le PDF embarque sa date de création).
 *
 * ⛔ Si une empreinte rougit, NE PAS la mettre à jour : c'est l'exemplaire d'une pièce
 * signée qui vient de changer (archive `devis.v7.tsx`, module partagé, polices, react-pdf).
 */

import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.fn();
const findMany = vi.fn();
const findFirst = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    documentGenere: { findUnique: (...a: unknown[]) => findUnique(...a) },
    documentSignature: { findMany: (...a: unknown[]) => findMany(...a) },
    devis: { findFirst: (...a: unknown[]) => findFirst(...a) },
  },
}));
vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { registerPdfTestFontsFallback } from "@/server/qualiopi/documents/register-pdf-test-fonts";
import { rendreExemplaireSigne } from "@/server/qualiopi/documents/signature/exemplaire-signe";
import { versionGabaritCourante } from "@/server/qualiopi/documents/templates/gabarit-versions";
import { gabaritArchive } from "@/server/qualiopi/documents/templates/archives";
import { offreFictive } from "@/server/qualiopi/devis/offre-fixtures.spec-util";
import { vueFormules } from "@/server/qualiopi/devis/vue-formules";

const IDENTITE = {
  raisonSociale: "Axion-IA SAS",
  nda: "84421234567",
  qualiopi: "",
  siret: "12345678901234",
  adresseSiege: "1 rue de la Paix, 42000 Saint-Étienne",
  adresseExercice: "1 rue de la Paix, 42000 Saint-Étienne",
  email: "contact@axion-ia.com",
  telephone: "",
  site: "https://www.axion-ia.com",
};

const DATA_CLASSIQUE = {
  numero: "AXI-DEV-2026-014",
  dateEmission: "05/11/2026",
  dateValidite: "05/12/2026",
  identite: IDENTITE,
  client: {
    raisonSociale: "SCI Invest Sun",
    siret: "98765432100011",
    adresse: "10 avenue du Client",
  },
  lignes: [{ designation: "Atelier IA — 2 jours", quantite: 1, prixUnitaireHtCents: 280000 }],
  regimeTva: "assujetti",
  tauxTvaStandardPercent: 20,
};

const DATA_CONDITIONS = {
  ...DATA_CLASSIQUE,
  numero: "AXI-DEV-2026-015",
  conditionsParticulieres:
    "Les ateliers ont lieu dans les locaux du client.\n\nLe client fournit un accès réseau.",
  phrasePrimaute: "En cas de contradiction, les conditions particulières priment sur les CGV.",
};

const offre = () => {
  const o = offreFictive();
  o.achat!.phases = [
    { rang: 1, libelle: "Acompte", pourcentage: 30, declencheur: "signature" },
    { rang: 2, libelle: "Solde", pourcentage: 70, declencheur: "livraison" },
  ];
  o.achat!.lignes = [{ libelle: "Ligne A", quantite: 1, prixHtCents: 100000, tauxTvaBps: 2000 }];
  o.abonnement!.preavisMois = 2;
  o.abonnement!.engagementMois = 12;
  o.servicesTiers = [
    { nom: "Serveur dédié", obligatoire: true, estimationHtCents: 1500, rythme: "mensuel" },
  ];
  o.plafondAConfirmer = { montantHtCents: 50000, texte: "Frais d'infrastructure" };
  return o;
};

const DATA_FORMULES: Record<string, unknown> = {
  ...DATA_CLASSIQUE,
  numero: "AXI-DEV-2026-016",
  lignes: [],
  formules: vueFormules(offre()),
};

/** Empreintes des devis rendus sous la v7, relevées AVANT la v8. ⛔ Ne jamais mettre à jour. */
const EMPREINTES_V7 = {
  classique: "7f2811a9466cc25eaa8dac96e6e17462b7135242dc6a451da21f2a6d587e8ddf",
  conditions: "67f4926ba0a0a0fc12d7f23a8565c8536e4194b24d929e95dde98d5df25f2eec",
  formules: "54efb3e8484dee89e4b156810ebbc4d682a2a10809fffae1e39401527dcda288",
  manuscrit: "b9d3303347f6bbde05a52e76740f59863573900df0778bb9b048956c1a7e6053",
  enLigne: "1fa8eefc4fa0b68644e81b39f55a2d48c42c63c6afe7f6c08a27c5667ca5830e",
} as const;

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

/** Ce qui change d'une modalité de signature à l'autre. */
type Modalite = Record<string, unknown>;

async function exemplaire(data: Record<string, unknown>, version: number, modalite: Modalite = {}) {
  findUnique.mockResolvedValueOnce({
    numero: data["numero"],
    type: "devis",
    metadata: {
      renderData: JSON.parse(JSON.stringify({ data, identite: IDENTITE, gabaritVersion: version })),
    },
    client: null,
    session: null,
  });
  findMany.mockResolvedValueOnce(
    ["client", "axionia"].map((partie, i) => ({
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
      ...modalite,
    })),
  );
  findFirst.mockResolvedValue(null);
  return rendreExemplaireSigne("doc-id");
}

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

describe("🔴 un devis signé sous la v7 se re-rend à l'identique", () => {
  const CAS: ReadonlyArray<
    readonly [keyof typeof EMPREINTES_V7, Record<string, unknown>, Modalite?]
  > = [
    ["classique", DATA_CLASSIQUE],
    ["conditions", DATA_CONDITIONS],
    ["formules", DATA_FORMULES],
    [
      "manuscrit",
      DATA_CLASSIQUE,
      {
        methode: "papier_scanne",
        signatureSha256: "a".repeat(64),
        verseParNom: "Personne d'essai",
      },
    ],
    ["enLigne", DATA_CLASSIQUE, { provider: "docuseal" }],
  ];

  for (const [nom, data, modalite] of CAS) {
    it(`v7 ${nom} — mêmes octets qu'avant le passage en v8`, async () => {
      const r = await exemplaire(data, 7, modalite);
      expect(r.ok, r.ok ? "" : r.message).toBe(true);
      if (!r.ok) return;
      expect(sha(r.buffer)).toBe(EMPREINTES_V7[nom]);
    }, 60_000);
  }

  it("la v7 est archivée : la version courante est la v8", () => {
    expect(versionGabaritCourante("devis")).toBe(8);
    expect(gabaritArchive("devis", 7)).not.toBeNull();
  });
});
