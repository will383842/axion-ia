"use client";
// use-client: formulaire interactif de positionnement (auto-évaluation + attentes) avec useTransition.
/**
 * PositionnementPortailForm — Questionnaire de POSITIONNEMENT du portail stagiaire.
 *
 * 🔴 Audit certification 2026-07-26 (F17). Le portail rendait `SatisfactionPortailForm`
 * pour les TROIS types de questionnaire (`positionnement`, `satisfaction_chaud`,
 * `satisfaction_froid`) sans jamais tester `q.type` : le bénéficiaire recevait une
 * demande de note /5 AVANT la formation. Aucune analyse du besoin n'était donc
 * collectée — et remplir la base n'y aurait rien changé, la donnée recueillie étant
 * une satisfaction, pas un besoin.
 *
 * Ce formulaire couvre :
 *   - off.4  ⭐ Analyse du besoin du bénéficiaire (contexte, attentes, tâche visée)
 *   - off.8     Positionnement et évaluation des acquis à l'entrée (auto-évaluation
 *               objectif par objectif, comparable à l'évaluation finale)
 *   - off.26 ⭐ Situations de handicap (besoin d'adaptation déclaré en amont)
 *
 * Réponses stockées dans `Questionnaire.reponses` (Json), sans `noteGlobale` :
 * un positionnement ne se note pas.
 *
 * Sobre (charte publique — PAS de tokens admin). Français, apostrophes JSX échappées.
 */

import { lazy, Suspense, useState } from "react";

import { useErreurChamp } from "./useErreurChamp";

/**
 * Chantier QNC, L04 — la déclaration structurée ne se charge qu'après un « oui »,
 * interrupteur allumé : elle ne pèse rien sur le premier chargement du portail
 * (cliquet du bundle public, Gate B), et éteinte elle n'est jamais téléchargée.
 *
 * `React.lazy` et non `next/dynamic` : mesuré, le chargeur de `next/dynamic`
 * atterrit dans le chunk de la page et coûte plus que le bloc qu'il déplace.
 * Le bloc n'apparaît qu'après un clic : jamais rendu au serveur.
 */
const DeclarationStructureePortail = lazy(() => import("./DeclarationStructureePortail"));

/**
 * Chantier QNC, L04 — le catalogue des mesures, reçu de la page (forme de
 * `cataloguePortail()`). Recopié en TYPE ici, et non importé : les composants
 * du portail ne tirent pas le domaine qualiopi (cloisonnement). Le serveur
 * revalide tout (`lireDeclaration`) ; ces aides ne décident que de l'affichage.
 */
export interface CatalogueAdaptation {
  readonly types: readonly { readonly code: string; readonly libelle: string }[];
  readonly mesures: readonly {
    readonly code: string;
    readonly libelle: string;
    readonly types: readonly string[];
    readonly complexe: boolean;
  }[];
  readonly champs: {
    readonly types: string;
    readonly mesures: string;
    readonly commentaire: string;
    readonly consentement: string;
    readonly choix: string;
  };
  readonly commentaireMax: number;
}

export type ChoixAdaptation = "confirme" | "echange";

type ActionResult<T> = { data: T } | { error: string };

/**
 * Échelle de maîtrise déclarée — VOLONTAIREMENT identique à celle de
 * l'évaluation des acquis (`scoring.ts` : 1 non acquis, 2 en cours, 3 acquis).
 *
 * 🔴 Audit certification 2026-07-26 (F24). Ce formulaire notait d'abord sur
 * QUATRE niveaux. Chaque indicateur tenait isolément — le 8 comme le 11 — mais
 * l'auditrice ne demande pas « avez-vous un positionnement ? » puis « avez-vous
 * une évaluation ? » : elle demande de montrer la PROGRESSION entre l'entrée et
 * la sortie. Avec deux échelles différentes, cette démonstration se refaisait à
 * la main, dossier par dossier.
 *
 * Les libellés restent formulés à la première personne (c'est une
 * auto-évaluation, pas une notation), mais les valeurs sont les mêmes, et la
 * clé est le libellé de l'objectif des deux côtés : entrée et sortie se
 * superposent objectif par objectif.
 */
