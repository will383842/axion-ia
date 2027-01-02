// Le challenge en bref sur l'Accueil : titre, état, ses dates, UNE ligne de montant (le premier niveau pas
// encore atteint) et « Voir le challenge ». Tout le reste (niveaux, conditions, règlement) est sur la page du
// challenge. Serveur. Chaque valeur vient de la même vue que cette page : rien n'est calculé ici.
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { lignesDesNiveaux } from "@/features/apporteurs-reseau/challenge-encart";
import {
  lignesDesNiveaux2027,
  ventesSansTrou,
} from "@/features/apporteurs-reseau/challenge-lignes";
import {
  jourEnLettres,
  LIBELLE_PRODUIT,
  LIBELLE_PRODUIT_PLURIEL,
  montantEnLettres,
  periodeEnLettres,
} from "@/features/apporteurs-reseau/challenge-regles";

import { LienInerte } from "../../_vues/LienInerte";
import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import type { ChallengeVu } from "../challenge/lecture";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";
import {
  duAu,
  ligneNiveau,
  periodeDeLaPersonne,
  TEXTES_CHALLENGE_V10 as C,
} from "../textes-v10/challenge";

const insecable = (t: string) => t.replace(/ (?=€|HT)/g, "\u00a0");

export function ChallengeCourt({
  vue,
  contexte,
  c = null,
}: {
  vue: VueEncartChallenge;
  contexte: ContexteEspace;
  /** Ce qui est arrivé à cette personne ; nul : suivi éteint, la règle publiée seule. */
  c?: ChallengeVu | null;
}) {
  const href = lienDocument(contexte, "/challenge");
  const ligne = c && c.avancement !== "indisponible" ? c.avancement : null;
  const premiersPas = c?.genre === "premiers_pas";
  // Sans relevé, la fin de la personne n'est pas connue : celle du challenge ne la remplace pas.
  const finInconnue = premiersPas && !ligne;
  const fini = !!c && ((c.moment === "fini" && !finInconnue) || c.arreteLe !== null);
  const finPrevue = (premiersPas ? ligne?.periode.finLe : undefined) ?? vue.finLe;
  const etat = !c
    ? null
    : c.arreteLe
      ? C.arrete(jourEnLettres(c.arreteLe, true))
      : vue.suspendu
        ? C.suspendu
        : c.moment === "fini"
          ? finInconnue
            ? null
            : C.fini(jourEnLettres(finPrevue, true))
          : c.moment === "a_venir"
            ? C.aVenir
            : C.enCours;
  const dates = premiersPas
    ? ligne
      ? periodeDeLaPersonne(c.dureeJours, ligne.periode.debutLe, finPrevue)
      : null
    : vue.reserve
      ? fini
        ? null
        : C.votrePeriode(periodeEnLettres(vue.debutLe, vue.finLe))
      : duAu(vue.debutLe, vue.finLe).replace(/^du/, "Du");
  return (
    <div className="sb-bloc h-full" data-fond="safran" data-challenge-court={vue.id}>
      <h2 className="font-extrabold">{vue.titre}</h2>
      {etat ? <p>{etat}</p> : null}
      {dates ? <p>{dates}</p> : null}
      <Montant vue={vue} c={c} fini={fini} />
      {/* La restriction du règlement suit le montant, sur chaque écran. */}
      {vue.nonCumulAuReglement ? <p>{C.nonCumul}</p> : null}
      {href ? (
        <a
          href={href}
          className="bg-mocha text-mocha-fg focus-visible:outline-mocha mt-auto inline-flex min-h-[48px] items-center self-start rounded-full px-5 font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid"
        >
          {T.voirChallenge} →
        </a>
      ) : (
        <p className="mt-auto font-bold">
          <LienInerte texte={T.voirChallenge} />
        </p>
      )}
    </div>
  );
}

/**
 * La ligne unique. Suspendu : aucune. Avenant attendu ou prime refusée : la phrase qui le dit, jamais un
 * montant promis. Sinon le premier niveau pas encore atteint ; plus rien à gagner : le total enregistré.
 */
function Montant({
  vue,
  c,
  fini,
}: {
  vue: VueEncartChallenge;
  c: ChallengeVu | null;
  fini: boolean;
}) {
  if (vue.suspendu) return null;
  const ligne = c && c.avancement !== "indisponible" ? c.avancement : null;
  const premiersPas = c?.genre === "premiers_pas";
  const dire = (x: string) => <p className="font-bold">{x}</p>;
  if (premiersPas && ligne?.avenantRequis && !c.arreteLe) {
    const le = jourEnLettres(ligne.periode.finLe, true);
    return dire((c.aujourdhui <= ligne.periode.finLe ? C.avenant : C.avenantPasse)(le));
  }
  if (ligne?.prime?.etat === "non_retenue") return dire(C.refusee);
  const niveaux = vue.niveaux && vue.niveaux.length > 1 ? vue.niveaux : null;
  const paliers = c?.paliers ?? vue.niveaux?.map((n, i) => ({ marche: i + 1, ...n })) ?? [];
  const atteints = new Set(
    (ligne?.marches ?? []).filter((m) => m.etat !== "neutre").map((m) => m.marche),
  );
  // « Premiers pas » et les niveaux : une prime déjà là n'empêche pas de dire le suivant.
  const aNiveaux =
    (premiersPas || c?.genre === undefined) && ligne?.typeLigne !== "etapes_passees" && !fini;
  if (aNiveaux && (premiersPas || niveaux)) {
    const liste = premiersPas ? paliers : niveaux!;
    const rang = liste.findIndex((_, i) => !atteints.has(i + 1));
    if (rang >= 0) {
      if (premiersPas || ventesSansTrou(liste)) {
        const marche = ligne?.marches.find((m) => m.marche === rang + 1);
        // Un niveau sans montant lisible ne dit aucun montant.
        if (!marche?.sansMontant)
          return dire(
            ligneNiveau(
              vue.produit,
              lignesDesNiveaux2027(liste)[rang]!,
              marche,
              ligne?.primeComprise,
            ),
          );
      } else return dire(lignesDesNiveaux(vue.produit, liste)[rang]!);
    }
  } else if (aNiveaux && !ligne?.prime) {
    const unite = (vue.seuil === 1 ? LIBELLE_PRODUIT : LIBELLE_PRODUIT_PLURIEL)[vue.produit];
    return dire(`${vue.seuil} ${unite}\u00a0: ${montantEnLettres(vue.primeHtCents)} HT`);
  }
  const total = ["enregistree", "validee", "versee"].includes(ligne?.prime?.etat ?? "")
    ? ligne!.totalEnregistreHtCents
    : null;
  if (total !== null) return dire(insecable(C.total(montantEnLettres(total))));
  return ligne?.prime?.etat === "en_verification" ? dire(C.enVerification) : null;
}
