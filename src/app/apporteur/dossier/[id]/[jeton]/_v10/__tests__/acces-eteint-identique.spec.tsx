/**
 * Lot DS-13 — interrupteur ÉTEINT = rendu identique à main, au caractère près.
 * L'instantané `acces-eteint-main.json` a été produit depuis le code de origin/main (avant ce lot) ;
 * ce test rend les mêmes écrans éteints et compare le HTML. Pour le régénérer (seulement depuis un
 * arbre de main) : ACCES_ECRIRE_INSTANTANE=1.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Refonte 2027 : la clé « porte-apporteur » est allumée (lot 11) : ces tests forcent l'ancienne page par le mock de
// `@/lib/refonte/choix`.
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_id: string, meta: unknown) => meta,
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  redirect: vi.fn(),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "f" }) }));
vi.mock("next/font/google", () => ({ Manrope: () => ({ variable: "f" }) }));
vi.mock("@/app/globals.css", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: new Proxy({}, { get: () => vi.fn() }) }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(),
  etatLienDossier: vi.fn(async () => ({ expire: true, versionLien: 1 })),
}));
vi.mock("../../actions-lien-expire", () => ({ demanderNouveauLien: vi.fn() }));
// Porte allumée en version 2027 (lot 11) : ces tests gardent l'ANCIENNE page, celle du retour arrière. La nouvelle est
// couverte par `retrouver/page.spec.tsx` et `tests/unit/refonte/landings-portes.spec.tsx`.
vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: async () => false }));
vi.mock("@/app/apporteur/dossier/retrouver/actions", () => ({ demanderLienEspace: vi.fn() }));

import * as layout from "@/app/apporteur/layout";
import RetrouverPage from "@/app/apporteur/dossier/retrouver/page";

import { LienExpire } from "../../LienExpire";
import DossierIntrouvable from "../../not-found";
import Page from "../../page";

const CHEMIN = "src/app/apporteur/dossier/[id]/[jeton]/_v10/__tests__/acces-eteint-main.json";
const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const html = (n: React.ReactElement | null) => (n ? renderToStaticMarkup(n) : "");

async function rendreTout(): Promise<Record<string, string>> {
  const meta = (
    "generateMetadata" in layout
      ? (layout as unknown as { generateMetadata: () => unknown }).generateMetadata()
      : (layout as unknown as { metadata: unknown }).metadata
  ) as { title: string };
  return {
    titreLayout: String(meta.title),
    notFound: html(<DossierIntrouvable />),
    retrouver: html(await RetrouverPage({ searchParams: Promise.resolve({}) })),
    retrouverDeconnecte: html(
      await RetrouverPage({ searchParams: Promise.resolve({ deconnecte: "1" }) }),
    ),
    lienExpire: html(<LienExpire id={ID} jeton="x" />),
    pageExpiree: html(await Page({ params: Promise.resolve({ id: ID, jeton: "x" }) })),
  };
}

beforeEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
});

describe("interrupteur éteint : identique à main", () => {
  it("not-found, retrouver (avec et sans deconnecte=1), écran expiré, titre du layout", async () => {
    const rendu = await rendreTout();
    if (process.env.ACCES_ECRIRE_INSTANTANE === "1") {
      writeFileSync(CHEMIN, JSON.stringify(rendu, null, 2) + "\n");
    }
    expect(existsSync(CHEMIN)).toBe(true);
    const attendu = JSON.parse(readFileSync(CHEMIN, "utf8")) as Record<string, string>;
    expect(rendu).toEqual(attendu);
  });
});
