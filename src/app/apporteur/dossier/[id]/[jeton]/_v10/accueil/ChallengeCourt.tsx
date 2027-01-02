// Le challenge en bref sur l'Accueil : titre, nombre, montant, lien vers le règlement. Les conditions restent
// sur la page du challenge, sauf « Premiers pas », dit ici en entier mais en court ; le règlement fait foi.
// Serveur. Chaque valeur vient de la règle publiée.
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { lignesDesNiveaux, MENTION_SUSPENDU } from "@/features/apporteurs-reseau/challenge-encart";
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
import { Trophee } from "../blocs/dessins";
import { primeTient } from "../challenge/avancement";
import type { ChallengeVu } from "../challenge/lecture";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";
import {
  attenteDesNiveaux,
  conditionsPremiersPas,
  ligneNiveau,
  totalDesNiveaux,
  periodeDeLaPersonne,
  TEXTES_CHALLENGE_V10 as C,
} from "../textes-v10/challenge";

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
  const href = lienDocument(contexte, `/challenge/reglement/${vue.id}`);
  const niveaux = vue.niveaux && vue.niveaux.length > 1 ? vue.niveaux : null;
  // Mêmes conditions que la page du challenge (`VueChallengeV10`) : le montant publié n'est montré que tant
  // que rien n'est arrivé et que la prime reste à portée ; ensuite, le total enregistré, lu tel quel.
  const ligne = c && c.avancement !== "indisponible" ? c.avancement : null;
  const premiersPas = c?.genre === "premiers_pas";
  // Sans relevé, la fin de la personne n'est pas connue : celle du challenge ne la remplace pas.
  const finInconnue = premiersPas && !ligne;
  const fini = !!c && ((c.moment === "fini" && !finInconnue) || c.arreteLe !== null);
  const publiee =
    !vue.suspendu &&
    c?.genre === undefined &&
    ligne?.typeLigne !== "etapes_passees" &&
    !fini &&
    !ligne?.prime;
  const total =
    ligne && ["enregistree", "validee", "versee"].includes(ligne.prime?.etat ?? "")
      ? ligne.totalEnregistreHtCents
      : null;
  const finPrevue = (premiersPas ? ligne?.periode.finLe : undefined) ?? vue.finLe;
  const paliers = c?.paliers ?? vue.niveaux?.map((n, i) => ({ marche: i + 1, ...n })) ?? [];
  const enAjouts = premiersPas || ventesSansTrou(niveaux ?? []);
  const lignes = lignesDesNiveaux2027(premiersPas ? paliers : (niveaux ?? []));
  const cochees = new Set(
    (ligne?.marches ?? []).filter((m) => m.etat !== "neutre").map((m) => m.marche),
  );
  // Plus rien à portée : seules les ventes acquises restent écrites, aucun montant encore à gagner.
  const aPortee = !fini && ligne?.prime?.etat !== "non_retenue";
  const dernier = aPortee ? lignes.at(-1) : undefined;
  const ventes = lignes
    .map((l, i) => ({ ...l, marche: i + 1, cochee: premiersPas && cochees.has(i + 1) }))
    .filter((l) => aPortee || l.cochee);
  // Prime du mois comprise : ce que chaque niveau vaut pour cette personne.
  const comprise = ligne?.primeComprise;
  const marcheDe = new Map((ligne?.marches ?? []).map((m) => [m.marche, m]));
  const attente = attenteDesNiveaux(comprise);
  const totalNiveaux = dernier
    ? totalDesNiveaux(vue.produit, dernier, marcheDe.get(lignes.length), comprise)
    : null;
  const etat = !c
    ? null
    : c.arreteLe
      ? C.arrete(jourEnLettres(c.arreteLe, true))
      : vue.suspendu
        ? null
        : c.moment === "fini"
          ? finInconnue
            ? null
            : C.fini(jourEnLettres(finPrevue, true))
          : c.moment === "a_venir"
            ? C.aVenir
            : C.enCours;
  const avenant =
    premiersPas && ligne?.avenantRequis && !vue.suspendu && !c?.arreteLe
      ? (c!.aujourdhui <= ligne.periode.finLe ? C.avenant : C.avenantPasse)(
          jourEnLettres(ligne.periode.finLe, true),
        )
      : null;
  const alertes = [
    ligne?.prime?.etat === "non_retenue" ? C.refusee : null,
    (ligne?.prime?.etat === "en_verification" && !ligne.avenantRequis) ||
    (premiersPas && ligne?.prime?.etat === "enregistree")
      ? C.enVerification
      : null,
    avenant,
    primeTient(ligne) && c?.recompenses?.length ? C.recompenseRegle : null,
    ligne?.suspendue ? C.suspendue : null,
    ligne?.corrigee ? C.corrigee : null,
    c?.avancement === "indisponible" ? C.indisponible : null,
  ].filter((x) => x !== null);
  const totalDit = premiersPas ? (ligne?.totalEnregistreHtCents ?? null) : total;
  // Un accord déjà donné n'est plus réclamé.
  const accordAttendu =
    vue.acceptationRequise && !(c?.acceptation.demandee && c.acceptation.accepteLe);
  const enLignes = premiersPas || (publiee && enAjouts && !!niveaux);
  return (
    <div className="sb-bloc h-full" data-fond="safran" data-challenge-court={vue.id}>
      <h2 className="font-extrabold">{vue.titre}</h2>
      {etat ? <p>{etat}</p> : null}
      {vue.reserve && !fini ? (
        <p className="font-bold">{C.votrePeriode(periodeEnLettres(vue.debutLe, vue.finLe))}</p>
      ) : null}
      {premiersPas && ligne ? (
        <p className="font-bold">
          {periodeDeLaPersonne(c.dureeJours, ligne.periode.debutLe, finPrevue)}
        </p>
      ) : null}
      {vue.suspendu ? (
        <p className="leading-relaxed">{MENTION_SUSPENDU}</p>
      ) : enLignes ? (
        <>
          <p>{C.primesEnPlus}</p>
          <ul className="grid gap-1 font-bold">
            {ventes.map((l) => (
              <li key={l.seuil}>
                {l.cochee ? (
                  <span data-coche="">
                    <span aria-hidden="true">✓ </span>
                    <span className="sr-only">{C.niveauAtteint} : </span>
                  </span>
                ) : null}
                {ligneNiveau(vue.produit, l, marcheDe.get(l.marche), comprise)}
              </li>
            ))}
          </ul>
          {attente ? <p>{attente}</p> : null}
          {totalNiveaux ? <p className="font-extrabold">{totalNiveaux}</p> : null}
        </>
      ) : !publiee ? null : niveaux ? (
        <ul className="grid gap-1 font-bold">
          {lignesDesNiveaux(vue.produit, niveaux).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      ) : (
        <>
          <p className="font-bold">
            {vue.seuil}{" "}
            {vue.seuil === 1 ? LIBELLE_PRODUIT[vue.produit] : LIBELLE_PRODUIT_PLURIEL[vue.produit]}
          </p>
          <p className="text-[length:var(--sb-chiffre)] leading-none font-extrabold">
            {montantEnLettres(vue.primeHtCents)} HT
          </p>
        </>
      )}
      {totalDit === null ? null : (
        <p className="font-extrabold">{C.total(montantEnLettres(totalDit))}</p>
      )}
      {alertes.map((a) => (
        <p key={a}>{a}</p>
      ))}
      {premiersPas && !vue.suspendu
        ? conditionsPremiersPas(vue.faits?.prixMinimumCents, c.dureeJours).map((x) => (
            <p key={x}>{x}</p>
          ))
        : null}
      {vue.nonCumulAuReglement ? <p>{C.nonCumul}</p> : null}
      <p>{T.reglementFaitFoi}</p>
      {accordAttendu ? <p>{C.accordDemande}</p> : null}
      {href ? (
        <a
          href={href}
          className="bg-mocha text-mocha-fg focus-visible:outline-mocha inline-flex min-h-[48px] items-center self-start rounded-full px-5 font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid"
        >
          {T.lireReglement} →
        </a>
      ) : (
        <p className="font-bold">
          <LienInerte texte={T.lireReglement} />
        </p>
      )}
      <span className="mt-auto self-end">
        <Trophee className="static! z-0! w-20" />
      </span>
    </div>
  );
}
