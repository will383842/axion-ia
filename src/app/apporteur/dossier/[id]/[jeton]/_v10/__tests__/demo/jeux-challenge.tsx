/** Jeux INVENTÉS de l'écran « Challenge » du nouvel espace (essais et captures). */
import type {
  LigneAvancement,
  MarcheAvancement,
} from "@/features/apporteurs-reseau/challenge-avancement";
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";

import type { ChallengeVu } from "../../challenge/lecture";
import { VueChallengeV10 } from "../../VueChallengeV10";

export const APPORTEUR = "aaaaaaaa-0000-4000-8000-000000000001";
export const BASE = `/apporteur/dossier/${APPORTEUR}/jeton-essai`;

export const DECEMBRE: VueEncartChallenge = {
  id: "c-dec",
  titre: "Challenge de décembre",
  produit: "journee-ia",
  seuil: 10,
  primeHtCents: 123400,
  debutLe: "2026-12-01",
  finLe: "2026-12-31",
  paiementJusquAu: "2027-03-31",
  affiche: { cartes: [{ cle: "virement", params: { jours: 30, repere: "seuil" } }] },
};

export const ligne = (p: Partial<LigneAvancement> = {}): LigneAvancement => ({
  challengeId: "c-dec",
  titre: "Challenge de décembre",
  typeLigne: "marches",
  periode: { debutLe: "2026-12-01", finLe: "2026-12-31", libelle: null, close: false },
  releve: { nombre: 0, lignes: [] },
  marches: [],
  prime: null,
  totalEnregistreHtCents: null,
  cumulMention: false,
  ...p,
});

export const marche = (
  n: number,
  seuil: number,
  montantHtCents: number,
  p: Partial<MarcheAvancement> = {},
): MarcheAvancement => ({
  marche: n,
  seuil,
  montantHtCents,
  etat: "neutre",
  validableAPartirDe: null,
  verseeAuPlusTard: null,
  verseeLe: null,
  ...p,
});

export const vu = (p: Partial<ChallengeVu> = {}): ChallengeVu => ({
  vue: DECEMBRE,
  moment: "en_cours",
  arreteLe: null,
  aujourdhui: "2026-12-20",
  paliers: [{ marche: 1, seuil: 10, montantHtCents: 123400 }],
  acceptation: { demandee: false },
  aAccepter: false,
  avancement: null,
  recompenses: [],
  replie: false,
  ...p,
});

export const GAGNE = vu({
  moment: "fini",
  aujourdhui: "2027-01-20",
  avancement: ligne({
    totalEnregistreHtCents: 123400,
    prime: { etat: "validee" } as LigneAvancement["prime"],
    // Forme rendue par `challenge-avancement` : la date est sur le niveau, jamais dans `versement`.
    marches: [marche(1, 10, 123400, { etat: "atteinte", verseeAuPlusTard: "2027-02-11" })],
  }),
});

export function ecran({
  affiche = DECEMBRE,
  c = null,
  aAccepter = [],
  indisponible = false,
  suiviEnPanne = false,
}: {
  affiche?: VueEncartChallenge | null;
  c?: ChallengeVu | readonly ChallengeVu[] | null;
  aAccepter?: Array<{ id: string; titre: string }>;
  indisponible?: boolean;
  suiviEnPanne?: boolean;
} = {}) {
  const liste = c === null ? null : [c].flat();
  return (
    <VueChallengeV10
      contexte={{ mode: "apporteur", id: APPORTEUR, jeton: "jeton-essai", base: BASE }}
      base={BASE}
      affiche={{
        enCours: affiche,
        aVenir: null,
        ...(indisponible ? { indisponible: true as const } : {}),
      }}
      challenges={liste}
      aAccepter={aAccepter}
      suiviEnPanne={suiviEnPanne}
    />
  );
}
