// @vitest-environment node

/**
 * Un devis émis ou signé sous la v8 du gabarit se re-rend OCTET POUR OCTET après le passage en v9
 * (REFONTE-481, nouveau dessin charte v3). Les cas de `pieces-cas-481.spec-util.ts` par le composant
 * archivé, puis cinq exemplaires signés par `rendreExemplaireSigne`. Empreintes relevées sur le
 * gabarit v8 COURANT avant toute retouche (horloge figée au 2026-11-05T10:00:00Z).
 *
 * ⛔ Si une empreinte rougit, NE PAS la mettre à jour : c'est le rendu d'une pièce déjà émise ou
 * signée qui vient de changer (archive `devis.v8.tsx`, module partagé, polices, react-pdf).
 */

import { createHash } from "node:crypto";
import React from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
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

import { registerPdfTestFontsFallback } from "../../register-pdf-test-fonts";
import { rendreExemplaireSigne } from "../../signature/exemplaire-signe";
import { gabaritArchive } from "../archives";
import { versionGabaritCourante } from "../gabarit-versions";
import type { DevisData } from "../devis";
import { CAS_DEVIS_481 } from "./pieces-cas-481.spec-util";

/** Empreintes (SHA-256 du PDF). ⛔ Ne jamais mettre à jour. */
const EMPREINTES: Readonly<Record<string, string>> = {
  "1-ligne": "acbb65a913cf0d50cdaa8189309da8c8d3ad196f5b78c72948dca81b8f201d28",
  "3-lignes": "2f9e9ca066ab4411a0fc634418d4c7d9320502dab2f6473bf9c788acf36291f2",
  "12-lignes": "f27a8f33bf1fd2e254ea6543d8cf0a8875469ee32c2a09af97d5d7fcc388e809",
  "40-lignes": "8349c5fca792d7d4c941101f9f953c0ec9dd9fec74a4729fa6eaa1d73ffd408c",
  "noms-longs": "a94a20c000562e76e8f19b7c47f68b0a835f794c14c3b375585dfc785fd8862c",
  "adresse-longue": "085683e9390e3828976a985d3e6ea48a00e9fe62756bb21d125aade76c466111",
  "multi-tva-remise": "b5ef40086d5230edc44c3e308b302a6e3cbd423aab907f993d3d1d5d5a3675be",
  financement: "ab2d04b99e902920510eb89ccf2567076e31e99853725077c4013294ca829b96",
  "conditions-longues": "61e5db76ce905946910f091a2f8bf95a2871a6e5be7d5dbe47f8260403c4dc18",
  "6-chiffres": "55803fe3b1197b17eae9af166ce1f1d5b7a2a0411c779d3220d7f1b840fb9bb8",
  formules: "0726412b040ed4767c4581ff79748eb2c083bed7a691b7df93c3d3bc8a8c2ed9",
  "siret-nda-absents": "e6b88fdc93fe7d5b9246a947ffe29e1f01b6aceee97ea9d56a93d889b8e658ef",
  "particulier-franchise": "807ef871922a3c4f8f19476ebb02c884c544942e05271aa791b7c0198a9f80a5",
  copie: "9c3215df6ebf2d088ccaa41a9f800ca028a9ad9db666972309edeb845dfab697",
  signe: "aab97fd41f1e7ef9c0c10a81ad5e50f720f6e0d63543da6d8a23ced5555761f7",
  essai: "f50f89332849d4e23c9fcddb129a32c7a84c04c8543a2d07b3bf019754749257",
};
const EMPREINTES_SIGNES: Readonly<Record<string, string>> = {
  classique: "97a1acc914040a112d0403ad09a195f8a81073cecd3f00ae4a92d86649b95fc2",
  conditions: "84a3de9ef521a688e2f85311f75086ef888de44205817420b0eb7dc5e349abe5",
  formules: "96565aad872a7180e5396c2c25e6f801158abd49d972cc6e28e09eeaf7ffcf75",
  manuscrit: "bb9c7fa347099472d8e13b7ed258b84297a97ab1d8005f3b2b9d7bd99929604f",
  enLigne: "d68eb667f8ce8a4e65ebf54d13ff2092a9fdf81b607cef57eae48a63f433c04b",
};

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

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

async function exemplaire(data: DevisData, modalite: Record<string, unknown>) {
  findUnique.mockResolvedValueOnce({
    numero: data.numero,
    type: "devis",
    metadata: {
      renderData: JSON.parse(JSON.stringify({ data, identite: data.identite, gabaritVersion: 8 })),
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

const cas = (nom: string): DevisData => CAS_DEVIS_481.find(([n]) => n === nom)![1];

const SIGNES: ReadonlyArray<readonly [string, string, Record<string, unknown>]> = [
  ["classique", "1-ligne", {}],
  ["conditions", "conditions-longues", {}],
  ["formules", "formules", {}],
  [
    "manuscrit",
    "1-ligne",
    { methode: "papier_scanne", signatureSha256: "a".repeat(64), verseParNom: "Personne d'essai" },
  ],
  ["enLigne", "1-ligne", { provider: "docuseal" }],
];

describe("🔴 un devis émis ou signé sous la v8 se re-rend à l'identique", () => {
  it("la v8 est archivée et la version courante est postérieure", () => {
    expect(gabaritArchive("devis", 8)).not.toBeNull();
    expect(versionGabaritCourante("devis")).toBeGreaterThan(8);
  });

  for (const [nom, data] of CAS_DEVIS_481) {
    it(`v8 ${nom} : mêmes octets`, async () => {
      const Composant = gabaritArchive("devis", 8) as unknown as React.ComponentType<{
        data: DevisData;
      }>;
      const buf = await renderToBuffer(
        React.createElement(Composant, { data }) as React.ReactElement<DocumentProps>,
      );
      expect(sha(buf)).toBe(EMPREINTES[nom]);
    }, 60_000);
  }

  for (const [nom, casNom, modalite] of SIGNES) {
    it(`v8 exemplaire signé ${nom} : mêmes octets`, async () => {
      const r = await exemplaire(cas(casNom), modalite);
      expect(r.ok, r.ok ? "" : r.message).toBe(true);
      if (!r.ok) return;
      expect(sha(r.buffer)).toBe(EMPREINTES_SIGNES[nom]);
    }, 60_000);
  }
});
