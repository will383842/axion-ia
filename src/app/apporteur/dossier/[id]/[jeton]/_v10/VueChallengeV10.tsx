// L'écran « Challenge » du NOUVEL espace (lot 2-H4c, style B). SERVEUR, zéro JavaScript client.
//
// AUCUN CALCUL ICI. La règle vient de `modeleAffiche` (comme l'affiche de l'espace actuel) ; ce qui est
// arrivé à CET apporteur vient de `lireVosChallenges`, et son détail reste la carte de l'Accueil
// (`CarteChallengeV10`). La tête ne montre qu'un montant : la prime publiée tant que rien n'est arrivé,
// le total enregistré ensuite. Suspendu, arrêté, terminé ou refusé : aucune prime publiée en grand.
import { modeleAffiche } from "@/features/apporteurs-reseau/challenge-affiche";
import { LIBELLES_AFFICHE as L } from "@/features/apporteurs-reseau/challenge-affiche-libelles";
import type {
  LigneAvancement,
  MarcheAvancement,
} from "@/features/apporteurs-reseau/challenge-avancement";
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-encart";
import {
  lignesDesNiveaux2027,
  ventesSansTrou,
  type LigneDeNiveau,
} from "@/features/apporteurs-reseau/challenge-lignes";
import {
  jourEnLettres,
  LIBELLE_PRODUIT,
  LIBELLE_PRODUIT_PLURIEL,
  montantEnLettres,
} from "@/features/apporteurs-reseau/challenge-regles";

import type { AfficheEspace } from "../challenge/EncartChallenge";
import type { ContexteEspace } from "../_vues/contexte";

import { Bloc } from "./blocs/Bloc";
import { BlocTete, type FondTete } from "./blocs/BlocTete";
import { BoutonPrincipal } from "./blocs/BoutonPrincipal";
import { DateCalendrier } from "./blocs/DateCalendrier";
import { Trophee } from "./blocs/dessins";
import { EtatErreur } from "./blocs/EtatErreur";
import { Montant } from "./blocs/Montant";
import { Case, Mosaique } from "./blocs/Mosaique";
import { Pastille, type TonPastille } from "./blocs/Pastille";
import { CarteChallengeV10 } from "./challenge/CarteChallengeV10";
import { phrasesMemeJournee } from "./challenge/meme-journee";
import type { ChallengeVu } from "./challenge/lecture";
import { Icone } from "./icones";
import { TEXTES_ACCUEIL_V10 as A } from "./textes-v10/accueil";
import {
  attenteDesNiveaux,
  conditionsPremiersPas,
  ligneNiveau,
  totalDesNiveaux,
  periodeDeLaPersonne,
  premierDuMois,
  TEXTES_CHALLENGE_V10 as T,
} from "./textes-v10/challenge";
import { TEXTES_VUE_CHALLENGE_V10 as V } from "./textes-v10/vue-challenge";

const LIEN =
  "inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4";
const RESUME =
  "bg-paper text-fg flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-3 text-[18px] font-extrabold shadow-[var(--sb-ombre)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-[var(--color-mocha)] [&::-webkit-details-marker]:hidden";
const PRIME_ENREGISTREE: ReadonlySet<string> = new Set(["enregistree", "validee", "versee"]);

interface Entree {
  vue: VueEncartChallenge;
  /** Ce qui concerne cet apporteur ; nul : suivi éteint ou illisible, la règle seule est montrée. */
  c: ChallengeVu | null;
  /** Dans l'affiche du moment : l'affiche et son PDF sont proposés. */
  enAffiche: boolean;
  aVenir: boolean;
}

/** Un jour en feuille de calendrier : découpe d'affichage, rien n'est calculé. */
function Feuille({
  entete,
  jour,
  ton,
}: {
  entete: string;
  jour: string;
  ton: "brique" | "vert" | "safran";
}) {
  const [premier, ...reste] = jourEnLettres(jour, true).split(" ");
  return (
    <DateCalendrier
      entete={entete}
      jour={premierDuMois(premier ?? "")}
      mois={reste.join(" ")}
      ton={ton}
      petite
    />
  );
}

/** « 1ᵉʳ » dans le même mois ; sinon le mois (et l'année) sont dits aussi. */
function debutEnLettres(debutLe: string, finLe: string): string {
  const memeMois = debutLe.slice(0, 7) === finLe.slice(0, 7);
  const dit = jourEnLettres(debutLe, !memeMois);
  return premierDuMois(memeMois ? (dit.split(" ")[0] ?? dit) : dit);
}