const NIVEAUX = [
  { valeur: 1, label: "Je découvre" },
  { valeur: 2, label: "Quelques notions" },
  { valeur: 3, label: "Je maîtrise" },
] as const;

const FREQUENCES = [
  "Jamais",
  "Quelques fois par an",
  "Quelques fois par mois",
  "Chaque semaine",
  "Tous les jours",
] as const;

interface PositionnementPortailFormProps {
  questionnaireId: string;
  /** Objectifs pédagogiques de la formation — auto-évaluation objectif par objectif. */
  objectifs: string[];
  /**
   * Chantier QNC, L04 — déclaration STRUCTURÉE du besoin (types, mesures
   * proposées, consentement séparé, confirmation ou échange). Absent : le
   * formulaire de toujours.
   */
  adaptationAutomatique?: boolean;
  /** Le catalogue des mesures — requis quand `adaptationAutomatique` est vrai. */
  catalogueAdaptation?: CatalogueAdaptation;
  soumettreAction: (input: {
    questionnaireId: string;
    reponses: Record<string, unknown>;
    noteGlobale?: number;
  }) => Promise<ActionResult<{ id: string }>>;
}

export function PositionnementPortailForm({
  questionnaireId,
  objectifs,
  adaptationAutomatique: adaptationDemandee = false,
  catalogueAdaptation,
  soumettreAction,
}: PositionnementPortailFormProps): React.ReactElement {
  const [fonction, setFonction] = useState("");
  const [secteur, setSecteur] = useState("");
  const [outilsUtilises, setOutilsUtilises] = useState("");
  const [frequence, setFrequence] = useState("");
  const [niveaux, setNiveaux] = useState<Record<number, number>>({});
  const [attentes, setAttentes] = useState("");
  const [tacheVisee, setTacheVisee] = useState("");
  /**
   * 🔴 2026-09-15 — `null` tant que la personne n'a PAS répondu.
   *
   * La question était une case à cocher « J'ai un besoin d'adaptation
   * (matériel, rythme, accessibilité, situation de handicap) ». Deux défauts,
   * vus sur la seule session réelle :
   *   · « matériel » et « rythme » sont des souhaits que tout participant peut
   *     avoir : une personne sans handicap ni contrainte de santé l'a cochée, et
   *     la console a affiché « besoin d'adaptation déclaré : oui » ;
   *   · une case NON cochée partait en `false` — « non » — même si la personne
   *     n'avait jamais lu la question.
   * La question vise désormais l'aménagement lié à un handicap, à la santé ou à
   * l'accessibilité, se répond par oui OU non, et ne part pas sans réponse. La
   * clé et son type ne changent pas : les réponses déjà en base gardent leur sens.
   */
  const [besoinAdaptation, setBesoinAdaptation] = useState<boolean | null>(null);
  const [detailAdaptation, setDetailAdaptation] = useState("");
  // Chantier QNC, L04 — déclaration structurée.
  const catalogue = catalogueAdaptation ?? null;
  const adaptationAutomatique = adaptationDemandee && catalogue !== null;
  const [typesBesoin, setTypesBesoin] = useState<string[]>([]);
  const [mesures, setMesures] = useState<string[]>([]);
  const [commentaire, setCommentaire] = useState("");
  const [consentement, setConsentement] = useState(false);
  const [choix, setChoix] = useState<ChoixAdaptation | null>(null);

  const { enCours: isPending, demarrer, signaler, lier, alerte } = useErreurChamp();
  const [success, setSuccess] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    signaler();

    // Le besoin d'adaptation se répond, il ne se suppose pas : ni « non » par
    // défaut, ni envoi sans réponse.
    if (besoinAdaptation === null) {
      signaler(
        "Indiquez si vous avez besoin d'un aménagement pour suivre la formation (oui ou non).",
        "besoin",
      );
      return;
    }
    const besoin: boolean = besoinAdaptation;
    const structuree = adaptationAutomatique && besoin;

    // Un positionnement ne se note pas : on n'envoie JAMAIS de noteGlobale ici.
    // C'est ce qui distingue cette réponse d'une satisfaction dans les indicateurs.
    demarrer(async () => {
      // Sans accord, aucune précision ne quitte le navigateur : la règle vit
      // avec le bloc, dans son module — déjà chargé, puisqu'il est affiché.
      let declaration: Record<string, unknown> = {};
      if (structuree && catalogue !== null) {
        const { declarationAEnvoyer } = await import("./DeclarationStructureePortail");
        const lue = declarationAEnvoyer(catalogue, {
          types: typesBesoin,
          mesures,
          commentaire,
          consentement,
          choix,
        });
        if ("erreur" in lue) {
          signaler(lue.erreur, lue.champ);
          return;
        }
        declaration = lue.reponses;
      }

      const result = await soumettreAction({
        questionnaireId: questionnaireId,
        reponses: {
          fonction: fonction.trim(),
          secteur: secteur.trim(),
          outilsUtilises: outilsUtilises.trim(),
          frequenceUsage: frequence,
          // Auto-évaluation : { "<objectif>": 1..4 } — comparable à l'évaluation finale.
          niveauParObjectif: Object.fromEntries(
            objectifs.map((o, i) => [o, niveaux[i] ?? null]).filter(([, v]) => v !== null),
          ),
          attentes: attentes.trim(),
          tacheVisee: tacheVisee.trim(),
          besoinAdaptation: besoin,
          // Le serveur exige ce marqueur : un ancien formulaire en cache, qui
          // enverrait `false` sans avoir posé la question, ne le porte pas.
          // Clé écrite en toutes lettres (cloisonnement du domaine qualiopi) :
          // `CLE_BESOIN_ADAPTATION_REPONDU` côté serveur, verrouillée par les
          // deux specs (formulaire et action) qui assertent ce même littéral.
          besoinAdaptationRepondu: true,
          ...(!structuree && besoin && detailAdaptation.trim()
            ? { detailAdaptation: detailAdaptation.trim() }
            : {}),
          ...declaration,
        },
      });

      if ("error" in result) signaler(result.error);
      else setSuccess(true);
    });
  }

  if (success) {
    return (
      <p className="text-success text-sm">
        Merci. Vos réponses nous permettent d&apos;adapter la formation à votre situation.
      </p>
    );
  }

  const champ =
    "w-full rounded-md border border-border-field px-3 py-2 text-sm focus:border-terracotta focus:ring-terracotta focus:ring-1 focus:outline-none";
  const libelle = "mb-1 block text-sm font-medium text-fg";

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <p className="text-fg-soft text-sm">
        Ces questions nous servent à adapter le contenu à votre niveau et à vos besoins. Il n&apos;y
        a pas de bonne ou de mauvaise réponse.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pos-fonction" className={libelle}>
            Votre fonction
          </label>
          <input
            id="pos-fonction"
            value={fonction}
            onChange={(e) => setFonction(e.target.value)}
            disabled={isPending}
            maxLength={120}
            className={champ}
          />
        </div>
        <div>
          <label htmlFor="pos-secteur" className={libelle}>
            Votre secteur d&apos;activité
          </label>
          <input
            id="pos-secteur"
            value={secteur}
            onChange={(e) => setSecteur(e.target.value)}
            disabled={isPending}
            maxLength={120}
            className={champ}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pos-outils" className={libelle}>
            Quels outils d&apos;IA utilisez-vous déjà&nbsp;?
          </label>
          <input
            id="pos-outils"
            value={outilsUtilises}
            onChange={(e) => setOutilsUtilises(e.target.value)}
            disabled={isPending}
            maxLength={200}
            placeholder="Aucun, ou : ChatGPT, Copilot…"
            className={champ}
          />
        </div>
        <div>
          <label htmlFor="pos-frequence" className={libelle}>
            À quelle fréquence&nbsp;?
          </label>
          <select
            id="pos-frequence"
            value={frequence}
            onChange={(e) => setFrequence(e.target.value)}
            disabled={isPending}
            className={champ}
          >
            <option value="">Choisir</option>
            {FREQUENCES.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>
      </div>

      {objectifs.length > 0 && (
        <fieldset>
          <legend className={libelle}>
            Sur les objectifs de cette formation, où vous situez-vous aujourd&apos;hui&nbsp;?
          </legend>
          <ul className="mt-2 space-y-3">
            {objectifs.map((objectif, i) => (
              <li key={objectif} className="bg-sand rounded-md p-3">
                <p className="text-fg mb-2 text-sm">{objectif}</p>
                <div className="flex flex-wrap gap-2">
                  {NIVEAUX.map((n) => (
                    <button
                      key={n.valeur}
                      type="button"
                      disabled={isPending}
                      onClick={() => setNiveaux((prev) => ({ ...prev, [i]: n.valeur }))}
                      aria-pressed={niveaux[i] === n.valeur}
                      className={`rounded-full border px-3 py-1 text-xs transition ${
                        niveaux[i] === n.valeur
                          ? "border-mocha bg-mocha text-mocha-fg"
                          : "border-border-field text-fg-soft hover:border-mocha bg-white"
                      }`}
                    >
                      {n.label}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      <div>
        <label htmlFor="pos-attentes" className={libelle}>
          Qu&apos;attendez-vous concrètement de cette formation&nbsp;?
        </label>
        <textarea
          id="pos-attentes"
          value={attentes}
          onChange={(e) => setAttentes(e.target.value)}
          disabled={isPending}
          rows={3}
          maxLength={1000}
          className={champ}
        />
      </div>

      <div>
        <label htmlFor="pos-tache" className={libelle}>
          Quelle tâche de votre quotidien aimeriez-vous voir traitée&nbsp;?
        </label>
        <textarea
          id="pos-tache"
          value={tacheVisee}
          onChange={(e) => setTacheVisee(e.target.value)}
          disabled={isPending}
          rows={2}
          maxLength={1000}
          className={champ}
        />
      </div>

      <fieldset className="border-border rounded-md border p-3" {...lier("besoin")}>
        {/* Légende flottante : sur plusieurs lignes, le trait du cadre passerait au milieu du texte. */}
        <legend className="text-fg float-left w-full text-sm font-medium">
          Avez-vous besoin d&apos;un aménagement pour suivre cette formation, en raison d&apos;un
          handicap, d&apos;un problème de santé ou d&apos;une difficulté d&apos;accès&nbsp;?
        </legend>
        <p id="pos-besoin-aide" className="text-fg-soft clear-both pt-1 text-xs">
          Par exemple : accès à la salle, supports agrandis, sous-titrage, pauses supplémentaires.
          Vos attentes sur le contenu ou le niveau se précisent plus haut, dans «
          Qu&apos;attendez-vous concrètement de cette formation&nbsp;? ».
        </p>
        <div className="mt-2 flex flex-wrap gap-4" aria-describedby="pos-besoin-aide">
          <label className="text-fg flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="pos-besoin-adaptation"
              value="non"
              checked={besoinAdaptation === false}
              onChange={() => setBesoinAdaptation(false)}
              disabled={isPending}
              required
            />
            Non, aucun aménagement
          </label>
          <label className="text-fg flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="pos-besoin-adaptation"
              value="oui"
              checked={besoinAdaptation === true}
              onChange={() => setBesoinAdaptation(true)}
              disabled={isPending}
              required
            />
            Oui, j&apos;ai besoin d&apos;un aménagement
          </label>
        </div>
        {besoinAdaptation === true && catalogue !== null && adaptationAutomatique && (
          <Suspense fallback={null}>
            <DeclarationStructureePortail
              catalogue={catalogue}
              types={typesBesoin}
              setTypes={setTypesBesoin}
              mesures={mesures}
              setMesures={setMesures}
              commentaire={commentaire}
              setCommentaire={setCommentaire}
              consentement={consentement}
              setConsentement={setConsentement}
              choix={choix}
              setChoix={setChoix}
              disabled={isPending}
              champ={champ}
              lier={lier}
            />
          </Suspense>
        )}
        {besoinAdaptation === true && !adaptationAutomatique && (
          <textarea
            value={detailAdaptation}
            onChange={(e) => setDetailAdaptation(e.target.value)}
            disabled={isPending}
            rows={2}
            maxLength={1000}
            placeholder="Précisez si vous le souhaitez. Transmis de façon confidentielle au référent handicap."
            className={`${champ} mt-3`}
            aria-label="Précision sur le besoin d'aménagement"
          />
        )}
      </fieldset>

      {alerte("text-sm text-error")}

      <button
        type="submit"
        disabled={isPending}
        className="bg-terracotta rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {isPending ? "Envoi…" : "Envoyer mes réponses"}
      </button>
    </form>
  );
}
