/** Jeux INVENTÉS de « Premiers pas » : les trois écrans du nouvel espace (essais et captures). */
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";

import { ChallengeCourt } from "../../accueil/ChallengeCourt";
import { CarteChallengeV10 } from "../../challenge/CarteChallengeV10";
import type { ChallengeVu } from "../../challenge/lecture";
import { APPORTEUR, BASE, ecran, ligne, marche, vu } from "./jeux-challenge";

export const SIX: ReadonlyArray<readonly [number, number]> = [
  [1, 11000],
  [2, 22000],
  [3, 33000],
  [4, 44000],
  [8, 90000],
  [12, 170000],
];

export const paliersDe = (l: ReadonlyArray<readonly [number, number]>) =>
  l.map(([seuil, montantHtCents], i) => ({ marche: i + 1, seuil, montantHtCents }));

export function premiersPas({
  niveaux = SIX,
  dureeJours = 100,
  finLe = "2031-06-20",
  atteints = 0,
  prime = null as string | null,
  surLigne = {},
  surVue = {},
  surVu = {},
}: {
  niveaux?: ReadonlyArray<readonly [number, number]>;
  dureeJours?: number;
  finLe?: string;
  atteints?: number;
  prime?: string | null;
  surLigne?: Parameters<typeof ligne>[0];
  surVue?: Partial<VueEncartChallenge>;
  surVu?: Partial<ChallengeVu>;
} = {}): ChallengeVu {
  const paliers = paliersDe(niveaux);
  const vue: VueEncartChallenge = {
    id: "c-pp",
    titre: "Premiers pas essai",
    produit: "journee-ia",
    seuil: paliers[0]!.seuil,
    primeHtCents: paliers[0]!.montantHtCents,
    debutLe: "2031-01-01",
    finLe: "2031-12-31",
    paiementJusquAu: "2032-02-15",
    affiche: null,
    niveaux: paliers.map(({ seuil, montantHtCents }) => ({ seuil, montantHtCents })),
    faits: { prixMinimumCents: 123400 } as NonNullable<VueEncartChallenge["faits"]>,
    ...surVue,
  };
  return vu({
    genre: "premiers_pas",
    vue,
    paliers,
    dureeJours,
    aujourdhui: "2031-04-10",
    avancement: ligne({
      periode: { debutLe: "2031-03-12", finLe, libelle: null, close: false },
      marches: paliers.map((p) =>
        marche(p.marche, p.seuil, p.montantHtCents, {
          etat: p.marche <= atteints ? "atteinte" : "neutre",
        }),
      ),
      prime: prime ? ({ etat: prime } as never) : null,
      totalEnregistreHtCents:
        atteints > 0 && prime !== "non_retenue" ? paliers[atteints - 1]!.montantHtCents : null,
      ...surLigne,
    }),
    ...surVu,
  });
}

const contexte = { mode: "apporteur" as const, id: APPORTEUR, jeton: "jeton-essai", base: BASE };

export const accueil = (c: ChallengeVu) => <ChallengeCourt vue={c.vue} contexte={contexte} c={c} />;
export const carte = (c: ChallengeVu) => <CarteChallengeV10 c={c} contexte={contexte} />;
export const page = (c: ChallengeVu) => ecran({ c, affiche: null });
export const TROIS_ECRANS = { accueil, carte, page } as const;
