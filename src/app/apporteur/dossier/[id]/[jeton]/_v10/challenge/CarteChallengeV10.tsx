// La carte d'UN challenge (lots 5-E5 et 5-E6) : la règle publiée, puis ce qui est déjà arrivé à cet apporteur.
// Montants lus tels quels, en totaux ; « Premiers pas » et les niveaux à chaque vente disent l'ajout, calculé
// par `lignesDesNiveaux2027` seul. Rien n'est additionné ni promis ici. Une marche
// non atteinte reste neutre, quelle que soit sa distance. « Prime enregistrée » : seulement quand la prime
// existe, et UNE fois, au niveau le plus haut. Aucun montant sans ses conditions. La date interne « validable à
// partir de » n'est jamais montrée.
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-encart";
import type { MarcheAvancement } from "@/features/apporteurs-reseau/challenge-avancement";
import {
  lignesDesNiveaux2027,
  ventesSansTrou,
} from "@/features/apporteurs-reseau/challenge-lignes";
import {
  jourEnLettres,
  jourParisDe,
  montantEnLettres,
  periodeEnLettres,
} from "@/features/apporteurs-reseau/challenge-regles";

import { LienInerte } from "../../_vues/LienInerte";
import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { Carte } from "../blocs/Carte";
import {
  attenteDesNiveaux,
  conditionsPremiersPas,
  ligneNiveau,
  totalDesNiveaux,
  periodeDeLaPersonne,
  premierDuMois,
  TEXTES_CHALLENGE_V10 as T,
} from "../textes-v10/challenge";
import { primeTient } from "./avancement";
import type { ChallengeVu } from "./lecture";
import { RelevePersonnel } from "./RelevePersonnel";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

const enJour = (j: string) => jourEnLettres(j, true);

/** Ce que dit un niveau : le plus haut porte la prime et sa date ; les autres, leur seul virement. */
function mention(m: MarcheAvancement, plusHaut: boolean, aujourdhui: string, titrePrime: string) {
  if (m.verseeLe)
    return {
      titre: plusHaut ? titrePrime : T.niveauAtteint,
      date: T.versee(enJour(m.verseeLe)),
    };
  if (!plusHaut) return { titre: T.niveauAtteint, date: null };
  return {
    titre: titrePrime,
    date:
      m.verseeAuPlusTard && m.verseeAuPlusTard >= aujourdhui
        ? T.aVerser(enJour(m.verseeAuPlusTard))
        : null,
  };
}

