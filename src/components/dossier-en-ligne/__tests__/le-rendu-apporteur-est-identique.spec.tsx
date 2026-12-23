// FAC-10 — Les composants du dossier en ligne sortent dans `components/dossier-en-ligne/`
// (textes passés en paramètre). Les écrans apporteurs rendent EXACTEMENT le même HTML :
// les rendus de référence ont été figés sur `main` avant l'extraction.
import { describe, expect, it, vi } from "vitest";

// `useParams` vide : hors d'un espace personnel, la coquille ne rend pas le lien « Besoin
// d'aide ? » — le rendu de référence reste donc identique (le lien a son test : `aide.spec.tsx`).
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  useParams: () => ({}),
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/actions", () => ({ deposerPieceAction: vi.fn() }));
vi.mock("@/app/apporteur/dossier/retrouver/actions", () => ({ demanderLienEspace: vi.fn() }));

import REFERENCE from "./rendus-apporteur-reference.json";
import { rendus } from "./_rendus";

// Le rendu de `DepotPiece` porte la date du jour (`max` du champ « Date de délivrance ») :
// l'horloge est figée à la date des références, sinon le test rougit à minuit UTC.
// Seul `Date` est simulé (pas les minuteries), et l'horloge est restaurée aussitôt.
const JOUR_DES_REFERENCES = new Date("2026-10-11T12:00:00Z");

function rendusALaDateDesReferences() {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(JOUR_DES_REFERENCES);
  try {
    return rendus();
  } finally {
    vi.useRealTimers();
  }
}

// Le bloc des liens légaux de l'espace (ajouté après les références) : présent une fois sur la coquille
// AVEC titre, absent ailleurs ; retiré avant la comparaison pour que tout le RESTE reste comparé octet
// pour octet. Son contenu est verrouillé par `_communs/__tests__/liens-legaux-sans-fuite.spec.tsx`.
const BLOC_LIENS_LEGAUX = /<div data-liens-legaux=""[^>]*>.*?<\/a><\/div>/gs;
const AVEC_LIENS_LEGAUX = new Set(["coquilleAvecTitre"]);

function sansLiensLegaux(cas: string, html: string): string {
  const attendus = AVEC_LIENS_LEGAUX.has(cas) ? 1 : 0;
  const trouves = html.match(BLOC_LIENS_LEGAUX) ?? [];
  if (trouves.length !== attendus)
    throw new Error(`${cas} : ${trouves.length} bloc(s) de liens légaux, ${attendus} attendu(s)`);
  return html.replace(BLOC_LIENS_LEGAUX, "");
}

describe("rendu apporteur identique, octet pour octet", () => {
  const actuels = Object.fromEntries(
    Object.entries(rendusALaDateDesReferences()).map(([cas, html]) => [
      cas,
      sansLiensLegaux(cas, html),
    ]),
  );
  it("les mêmes cas sont figés", () => {
    expect(Object.keys(actuels).sort()).toEqual(Object.keys(REFERENCE).sort());
  });
  it.each(Object.keys(REFERENCE))("%s", (cas) => {
    expect(actuels[cas]).toBe((REFERENCE as Record<string, string>)[cas]);
  });
});