/** Le résumé d'un repli natif : une carte et son chevron. */
function Resume({ children }: { children: React.ReactNode }) {
  return (
    <summary className={RESUME}>
      {children}
      <svg
        viewBox="0 0 24 24"
        className="text-terracotta size-6 shrink-0 group-open:rotate-180"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </summary>
  );
}

/** Hauteur de chaque niveau sur ordinateur : le rang, jamais une mesure de ce que fait la personne. */
const HAUTEURS = [
  "min-[1100px]:min-h-[84px]",
  "min-[1100px]:min-h-[116px]",
  "min-[1100px]:min-h-[148px]",
  "min-[1100px]:min-h-[180px]",
  "min-[1100px]:min-h-[212px]",
  "min-[1100px]:min-h-[244px]",
  "min-[1100px]:min-h-[276px]",
  "min-[1100px]:min-h-[308px]",
  "min-[1100px]:min-h-[340px]",
  "min-[1100px]:min-h-[372px]",
];

interface NiveauVu {
  marche: number;
  seuil: number;
  montantHtCents: number;
  atteint: boolean;
  versee: boolean;
  /** Ce que ce niveau ajoute ; lu seulement en « ajout par vente ». */
  ligne: LigneDeNiveau;
}

/** Les niveaux, du plus bas au plus haut : des totaux lus tels quels, ou ce que chaque vente ajoute. */
function Niveaux({
  niveaux,
  produit,
  surEncre,
  enAjouts,
  total,
  marches,
  comprise,
}: {
  niveaux: readonly NiveauVu[];
  produit: VueEncartChallenge["produit"];
  surEncre: boolean;
  enAjouts: boolean;
  /** Le dernier niveau, écrit en total sous les ajouts ; absent : plus rien à gagner. */
  total: LigneDeNiveau | undefined;
  /** Ce qui est arrivé à la personne, niveau par niveau, et la prime du mois comprise. */
  marches: ReadonlyMap<number, MarcheAvancement>;
  comprise: LigneAvancement["primeComprise"];
}) {
  const attente = attenteDesNiveaux(comprise);
  const dit = total
    ? totalDesNiveaux(produit, total, marches.get(niveaux.at(-1)?.marche ?? 0), comprise)
    : null;
  return (
    <div className="grid gap-2">
      <ol
        data-niveaux=""
        // Au-delà de six marches, elles ne tiennent plus côte à côte : cinq par rangée.
        className={`grid gap-2 min-[1100px]:items-end ${
          niveaux.length > 6
            ? "min-[1100px]:grid-cols-5"
            : "min-[1100px]:auto-cols-fr min-[1100px]:grid-flow-col"
        }`}
      >
        {niveaux.map((n, i) => (
          <li
            key={n.marche}
            data-niveau={n.atteint ? "atteint" : "neutre"}
            className={`flex min-h-[48px] flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl px-4 py-3 font-bold min-[1100px]:flex-col min-[1100px]:items-start ${HAUTEURS[Math.min(i, HAUTEURS.length - 1)]} ${
              n.atteint
                ? "text-ink bg-[var(--color-pep-vert-light)]"
                : surEncre
                  ? "bg-mocha-soft text-mocha-fg"
                  : "bg-mocha text-mocha-fg"
            }`}
          >
            <span
              className="inline-flex items-center gap-2"
              data-coche={n.atteint ? "" : undefined}
            >
              {n.atteint ? <Icone nom="coche" taille={22} /> : null}
              {n.atteint ? <span className="sr-only">{T.niveauAtteint} : </span> : null}
              {enAjouts
                ? ligneNiveau(produit, n.ligne, marches.get(n.marche), comprise)
                : `${n.seuil} ${(n.seuil === 1 ? LIBELLE_PRODUIT : LIBELLE_PRODUIT_PLURIEL)[produit]}`}
              {n.versee ? ` · ${V.niveauVerse}` : null}
            </span>
            {enAjouts || marches.get(n.marche)?.sansMontant ? null : (
              <span className="whitespace-nowrap">{montantEnLettres(n.montantHtCents)} HT</span>
            )}
          </li>
        ))}
      </ol>
      {attente ? <p>{attente}</p> : null}
      {!enAjouts ? <p>{V.totaux}</p> : dit ? <p className="font-extrabold">{dit}</p> : null}
    </div>
  );
}

