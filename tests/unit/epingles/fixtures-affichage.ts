import type { LigneEpingleLue } from "../../../src/server/epingles/affichage";

const ID = "0b8e1c2d-1111-4222-8333-444455556666";

/** Ligne « maison, sans personne » : source 1000×1500 (donc variantes sm 640 et md 960 seulement). */
export function ligneMaison(sur: Partial<LigneEpingleLue> = {}): LigneEpingleLue {
  return {
    visuelId: "vis_0b8e1c2d",
    index: 0,
    type: "epingle",
    chemin: "/fr/secteurs/btp_immobilier",
    sha256: "a".repeat(64),
    texteAlt:
      "Infographie verticale sur le chiffrage d'un chantier : trois étapes, du métré à l'envoi du devis au client.",
    legende: "Chiffrer un chantier sans y passer la soirée",
    texteInfographie: "Métré\nChiffrage\nDevis envoyé",
    personne: "aucune",
    recueLe: new Date("2026-12-02T10:00:00Z"),
    imageAsset: {
      id: ID,
      slug: `ia-btp-chiffrage-chantier-${ID.slice(0, 8)}`,
      filePath: `/image-bank/${ID}/image-md.webp`,
      fileHash: "b".repeat(64),
      width: 1000,
      height: 1500,
      licenseType: "cc-by-4.0",
      photographerName: null,
      photographerUrl: null,
      sourceUrl: null,
    },
    ...sur,
  };
}

export function ligneTiers(sur: Partial<LigneEpingleLue> = {}): LigneEpingleLue {
  const base = ligneMaison();
  return ligneMaison({
    imageAsset: {
      ...base.imageAsset,
      licenseType: "unsplash",
      photographerName: "Camille Durand",
      photographerUrl: "https://unsplash.com/@camilledurand",
      sourceUrl: "https://unsplash.com/photos/abc123",
    },
    ...sur,
  });
}

export function ligneWilliams(sur: Partial<LigneEpingleLue> = {}): LigneEpingleLue {
  const base = ligneMaison();
  return ligneMaison({
    personne: "williams",
    imageAsset: { ...base.imageAsset, licenseType: "all-rights-reserved" },
    ...sur,
  });
}
