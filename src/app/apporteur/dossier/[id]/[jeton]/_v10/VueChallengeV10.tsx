// L'écran « Challenge » du NOUVEL espace (lot 2-H4c, style B). SERVEUR, zéro JavaScript client.
//
// AUCUN CALCUL ICI. La règle vient de `modeleAffiche` (comme l'affiche de l'espace actuel) ; ce qui est
// arrivé à CET apporteur vient de `lireVosChallenges`, et son détail reste la carte de l'Accueil
// (`CarteChallengeV10`). La tête ne montre qu'un montant : la prime publiée tant que rien n'est arrivé,
// le total enregistré ensuite. Suspendu, arrêté, terminé ou refusé : aucune prime publiée en grand.
import { modeleAffiche } from "@/features/apporteurs-reseau/challenge-affiche";
import { LIBELLES_AFFICHE as L } from "@/features/apporteurs-reseau/challenge-affiche-libelles";
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-encart";
import { jourEnLettres, montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";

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
import type { ChallengeVu } from "./challenge/lecture";
import { premierDuMois, TEXTES_CHALLENGE_V10 as T } from "./textes-v10/challenge";
import { TEXTES_VUE_CHALLENGE_V10 as V } from "./textes-v10/vue-challenge";

const LIEN =
  "inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4";
const RESUME = "min-h-[48px] cursor-pointer py-3 text-[18px] font-bold";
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
}: {
  entree: Entree;
  rang: number;
  contexte: ContexteEspace;
  base: string;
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
  const sansDate = !c || c.recompenses === null || c.recompenses.length > 0;
  const versement = ligne?.versement;
  const verseeLe = sansDate ? null : (versement?.verseeLe ?? null);
  const aVerserLe =
    !sansDate &&
    !verseeLe &&
    versement?.verseeAuPlusTard &&
    versement.verseeAuPlusTard >= c.aujourdhui
      ? versement.verseeAuPlusTard
      : null;
  const debutLe = (premiersPas ? ligne?.periode.debutLe : null) ?? vue.debutLe;
  const finPrevue = (premiersPas ? ligne?.periode.finLe : null) ?? vue.finLe;
  const finLe = c?.arreteLe && c.arreteLe < finPrevue ? c.arreteLe : finPrevue;
  const avenant =
    ligne?.avenantRequis && !vue.suspendu && !c?.arreteLe
      ? c!.aujourdhui <= ligne.periode.finLe
        ? T.avenant(jourEnLettres(ligne.periode.finLe, true))
        : T.avenantPasse(jourEnLettres(ligne.periode.finLe, true))
      : null;
  const fini = !!c && (c.moment === "fini" || c.arreteLe !== null);
  // La prime publiée en grand : seulement tant que rien n'est arrivé et qu'elle reste à portée.
  const regle = !vue.suspendu && !premiersPas && !etapesPassees;
  const publiee = regle && !fini && !ligne?.prime;
  const m = regle ? modeleAffiche(vue) : null;
  const montant = enregistree
    ? montantEnLettres(ligne!.totalEnregistreHtCents!)
    : publiee
      ? montantEnLettres(vue.niveaux?.at(-1)?.montantHtCents ?? vue.primeHtCents)
      : null;
  const [etat, ton]: [string, TonPastille] = enregistree
    ? [verseeLe ? V.versee : T.primeEnregistree, "vert"]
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
  const idTitre = `ecran-challenge-${vue.id}`;

  return (
    <section aria-labelledby={idTitre} data-ecran-challenge={vue.id} className="mt-6 grid gap-3">
      <BlocTete fond={fond} titre={mots.join(" ")} {...(accent ? { accent } : {})} niveau={2}>
        <div className="grid w-full min-w-0 gap-3">
          <span id={idTitre} className="sr-only">
            {vue.titre}
          </span>
          <Pastille mot={etat} ton={ton} icone={enregistree ? "coche" : "horloge"} />
          {vue.suspendu || premiersPas || etapesPassees ? (
            <p>
              {premierDuMois(
                phrasesDeLEncart({
                  ...vue,
                  debutLe,
                  finLe,
                  ...(premiersPas ? { paiementJusquAu: null } : {}),
                }).principale,
              )}
            </p>
          ) : null}
          {cases > 0 && m ? <p className="font-bold">{m.hero.pour.pastille}</p> : null}
          {cases > 0 ? (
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
          ) : null}
          {montant ? (
            <div className="flex flex-wrap items-end justify-between gap-4">
              <Bloc
                fond="encre"
                className="min-w-0 flex-1 basis-60"
                decor={<Trophee coupe="var(--color-pep-safran)" etoile="var(--color-mocha)" />}
              >
                <p data-montant="">
                  <Montant taille={taille} texte={montant} unite="HT" />
                </p>
                <p className="max-w-[32ch] font-bold">
                  {enregistree || vue.niveaux ? V.enTout : V.uneFois}
                </p>
              </Bloc>
              {enregistree && (verseeLe || aVerserLe) ? (
                <div className="grid justify-items-center gap-1">
                  <span className="font-bold">{verseeLe ? V.versee : V.versement}</span>
                  <Feuille
                    entete={verseeLe ? V.verseeLe : V.auPlusTard}
                    jour={(verseeLe ?? aVerserLe)!}
                    ton="vert"
                  />
                </div>
              ) : null}
            </div>
          ) : null}
          {publiee && m ? (
            <p data-pour="">
              {premierDuMois(`${m.hero.pour.avant} ${m.hero.pour.pastille} ${m.hero.pour.apres}`)}
            </p>
          ) : null}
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
          {c?.aAccepter ? T.accepter : V.reglement}
        </BoutonPrincipal>
        {affiche ? (
          <>
            <a
              href={`${base}/challenge/affiche/${vue.id}`}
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
        <details data-detail="">
          <summary className={`${RESUME} text-terracotta-deep`}>{V.detail}</summary>
          <CarteChallengeV10 c={c} contexte={contexte} />
        </details>
      ) : null}
      {m ? (
        <details data-marche="">
          <summary className={`${RESUME} text-terracotta-deep`}>{V.marche}</summary>
          <Bloc fond="blanc">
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
}: {
  contexte: ContexteEspace;
  base: string;
  affiche: AfficheEspace | null;
  challenges: readonly ChallengeVu[] | null;
  aAccepter: ReadonlyArray<{ id: string; titre: string }>;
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

  return (
    <div data-vue-challenge-v10="">
      {aAccepter.length > 0 ? (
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
      ) : null}
      {entrees.map((e, i) => (
        <Challenge key={e.vue.id} entree={e} rang={i} contexte={contexte} base={base} />
      ))}
      {affiche?.indisponible ? (
        <div className="mt-4 grid gap-3">
          <p>{L.indisponible}</p>
          <EtatErreur href={`${base}/challenge`} />
        </div>
      ) : entrees.length === 0 ? (
        <div className="mt-5">
          <Bloc fond="sable" decor={<Trophee />} className="min-h-[140px]">
            <p className="font-bold">{L.aucun}</p>
          </Bloc>
        </div>
      ) : null}
      {termines.length > 0 ? (
        <details className="mt-4">
          <summary className={`${RESUME} text-terracotta-deep`}>{T.termines}</summary>
          <div className="mt-2 grid gap-3">
            {termines.map((c) => (
              <CarteChallengeV10 key={c.vue.id} c={c} contexte={contexte} />
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