function Tuile({ feuille, texte }: { feuille: React.ReactNode; texte: string }) {
  return (
    <Case largeur={4}>
      <Bloc fond="blanc">
        <div className="flex flex-wrap items-center gap-4">
          {feuille}
          <p className="min-w-0 flex-1 basis-40 font-bold">{texte}</p>
        </div>
      </Bloc>
    </Case>
  );
}

function Challenge({
  entree,
  rang,
  contexte,
  base,
  apresTete,
}: {
  entree: Entree;
  rang: number;
  contexte: ContexteEspace;
  base: string;
  /** Posé sous le bloc de tête de la première carte : il porte alors le titre de la page. */
  apresTete?: React.ReactNode;
}) {
  const { vue, c, enAffiche, aVenir } = entree;
  const ligne = c && c.avancement !== "indisponible" ? c.avancement : null;
  const premiersPas = c?.genre === "premiers_pas";
  const etapesPassees = c?.genre === "carte_annee" || ligne?.typeLigne === "etapes_passees";
  // Les mêmes conditions que la carte, à l'identique : elles ne font que lire la ligne.
  const enregistree =
    !!ligne &&
    ligne.totalEnregistreHtCents !== null &&
    PRIME_ENREGISTREE.has(ligne.prime?.etat ?? "");
  // Constatée mais pas encore validée : elle ne se dit pas « enregistrée ».
  const aValider = enregistree && ligne?.prime?.etat === "enregistree";
  const sansDate = !c || c.recompenses === null || c.recompenses.length > 0;
  // Même source que la carte : la date est sur le niveau atteint le plus haut ; `versement` ne la porte que
  // pour un montant corrigé ou un challenge suspendu.
  const atteintes = (ligne?.marches ?? []).filter((x) => x.etat !== "neutre");
  const plusHaute = atteintes.reduce<(typeof atteintes)[number] | null>(
    (a, b) => (a === null || b.marche > a.marche ? b : a),
    null,
  );
  const versement = ligne?.corrigee || vue.suspendu ? ligne?.versement : plusHaute;
  const verseeLe = sansDate ? null : (versement?.verseeLe ?? null);
  const aVerserLe =
    !sansDate &&
    !verseeLe &&
    versement?.verseeAuPlusTard &&
    versement.verseeAuPlusTard >= c.aujourdhui
      ? versement.verseeAuPlusTard
      : null;
  // Un niveau plus bas déjà viré : le total en grand n'est pas tout entier à venir.
  const partVersee = enregistree && !verseeLe && atteintes.some((x) => x.verseeLe !== null);
  const debutLe = (premiersPas ? ligne?.periode.debutLe : null) ?? vue.debutLe;
  const finPrevue = (premiersPas ? ligne?.periode.finLe : null) ?? vue.finLe;
  const finLe = c?.arreteLe && c.arreteLe < finPrevue ? c.arreteLe : finPrevue;
  const avenant =
    ligne?.avenantRequis && !vue.suspendu && !c?.arreteLe
      ? c!.aujourdhui <= ligne.periode.finLe
        ? T.avenant(jourEnLettres(ligne.periode.finLe, true))
        : T.avenantPasse(jourEnLettres(ligne.periode.finLe, true))
      : null;
  // « Premiers pas » sans relevé : la fin de la personne n'est pas connue.
  const finInconnue = premiersPas && !ligne;
  const fini = !!c && ((c.moment === "fini" && !finInconnue) || c.arreteLe !== null);
  // La prime publiée en grand : seulement tant que rien n'est arrivé et qu'elle reste à portée.
  const regle = !vue.suspendu && !premiersPas && !etapesPassees;
  const publiee = regle && !fini && !ligne?.prime;
  const m = regle ? modeleAffiche(vue) : null;
  // Les niveaux en images : ceux de la carte. Rien d'atteint et plus rien à portée : aucun montant.
  const paliers = c?.paliers ?? vue.niveaux?.map((n, i) => ({ marche: i + 1, ...n })) ?? [];
  const voirNeutres = regle && !c?.arreteLe && (publiee || enregistree);
  const parMarche = new Map(atteintes.map((x) => [x.marche, x]));
  const enAjouts = premiersPas || ventesSansTrou(paliers);
  const lignes = lignesDesNiveaux2027(paliers);
  // « Premiers pas » : tous les niveaux tant qu'ils restent à portée, même après une première prime.
  const aPortee = premiersPas ? !fini && ligne?.prime?.etat !== "non_retenue" : voirNeutres;
  const niveaux: NiveauVu[] =
    vue.suspendu || paliers.length < (premiersPas ? 1 : 2)
      ? []
      : paliers
          .map((p, i) => ({
            ...p,
            ligne: lignes[i]!,
            atteint: parMarche.has(p.marche),
            versee: !!parMarche.get(p.marche)?.verseeLe,
          }))
          .filter((p) => aPortee || (p.atteint && (premiersPas || enregistree)));
  // « Premiers pas » dit sa prime en mots, sous les dates : pas de grand montant.
  const montant = premiersPas
    ? null
    : enregistree
      ? montantEnLettres(ligne!.totalEnregistreHtCents!)
      : publiee
        ? montantEnLettres(vue.niveaux?.at(-1)?.montantHtCents ?? vue.primeHtCents)
        : null;
  const [etat, ton]: [string, TonPastille] = enregistree
    ? [verseeLe ? V.versee : aValider ? T.enVerification : T.primeEnregistree, "vert"]
    : c?.arreteLe
      ? [T.arrete(jourEnLettres(c.arreteLe, true)), "neutre"]
      : vue.suspendu
        ? [c?.suspenduLe ? T.suspenduLe(jourEnLettres(c.suspenduLe, true)) : T.suspendu, "brique"]
        : fini
          ? [T.fini(jourEnLettres(finPrevue, true)), "neutre"]
          : aVenir || c?.moment === "a_venir"
            ? [T.aVenir, "neutre"]
            : [T.enCours, "neutre"];
  const fond: FondTete = enregistree || fini || vue.suspendu ? "encre" : "safran";
  const taille = rang === 0 ? "geant" : "chiffre";
  const mots = vue.titre.trim().split(" ");
  const accent = mots.length > 1 ? mots.pop() : undefined;
  const cases =
    m && !vue.niveaux && m.seuil.dessiner && (publiee || enregistree) ? m.seuil.nombre : 0;
  const alertes = [
    aValider ? T.montantPeutChanger : null,
    enregistree && c?.arreteLe ? T.arrete(jourEnLettres(c.arreteLe, true)) : null,
    ligne?.prime?.etat === "non_retenue" ? T.refusee : null,
    ligne?.prime?.etat === "en_verification" && !avenant ? T.enVerification : null,
    avenant,
    ligne?.suspendue ? T.suspendue : null,
    ligne?.corrigee ? T.corrigee : null,
    ligne?.surSaFacture ? T.surSaFacture : null,
    c?.aAccepter ? T.accordDemande : null,
    c?.avancement === "indisponible" ? T.indisponible : null,
  ].filter((x): x is string => x !== null);
  // Un lot règle la prime : il est dit à côté du montant, comme sur la carte.
  const lots =
    ligne?.prime?.etat === "validee" || ligne?.prime?.etat === "versee"
      ? (c?.recompenses ?? [])
      : [];
  const reglement = `${base}/challenge/reglement/${vue.id}`;
  const affiche = enAffiche && !vue.suspendu && !premiersPas;
  const virement = m?.etapes[3];
  const delai = /^Sous (\d+) jours$/.exec(virement?.quand ?? "");
  // Les niveaux sont montrés un par un : la phrase ne les redit pas.
  const pour = m
    ? niveaux.length > 0
      ? // Plusieurs niveaux : aucun nombre, la phrase vaut pour tous.
        `Pour les ${LIBELLE_PRODUIT_PLURIEL[vue.produit]} ${m.hero.pour.apres.split(" Les niveaux :")[0]}`
      : `${m.hero.pour.avant} ${m.hero.pour.pastille} ${m.hero.pour.apres}`
    : null;

  return (
    <section aria-label={vue.titre} data-ecran-challenge={vue.id} className="mt-6 grid gap-3">
      <BlocTete
        fond={fond}
        titre={mots.join(" ")}
        {...(accent ? { accent } : {})}
        niveau={apresTete === undefined ? 2 : 1}
      >
        <div className="grid w-full min-w-0 gap-3">
          {finInconnue && c?.moment === "fini" && !c.arreteLe && !vue.suspendu ? null : (
            <Pastille mot={etat} ton={ton} icone={enregistree && !aValider ? "coche" : "horloge"} />
          )}
          {premiersPas && ligne ? (
            <p className="font-bold">
              {periodeDeLaPersonne(c!.dureeJours, ligne.periode.debutLe, finLe)}
            </p>
          ) : null}
          {enAjouts && !vue.suspendu ? <p>{T.primesEnPlus}</p> : null}
          {vue.suspendu || (etapesPassees && !premiersPas) ? (
            <p>{premierDuMois(phrasesDeLEncart({ ...vue, debutLe, finLe }).principale)}</p>
          ) : null}
          <div
            className={`grid gap-3 ${cases > 0 ? "min-[1240px]:grid-cols-2 min-[1240px]:items-center" : ""}`}
          >
            {cases > 0 && m ? (
              <div className="grid gap-3">
                <p className="font-bold">{m.hero.pour.pastille}</p>
                <ol aria-hidden="true" className="grid max-w-md grid-cols-5 gap-2" data-cases="">
                  {Array.from({ length: cases }, (_, i) => (
                    <li
                      key={i}
                      className={`flex min-h-[48px] items-center justify-center rounded-2xl text-[18px] font-extrabold ${
                        enregistree
                          ? "text-ink bg-[var(--color-pep-vert-light)]"
                          : "bg-mocha text-mocha-fg"
                      }`}
                    >
                      {enregistree ? "✓" : i + 1}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
            {montant ? (
              <div className="flex flex-wrap items-end justify-between gap-4">
                <Bloc
                  fond="encre"
                  className="min-w-0 flex-1 basis-60"
                  decor={
                    // Prime enregistrée : la date prend la place du dessin, comme sur la maquette.
                    enregistree ? null : (
                      <Trophee coupe="var(--color-pep-safran)" etoile="var(--color-mocha)" />
                    )
                  }
                >
                  <p data-montant="">
                    <Montant taille={taille} texte={montant} unite="HT" />
                  </p>
                  <p className="max-w-[32ch] font-bold">
                    {partVersee ? V.partVersee : enregistree || vue.niveaux ? V.enTout : V.uneFois}
                  </p>
                </Bloc>
                {enregistree && (verseeLe || aVerserLe) ? (
                  <div className="grid justify-items-center gap-1">
                    <span className="font-bold">
                      {verseeLe ? V.versee : partVersee ? V.reste : V.versement}
                    </span>
                    <Feuille
                      entete={verseeLe ? V.verseeLe : V.auPlusTard}
                      jour={(verseeLe ?? aVerserLe)!}
                      ton="vert"
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
          {niveaux.length > 0 ? (
            <Niveaux
              niveaux={niveaux}
              produit={vue.produit}
              surEncre={fond === "encre"}
              enAjouts={enAjouts}
              total={aPortee && !etapesPassees ? lignes.at(-1) : undefined}
              marches={new Map((ligne?.marches ?? []).map((x) => [x.marche, x]))}
              comprise={ligne?.primeComprise}
            />
          ) : null}
          {premiersPas && ligne && ligne.totalEnregistreHtCents !== null ? (
            <p className="font-extrabold">
              {T.total(montantEnLettres(ligne.totalEnregistreHtCents))}
              {verseeLe || aVerserLe ? (
                <span className="block font-normal">
                  {verseeLe
                    ? T.versee(jourEnLettres(verseeLe, true))
                    : T.aVerser(jourEnLettres(aVerserLe!, true))}
                </span>
              ) : null}
            </p>
          ) : null}
          {premiersPas && !vue.suspendu ? (
            <>
              {conditionsPremiersPas(vue.faits?.prixMinimumCents, c!.dureeJours).map((x) => (
                <p key={x}>{x}</p>
              ))}
              {vue.nonCumulAuReglement ? <p>{T.nonCumul}</p> : null}
              <p>{T.faitFoi}</p>
            </>
          ) : null}
          {publiee && pour ? <p data-pour="">{premierDuMois(pour)}</p> : null}
          {publiee && vue.prixMinimum ? <p>{T.prixMinimum}</p> : null}
          {publiee && vue.nonCumulAuReglement ? <p>{T.nonCumul}</p> : null}
          {lots.map((r, i) => (
            <p key={i} data-recompense="" className="font-bold">
              {T.recompense(r.libelle)}
              {r.remiseLe ? (
                <span className="block font-normal">
                  {T.remise(jourEnLettres(r.remiseLe, true))}
                </span>
              ) : null}
              <span className="block font-normal">{T.recompenseRegle}</span>
            </p>
          ))}
          {alertes.map((a) => (
            <p key={a} data-alerte="" className="font-bold">
              {a}
            </p>
          ))}
        </div>
      </BlocTete>
      {apresTete}

      {m && !fini ? (
        <Mosaique>
          <Tuile
            feuille={
              <Feuille entete={V.du(debutEnLettres(debutLe, finLe))} jour={finLe} ton="safran" />
            }
            texte={V.facturees}
          />
          {vue.paiementJusquAu ? (
            <Tuile
              feuille={<Feuille entete={V.auPlusTard} jour={vue.paiementJusquAu} ton="brique" />}
              texte={V.payees}
            />
          ) : null}
          {publiee && virement ? (
            <Tuile
              feuille={
                delai ? (
                  <DateCalendrier
                    entete={V.auPlusTard}
                    jour={delai[1]!}
                    mois={V.jours}
                    ton="vert"
                    petite
                  />
                ) : null
              }
              texte={virement.texte}
            />
          ) : null}
        </Mosaique>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <BoutonPrincipal href={reglement}>
          {c?.aAccepter ? T.accepter : premiersPas ? T.lireReglement : V.reglement}
        </BoutonPrincipal>
        {affiche ? (
          <>
            <a
              href={`${base}/challenge/affiche/${vue.id}`}
              target="_blank"
              rel="noopener"
              className={`${LIEN} text-terracotta-deep`}
            >
              {V.affiche}
            </a>
            <a
              href={`${base}/challenge/affiche/${vue.id}/pdf`}
              target="_blank"
              rel="noopener"
              className={`${LIEN} text-terracotta-deep`}
            >
              {L.ouvrirPdf}
            </a>
            <a
              href={`${base}/challenge/affiche/${vue.id}/pdf?dl=1`}
              className={`${LIEN} text-terracotta-deep`}
            >
              {L.telechargerPdf}
            </a>
          </>
        ) : null}
        <p className="font-bold">{T.libre}</p>
      </div>

      {c ? (
        <details data-detail="" className="group">
          <Resume>{V.detail}</Resume>
          <div className="mt-2">
            <CarteChallengeV10 c={c} contexte={contexte} />
          </div>
        </details>
      ) : null}
      {m ? (
        <details data-marche="" className="group">
          <Resume>{V.marche}</Resume>
          <Bloc fond="blanc" className="mt-2">
            <p>{m.seuil.note}</p>
            <ol className="grid gap-2">
              {m.etapes.map((e) => (
                <li key={e.numero}>
                  <b>{premierDuMois(e.quand)}</b> {e.texte}
                </li>
              ))}
            </ol>
            <ul className="grid gap-2">
              {m.cartes.map((carte) => (
                <li key={carte.cle}>
                  <b className="block">{carte.titre}</b>
                  {carte.texte}
                </li>
              ))}
            </ul>
            <p>
              <b>{m.rassurance.titre}</b> {m.rassurance.texte}
            </p>
            <p>
              <b>{m.pied.titre}</b> <b>{L.question}</b> {L.contact}
            </p>
          </Bloc>
        </details>
      ) : null}
    </section>
  );
}

export function VueChallengeV10({
  contexte,
  base,
  affiche,
  challenges,
  aAccepter,
  suiviEnPanne = false,
  sousOnglets,
  suite = null,
  suiteDitAucun = false,
  reglementsPasses = true,
}: {
  /** Faux : aucun règlement passé, le lien vers une liste vide est caché. */
  reglementsPasses?: boolean;
  /** La suite de « Premiers pas » (rien pour qui n'est pas concerné). */
  suite?: React.ReactNode;
  /** La suite dit déjà qu'aucun challenge n'est en cours : pas deux fois. */
  suiteDitAucun?: boolean;
  /** Les sous-onglets de la rubrique : passés, la vue écrit le titre de la page et les pose dessous. */
  sousOnglets?: React.ReactNode;
  contexte: ContexteEspace;
  base: string;
  affiche: AfficheEspace | null;
  challenges: readonly ChallengeVu[] | null;
  aAccepter: ReadonlyArray<{ id: string; titre: string }>;
  /** Le suivi est allumé mais ne se lit pas : une prime enregistrée peut manquer, l'écran le dit. */
  suiviEnPanne?: boolean;
}) {
  const vus = new Map((challenges ?? []).map((c) => [c.vue.id, c]));
  const enCours = affiche?.enCours ? [affiche.enCours, ...(affiche.enCours.autres ?? [])] : [];
  const aVenir = affiche?.aVenir ? [affiche.aVenir, ...(affiche.aVenir.suivants ?? [])] : [];
  const entree = (vue: VueEncartChallenge, futur: boolean): Entree => ({
    vue,
    c: vus.get(vue.id) ?? null,
    enAffiche: true,
    aVenir: futur,
  });
  const montres = new Set([...enCours, ...aVenir].map((v) => v.id));
  const autres = (challenges ?? []).filter((c) => !montres.has(c.vue.id));
  const entrees: Entree[] = [
    ...enCours.map((v) => entree(v, false)),
    ...aVenir.map((v) => entree(v, true)),
    ...autres
      .filter((c) => !c.replie)
      .map((c) => ({ vue: c.vue, c, enAffiche: false, aVenir: c.moment === "a_venir" })),
  ];
  const termines = autres.filter((c) => c.replie);

  const accords =
    aAccepter.length > 0 ? (
      <div className="mt-5">
        <Bloc fond="peche">
          <h2>{V.reglementAAccepter}</h2>
          <p>{V.accordAvantVersement}</p>
          {aAccepter.map((a) => (
            <a key={a.id} href={`${base}/challenge/reglement/${a.id}`} className={LIEN}>
              {a.titre} →
            </a>
          ))}
        </Bloc>
      </div>
    ) : null;

  const memes = phrasesMemeJournee(entrees);
  const memeJournee =
    memes.length > 0 ? (
      <div className="mt-4" data-meme-journee="">
        <Bloc fond="sable">
          {memes.map((p) => (
            <p key={p} className="font-bold">
              {p}
            </p>
          ))}
        </Bloc>
      </div>
    ) : null;

  return (
    <div data-vue-challenge-v10="">
      {sousOnglets !== undefined && entrees.length === 0 ? (
        <div className="mt-4 grid gap-3">
          <BlocTete titre={T.titreSeul}>{null}</BlocTete>
          {sousOnglets}
        </div>
      ) : null}
      {sousOnglets !== undefined && entrees.length > 0 ? null : accords}
      {sousOnglets === undefined ? memeJournee : null}
      {entrees.map((e, i) => (
        <Challenge
          key={e.vue.id}
          entree={e}
          rang={i}
          contexte={contexte}
          base={base}
          {...(sousOnglets !== undefined && i === 0
            ? {
                apresTete: (
                  <>
                    {sousOnglets}
                    {accords}
                    {memeJournee}
                  </>
                ),
              }
            : {})}
        />
      ))}
      {suite}
      {suiviEnPanne && !affiche?.indisponible ? (
        <div className="mt-4 grid gap-3" data-suivi-en-panne="">
          <p>{V.suiviEnPanne}</p>
          <EtatErreur href={`${base}/challenge`} />
        </div>
      ) : null}
      {affiche?.indisponible ? (
        <div className="mt-4 grid gap-3">
          <p>{affiche.majEnCours ? T.indisponible : L.indisponible}</p>
          <EtatErreur href={`${base}/challenge`} />
        </div>
      ) : entrees.length === 0 && !suiviEnPanne && !suiteDitAucun ? (
        <div className="mt-5">
          <Bloc fond="sable" decor={<Trophee />} className="min-h-[140px]">
            <p className="font-bold">{L.aucun}</p>
          </Bloc>
        </div>
      ) : null}
      {termines.length > 0 ? (
        <details className="group mt-4">
          <Resume>{T.termines}</Resume>
          <div className="mt-2 grid gap-3">
            {termines.map((c) => (
              <CarteChallengeV10 key={c.vue.id} c={c} contexte={contexte} />
            ))}
          </div>
        </details>
      ) : null}
      {reglementsPasses ? (
        <p className="mt-3">
          <a href={`${base}/challenge/reglements`} className={`${LIEN} text-terracotta-deep`}>
            {A.reglementsPasses} →
          </a>
        </p>
      ) : null}
    </div>
  );
}