export function CarteChallengeV10({
  c,
  contexte,
  commun = false,
}: {
  c: ChallengeVu;
  contexte: ContexteEspace;
  /** Les phrases communes à tous les challenges sont déjà écrites au-dessus des cartes. */
  commun?: boolean;
}) {
  const { vue, paliers, acceptation, aAccepter } = c;
  const indisponible = c.avancement === "indisponible";
  const ligne = c.avancement === "indisponible" ? null : c.avancement;
  const atteintes = new Map(
    (ligne?.marches ?? []).filter((m) => m.etat !== "neutre").map((m) => [m.marche, m]),
  );
  const plusHaut = Math.max(0, ...atteintes.keys());
  // Prime réglée par un lot (ou lecture en panne) : aucune date de virement n'est dite.
  const sansDate = c.recompenses === null || c.recompenses.length > 0;
  // Un lot n'est annoncé que si la prime se lit ET tient encore : commission annulée, compte en cours de
  // vérification ou relevé illisible, rien n'est dit.
  const lots = primeTient(ligne) ? (c.recompenses ?? []) : [];
  const premiersPas = c.genre === "premiers_pas";
  // Étapes passées, et toujours la Carte de l'année : seuls les niveaux atteints sont montrés, jamais le
  // suivant. La règle reste dite en une phrase.
  const etapesPassees = c.genre === "carte_annee" || ligne?.typeLigne === "etapes_passees";
  // Ce que chaque vente ajoute : « Premiers pas », ou un niveau à chaque vente.
  const enAjouts = premiersPas || ventesSansTrou(paliers ?? []);
  const lignes = lignesDesNiveaux2027(paliers ?? []);
  const dernier = lignes.at(-1);
  // Prime du mois comprise : ce que chaque niveau vaut pour cette personne.
  const comprise = ligne?.primeComprise;
  const marcheDe = new Map((ligne?.marches ?? []).map((m) => [m.marche, m]));
  const attente = attenteDesNiveaux(comprise);
  const total = dernier
    ? totalDesNiveaux(vue.produit, dernier, marcheDe.get(lignes.length), comprise)
    : null;
  // Suspendu : la mention remplace les niveaux, qui promettraient encore un montant.
  const montres = vue.suspendu
    ? null
    : etapesPassees
      ? (paliers?.filter((p) => atteintes.has(p.marche)) ?? null)
      : paliers;
  // « Premiers pas » : la période est celle de la personne, jamais celle du challenge entier.
  const debutLe = (premiersPas ? ligne?.periode.debutLe : null) ?? vue.debutLe;
  const finPrevue = (premiersPas ? ligne?.periode.finLe : null) ?? vue.finLe;
  // Arrêté : seules comptent les ventes jusqu'à l'arrêt, la période écrite s'y arrête aussi.
  const finLe = c.arreteLe && c.arreteLe < finPrevue ? c.arreteLe : finPrevue;
  const phrases = phrasesDeLEncart(
    premiersPas
      ? { ...vue, debutLe, finLe, paiementJusquAu: null }
      : c.genre === "carte_annee"
        ? { ...vue, finLe }
        : vue,
  );
  // La prime est-elle déjà dite « enregistrée » sur son niveau ? Sinon elle l'est sous les niveaux.
  const corrigee = !!ligne?.corrigee;
  // Constatée mais pas encore validée : elle ne se dit pas « enregistrée ».
  const aValider = ligne?.prime?.etat === "enregistree";
  const titrePrime = aValider ? T.enVerification : T.primeEnregistree;
  const diteSurUnNiveau = !corrigee && !!montres?.some((p) => p.marche === plusHaut);
  const primeADire =
    !diteSurUnNiveau &&
    ligne !== null &&
    ligne.totalEnregistreHtCents !== null &&
    ["enregistree", "validee", "versee"].includes(ligne.prime?.etat ?? "");
  const versement = ligne?.versement;
  const dateDeLaPrime = sansDate
    ? null
    : versement?.verseeLe
      ? T.versee(enJour(versement.verseeLe))
      : versement?.verseeAuPlusTard && versement.verseeAuPlusTard >= c.aujourdhui
        ? T.aVerser(enJour(versement.verseeAuPlusTard))
        : null;
  // Avenant refusé avant la publication : dit à la place d'une « vérification » sans fin.
  const avenant =
    ligne?.avenantRequis && !vue.suspendu && !c.arreteLe
      ? c.aujourdhui <= ligne.periode.finLe
        ? T.avenant(enJour(ligne.periode.finLe))
        : T.avenantPasse(enJour(ligne.periode.finLe))
      : null;
  const titre = `titre-challenge-${vue.id}`;
  const href = lienDocument(contexte, `/challenge/reglement/${vue.id}`);
  // Sans relevé, la fin de la personne n'est pas connue : celle du challenge ne la remplace pas.
  const moment = c.arreteLe
    ? T.arrete(enJour(c.arreteLe))
    : vue.suspendu
      ? c.suspenduLe
        ? T.suspenduLe(enJour(c.suspenduLe))
        : T.suspendu
      : c.moment === "fini"
        ? premiersPas && !ligne
          ? null
          : T.fini(enJour(finPrevue))
        : c.moment === "a_venir"
          ? T.aVenir
          : T.enCours;
  const lien = (texte: string) =>
    href ? (
      <a href={href} className={LIEN}>
        {texte} →
      </a>
    ) : (
      <p className="py-2 text-[18px] font-bold">
        <LienInerte texte={texte} />
      </p>
    );
  return (
    <Carte>
      <section aria-labelledby={titre} data-challenge={vue.id}>
        {moment ? <p className="text-fg-soft text-[18px]">{moment}</p> : null}
        <h3 id={titre} className="text-fg text-[22px] leading-tight font-extrabold">
          {vue.titre}
        </h3>
        {premiersPas && ligne ? (
          <p className="text-fg mt-2 text-[18px] font-bold">
            {periodeDeLaPersonne(c.dureeJours, debutLe, finLe)}
          </p>
        ) : null}
        {montres ? (
          <>
            {etapesPassees && !premiersPas ? (
              <p className="text-fg mt-2 text-[18px] leading-relaxed">
                {premierDuMois(phrases.principale)}
              </p>
            ) : premiersPas ? null : (
              <p className="text-fg-soft mt-2 text-[18px]">
                {T.periode(periodeEnLettres(debutLe, finLe))}
              </p>
            )}
            {enAjouts ? <p className="text-fg mt-2 text-[18px]">{T.primesEnPlus}</p> : null}
            {/* Atteint à la contresignature : un fait, sans somme. */}
            {premiersPas && ligne ? (
              <p className="text-fg mt-3 text-[18px] font-bold" data-contrat-signe="">
                ✓ {T.contratSigne}
              </p>
            ) : null}
            <ol className="mt-3 grid gap-2">
              {montres.map((p) => {
                const atteinte = atteintes.get(p.marche) ?? null;
                const dit = atteinte
                  ? mention(atteinte, p.marche === plusHaut && !corrigee, c.aujourdhui, titrePrime)
                  : null;
                return (
                  <li
                    key={p.marche}
                    data-marche={
                      atteinte ? (atteinte.verseeLe ? "versee" : "enregistree") : "neutre"
                    }
                    className={`rounded-xl border p-3 text-[18px] ${atteinte ? "border-success text-fg border-2" : "border-border text-fg-soft"}`}
                  >
                    <span>
                      {enAjouts
                        ? ligneNiveau(
                            vue.produit,
                            lignes[p.marche - 1]!,
                            marcheDe.get(p.marche),
                            comprise,
                          )
                        : T.palier(p.seuil, montantEnLettres(p.montantHtCents))}
                    </span>
                    {dit ? (
                      <span className="block font-bold" data-coche="">
                        ✓ {dit.titre}
                        {dit.date && !sansDate ? (
                          <span className="block font-normal">{dit.date}</span>
                        ) : null}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ol>
            {attente ? <p className="text-fg mt-3 text-[18px]">{attente}</p> : null}
            {enAjouts && !etapesPassees && total ? (
              <p className="text-fg mt-3 text-[18px] font-extrabold">{total}</p>
            ) : null}
            {premiersPas ? (
              <div className="text-fg-soft mt-2 grid gap-1 text-[18px] leading-relaxed">
                {conditionsPremiersPas(vue.faits?.prixMinimumCents, c.dureeJours).map((x) => (
                  <p key={x}>{x}</p>
                ))}
                {vue.nonCumulAuReglement ? <p>{T.nonCumul}</p> : null}
                <p>{T.faitFoi}</p>
              </div>
            ) : /* La phrase de la règle porte déjà ses conditions. */ etapesPassees ? null : (
              <p className="text-fg-soft mt-2 text-[18px] leading-relaxed">
                {commun
                  ? vue.paiementJusquAu
                    ? T.limitePaiement(enJour(vue.paiementJusquAu))
                    : null
                  : T.conditions(
                      vue.paiementJusquAu ? enJour(vue.paiementJusquAu) : null,
                      !enAjouts,
                    )}
                {vue.prixMinimum ? ` ${T.prixMinimum}` : null}
                {vue.nonCumulAuReglement ? ` ${T.nonCumul}` : null}
              </p>
            )}
          </>
        ) : (
          <p className="text-fg mt-2 text-[18px] leading-relaxed">
            {premierDuMois(phrases.principale)}
          </p>
        )}
        {commun ? null : (
          <p className="text-fg-soft mt-2 text-[18px]">
            {aAccepter ? T.rassuranceAccord : phrases.rassurance}
          </p>
        )}
        {!commun && ligne?.cumulMention && !vue.nonCumulAuReglement ? (
          <p className="text-fg-soft mt-2 text-[18px]">{T.cumul}</p>
        ) : null}
        {lots.map((r, i) => (
          <p key={i} data-recompense="" className="text-fg mt-3 text-[18px] font-bold">
            {T.recompense(r.libelle)}
            {r.remiseLe ? (
              <span className="block font-normal">{T.remise(enJour(r.remiseLe))}</span>
            ) : null}
            <span className="block font-normal">{T.recompenseRegle}</span>
          </p>
        ))}
        {ligne && ligne.totalEnregistreHtCents !== null ? (
          <p className="text-fg mt-3 text-[18px] font-bold">
            {T.total(montantEnLettres(ligne.totalEnregistreHtCents))}
          </p>
        ) : null}
        {primeADire ? (
          <p data-prime-dite="" className="text-fg mt-2 text-[18px] font-bold">
            {aValider ? "" : "✓ "}
            {titrePrime}
            {dateDeLaPrime ? <span className="block font-normal">{dateDeLaPrime}</span> : null}
          </p>
        ) : null}
        {aValider ? <p className="text-fg mt-2 text-[18px]">{T.montantPeutChanger}</p> : null}
        {corrigee ? <p className="text-fg mt-2 text-[18px]">{T.corrigee}</p> : null}
        {ligne?.suspendue ? (
          <p className="text-fg mt-2 text-[18px] font-bold">{T.suspendue}</p>
        ) : null}
        {ligne?.surSaFacture ? <p className="text-fg mt-2 text-[18px]">{T.surSaFacture}</p> : null}
        {avenant ? <p className="text-fg mt-3 text-[18px] font-bold">{avenant}</p> : null}
        {ligne?.prime?.etat === "non_retenue" ? (
          <p className="text-fg mt-3 text-[18px] font-bold">{T.refusee}</p>
        ) : null}
        {ligne?.prime?.etat === "en_verification" && !avenant ? (
          <p className="text-fg mt-3 text-[18px] font-bold">{T.enVerification}</p>
        ) : null}
        {indisponible ? <p className="text-fg mt-3 text-[18px]">{T.indisponible}</p> : null}
        {ligne && c.moment !== "a_venir" ? (
          <RelevePersonnel
            lignes={ligne.releve.lignes}
            nombre={ligne.releve.nombre}
            debutLe={debutLe}
            finLe={finLe}
          />
        ) : null}
        {acceptation.demandee && acceptation.accepteLe ? (
          <p className="text-fg-soft mt-3 text-[18px]">
            {T.accepte(enJour(jourParisDe(acceptation.accepteLe)))}
          </p>
        ) : null}
        {aAccepter ? <p className="text-fg mt-3 text-[18px]">{T.accordDemande}</p> : null}
        <div className="mt-2">{lien(aAccepter ? T.accepter : T.lireReglement)}</div>
      </section>
    </Carte>
  );
}
