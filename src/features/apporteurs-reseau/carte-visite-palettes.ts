import { type PaletteFiche, jetonsFiche } from "@/lib/equipe/palette";

/**
 * Les trois palettes de la carte (valeurs de la maquette validée). `vif` vient de `palette.ts` pour les
 * deux palettes de personne (parité testée) ; le neutre est la brique et le safran de la charte.
 */
export type ClePalette = PaletteFiche | "neutre";

export interface PaletteCarte {
  vif: string;
  clair: string;
  sol: string;
  solc: string;
  tendre: string;
  fond: string;
  nuit: string;
  halo: string;
}

const NEUTRE: PaletteCarte = {
  vif: "#b23f16",
  clair: "#eb8560",
  sol: "#ffb000",
  solc: "#ffd27a",
  tendre: "#f5e3d8",
  fond: "#faf8f3",
  nuit: "#2a2520",
  halo: "rgba(255,176,0,.5)",
};

export const PALETTES_CARTE: Readonly<Record<ClePalette, PaletteCarte>> = {
  collaboratrice: {
    vif: jetonsFiche("collaboratrice").accent,
    clair: "#d97bb0",
    sol: "#e5a419",
    solc: "#f2c867",
    tendre: "#ffcfb0",
    fond: "#fff3e6",
    nuit: "#2a0d22",
    halo: "rgba(217,123,176,.8)",
  },
  collaborateur: {
    vif: jetonsFiche("collaborateur").accent,
    clair: "#6fbf8c",
    sol: "#bcc93c",
    solc: "#d6df7a",
    tendre: "#d4efb4",
    fond: "#f7f9ee",
    nuit: "#0e2217",
    halo: "rgba(111,191,140,.62)",
  },
  neutre: NEUTRE,
};

/** Ce que la carte (recto, verso, aperçu, PDF) retient : couleur, accord de la mention, et si l'accord est connu. */
export interface ApparenceCarte {
  cle: ClePalette;
  accord: "f" | "m";
  /** `false` : ni la page ni l'apporteur n'ont tranché (carte neutre, accord « m » par défaut pour la mention). */
  connu: boolean;
}

/**
 * Priorité (décision de Will du 13/12/2026) : 1. `presenteeComme` de la fiche (même hors ligne) ; 2. l'accord choisi
 * par l'apporteur dans l'onglet Supports (`choix`, EXPLICITE : « f » ou « m », sinon ignoré) ; 3. neutre.
 * Jamais de déduction par le prénom (prénoms épicènes).
 */
export function apparenceCarte(
  fiche: { palette: PaletteFiche | null; accordPage: "f" | "m" | "n" },
  choix: string | null | undefined,
): ApparenceCarte {
  if (fiche.palette)
    return {
      cle: fiche.palette,
      accord: fiche.palette === "collaboratrice" ? "f" : "m",
      connu: true,
    };
  if (fiche.accordPage === "f" || fiche.accordPage === "m")
    return {
      cle: fiche.accordPage === "f" ? "collaboratrice" : "collaborateur",
      accord: fiche.accordPage,
      connu: true,
    };
  if (choix === "f" || choix === "m")
    return {
      cle: choix === "f" ? "collaboratrice" : "collaborateur",
      accord: choix,
      connu: true,
    };
  return { cle: "neutre", accord: "m", connu: false };
}

/** Couleurs fixes de la carte (celles de la maquette, communes aux trois palettes) : aperçu HTML et PDF. */
export const COULEURS_FIXES_CARTE = {
  /** Ivoire du texte clair, du bord de l'arche et des pictos. */
  papier: "#f7f3ea",
  /** Texte courant du verso et de la mention. */
  encre: "#1a1815",
  /** Noir chaud : fond du recto, mention, modules du QR. */
  nuit: "#14100e",
  /** Trait ondulé sous le prénom. */
  corail: "#eb8560",
  /** Trait orange sous « Transformez ». */
  orange: "#ff5a1f",
  /** Adresse du site, toujours en brique de la marque. */
  brique: "#b23f16",
  blanc: "#ffffff",
} as const;
