// Formulaire « Ma page web » v2 : composant SERVEUR, formulaire NATIF (`<form action=…>`), aucun état client ici.
// Les valeurs viennent du brouillon (`defaultValue`) ; le bouton « Enregistrer » ignore la validation du navigateur
// (`formNoValidate`) pour que rien ne se perde. Parcours pas à pas : `AssistantEtapes` (une étape visible à la fois,
// toutes dans le même formulaire, masquées par `hidden`), `ParcoursEtapes`, `ChampsSecteurs` et `ChampPhoto` sont
// les seuls composants clients. Sans JavaScript, toutes les étapes sont visibles.

import type { ReactNode } from "react";

import {
  ACCORD_PAGE_V2,
  CRITERES_PHOTO,
  EXEMPLES_PHOTO,
  PHOTO_A_EVITER,
} from "@/features/apporteurs-reseau/page-equipe-regles";
import type { BrouillonLu } from "@/features/apporteurs-reseau/page-equipe-brouillon";
import {
  CASE_AFFICHER_VILLE_V2,
  GROUPES_MA_PAGE_V2,
  ORDRE_AFFICHAGE_MA_PAGE_V2,
  QUESTIONS_APPORTEUR_V2,
  QUESTIONS_COMMUNES_APPORTEUR_V2,
  SECTEURS_CHOIX_V2,
  secteursCoches,
  type GroupeMaPage,
  type Question,
} from "@/lib/equipe/donnees/questionnaires";

import {
  enregistrerBrouillonAction,
  enregistrerBrouillonAutoAction,
  preparerMaPageAction,
} from "./actions-v2";
import { AssistantEtapes, type EtapeAssistant } from "./AssistantEtapes";
import { BoutonCopier } from "./BoutonCopier";
import { BoutonExemple } from "./BoutonExemple";
import { ChampPeriode } from "./ChampPeriode";
import { ChampPhoto } from "./ChampPhoto";
import { ChampsChoixRedaction } from "./ChampsChoixRedaction";
import { ChampsSecteurs } from "./ChampsSecteurs";
import { EnregistrementAuto } from "./EnregistrementAuto";
import { ParcoursEtapes } from "./ParcoursEtapes";
import { Picto } from "./Pictos";
import { ReprisePhotoEspace } from "./ReprisePhotoEspace";
import { ANCRE_ERREUR_V2, TEXTES_MA_PAGE_V2 as T } from "./textes-v2";

const GROUPES: readonly GroupeMaPage[] = [
  "photo",
  "vous",
  "presentation",
  "parcours",
  "secteurs",
  "ia",
  "region",
  "terrain",
  "pour_finir",
];
const ETAPES: readonly string[] = [...GROUPES, "accord"];

const champ =
  "border-border-strong bg-paper focus:border-terracotta focus:outline-terracotta mt-1 block min-h-[52px] w-full rounded-xl border px-3.5 text-[18px] focus:outline-2 focus:outline-offset-1";
const etiquette = "text-fg-soft block text-[18px] font-semibold";
const aideCls = "text-fg-soft mt-1 text-[18px]";
const titre = "font-serif text-[22px] font-medium";
const TOUTES: ReadonlyMap<string, Question> = new Map(
  [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2].map((q) => [q.id, q]),
);

/** Astérisque (lu « nécessaire pour publier » par les lecteurs d'écran) ou petite étiquette grise « facultatif ». */
function Marque({ necessaire }: { necessaire: boolean }) {
  return necessaire ? (
    <>
      <span aria-hidden="true" className="text-terracotta-deep ml-1">
        *
      </span>
      <span className="sr-only"> {T.necessaire}</span>
    </>
  ) : (
    <span className="border-border text-fg-soft ml-2 rounded-md border px-2 py-0.5 align-middle text-[16px] font-normal">
      {T.facultatif}
    </span>
  );
}

const RE_PERIODE = /^etape_\d_periode$/;
const AIDE_DEFAUT = (q: Question) =>
  q.aide ??
  T.aideParDefaut[q.id] ??
  (q.id.endsWith("_texte") ? T.aideParDefaut["etape_texte"] : undefined);

function Question({
  q,
  valeur,
  libelle,
  erreur,
  annee,
}: {
  q: Question;
  valeur: string;
  libelle?: ReactNode;
  /** Message sous le champ quand l'envoi l'a refusé (jamais une règle de plus : la règle reste celle du serveur). */
  erreur?: string | undefined;
  annee: number;
}) {
  const necessaire = q.obligatoire || q.id === "secteurs_choix";
  // « Précisez le secteur » : le champ n'apparaît que si « Autre » est coché, et il est alors nécessaire.
  const siAutre = q.id === "secteur_autre";
  const titreQ = libelle ?? q.libelle;
  const id = `q-${q.id}`;
  const nom = `q_${q.id}`;
  // Le champ fautif est relié à son message : un lecteur d'écran dit l'erreur en se posant sur le champ.
  const idErreur = `${id}-erreur`;
  const lieErreur = erreur
    ? ({ "aria-invalid": true, "aria-describedby": idErreur } as const)
    : ({} as const);
  return (
    <div>
      {q.id === "presenteeComme" || q.id === "secteurs_choix" ? (
        <span className={etiquette}>
          {titreQ}
          <Marque necessaire={necessaire} />
        </span>
      ) : (
        <label htmlFor={id} className={etiquette}>
          {titreQ}
          {siAutre ? (
            <span
              data-necessaire-si-autre=""
              className="border-border text-fg-soft ml-2 rounded-md border px-2 py-0.5 align-middle text-[16px] font-normal"
            >
              {T.necessaireSiAutre}
            </span>
          ) : (
            <Marque necessaire={necessaire} />
          )}
        </label>
      )}
      {q.id === "presenteeComme" ? (
        <div
          id={id}
          role="radiogroup"
          aria-label={q.libelle}
          {...lieErreur}
          className="mt-2 grid gap-2"
        >
          {(
            [
              ["collaboratrice", T.collaboratrice],
              ["collaborateur", T.collaborateur],
            ] as const
          ).map(([v, l]) => (
            <label key={v} className="flex min-h-[48px] items-center gap-3 text-[18px]">
              <input
                type="radio"
                name={nom}
                value={v}
                defaultChecked={valeur === v}
                className="size-6"
              />
              <span>{l}</span>
            </label>
          ))}
        </div>
      ) : q.id === "secteurs_choix" ? (
        <div
          id={id}
          role="group"
          aria-label={q.libelle}
          {...lieErreur}
          className="mt-3 flex flex-wrap gap-2"
        >
          {SECTEURS_CHOIX_V2.map((s) => (
            <label
              key={s}
              className="border-border-strong bg-paper has-[:checked]:border-terracotta has-[:checked]:bg-terracotta-soft has-[:checked]:text-terracotta-deep has-[:focus-visible]:outline-terracotta group inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full border px-4 text-[18px] has-[:checked]:font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-solid"
            >
              <input
                type="checkbox"
                name={nom}
                value={s}
                defaultChecked={secteursCoches(valeur).includes(s)}
                className="sr-only"
              />
              <span aria-hidden="true" className="hidden group-has-[:checked]:inline">
                ✓
              </span>
              <span>{s}</span>
            </label>
          ))}
        </div>
      ) : RE_PERIODE.test(q.id) ? (
        <div className="mt-2">
          <ChampPeriode
            nom={nom}
            id={id}
            valeur={valeur}
            anneeCourante={annee}
            max={q.max}
            textes={T.periode}
            idErreurServeur={erreur ? idErreur : undefined}
          />
        </div>
      ) : q.max <= 120 ? (
        <input
          id={id}
          name={nom}
          maxLength={q.max}
          defaultValue={valeur}
          className={champ}
          {...(siAutre ? { "aria-required": true } : {})}
          {...lieErreur}
        />
      ) : (
        <textarea
          id={id}
          name={nom}
          rows={q.max > 400 ? 7 : 4}
          maxLength={q.max}
          defaultValue={valeur}
          className={`${champ} py-3 leading-relaxed`}
          {...lieErreur}
        />
      )}
      {q.max > 120 && q.id !== "secteurs_choix" && !RE_PERIODE.test(q.id) ? (
        // Petit écran seulement (CSS) : ni détection d'appareil, ni reconnaissance vocale.
        <p className={`${aideCls} sm:hidden`} data-aide-micro="">
          {T.dicter}
        </p>
      ) : null}
      {erreur ? (
        <p id={idErreur} role="alert" className="text-terracotta-deep mt-1 text-[18px] font-bold">
          {erreur}
        </p>
      ) : null}
      {AIDE_DEFAUT(q) ? <p className={aideCls}>{AIDE_DEFAUT(q)}</p> : null}
      {q.exemple && !RE_PERIODE.test(q.id) ? (
        <div className="bg-sand mt-2 rounded-xl p-3">
          <p className="text-[18px]">
            <span className="font-semibold">{T.exemple}</span> {q.exemple}
          </p>
          {q.id !== "presenteeComme" && q.id !== "secteurs_choix" ? (
            <BoutonExemple
              cible={id}
              texte={q.exemple}
              libelle={T.reprendreExemple}
              fait={T.exempleRepris}
            />
          ) : null}
        </div>
      ) : null}
      {q.aEviter ? (
        <details className="mt-1">
          <summary className="text-terracotta-deep inline-flex min-h-[44px] cursor-pointer items-center text-[18px] font-semibold underline underline-offset-4">
            {T.voirAEviter}
          </summary>
          <p className="text-fg-soft mt-1 text-[18px]">
            {T.aEviter} {q.aEviter}
          </p>
        </details>
      ) : null}
    </div>
  );
}

/** Le nom (initial) du N-ième secteur coché : le client le tient à jour ensuite (`ChampsSecteurs`). */
function nomSecteur(
  rang: number,
  choix: string | undefined,
  autre: string | undefined,
): string | undefined {
  const s = secteursCoches(choix)[rang - 1];
  if (!s) return undefined;
  return s === "Autre" ? (autre ?? "").trim() || T.secteurSansNom : s;
}

/** « Ce que vous connaissez de « X », … » : la phrase suit le N-ième secteur coché. */
function libelleSecteurPhrase(rang: number, nom: string | undefined): ReactNode {
  return (
    <>
      Ce que vous connaissez de «&nbsp;<span data-nom-secteur={rang}>{nom ?? "…"}</span>&nbsp;», en
      une ou deux phrases
    </>
  );
}

/** L'étape (`groupe`) qu'ouvre un code d'erreur du serveur : celle de la question ou du groupe visé. */
function etapeDeErreur(code: string | undefined): number {
  const ancre = code ? ANCRE_ERREUR_V2[code] : undefined;
  if (!ancre) return 0;
  const groupe = ancre.startsWith("#groupe-")
    ? ancre.slice("#groupe-".length)
    : TOUTES.get(ancre.slice("#q-".length))?.groupe;
  return Math.max(ETAPES.indexOf(groupe ?? ""), 0);
}

const PICTO_TUILE =
  "bg-paper border-border flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center text-[18px] leading-snug";

export function FormulaireMaPageV2({
  id,
  jeton,
  brouillon,
  lienExemple,
  reprisePhoto = false,
  erreurs = [],
  choixRedaction = false,
  modeModifier = false,
}: {
  id: string;
  jeton: string;
  /** « Modifier mes réponses » (`?modifier=1`) : l'enregistrement revient dans le formulaire, pas à l'ancien aperçu. */
  modeModifier?: boolean;
  brouillon: BrouillonLu | null;
  lienExemple: string;
  /** La photo déjà déposée dans l'espace est proposée (décidé par la page, côté serveur). */
  reprisePhoto?: boolean;
  /** Codes `?e=` du retour du serveur : le premier ouvre l'étape du champ en cause. */
  erreurs?: readonly string[];
  /** Interrupteur `equipe.redaction_choix` : éteint (défaut) = formulaire inchangé. */
  choixRedaction?: boolean;
}) {
  const champsFautifs = new Set(
    erreurs
      .map((c) => ANCRE_ERREUR_V2[c])
      .filter((a) => a?.startsWith("#q-"))
      .map((a) => a!.slice(3)),
  );
  const codeDuChamp = new Map(erreurs.map((c) => [ANCRE_ERREUR_V2[c]?.slice(3), c] as const));
  const messageDuChamp = (q: Question, valeur: string): string | undefined => {
    if (!champsFautifs.has(q.id)) return undefined;
    const manque = (q.min ?? 0) - valeur.trim().length;
    if (q.min && manque > 0) return T.encore(T.nomsChamps[q.id] ?? q.libelle, q.min, manque);
    return T.erreurs[codeDuChamp.get(q.id) ?? ""];
  };
  const reponses = brouillon?.reponses ?? {};
  const anneeCourante = new Date().getFullYear();
  const questionsDuGroupe = (g: GroupeMaPage): Question[] =>
    ORDRE_AFFICHAGE_MA_PAGE_V2.map((qid) => TOUTES.get(qid)).filter(
      (q): q is Question => q !== undefined && q.groupe === g && !/^secteur_[1-5]_nom$/.test(q.id),
    );
  const avertissement = brouillon?.photoAvertissement ?? null;
  const dejaPhoto = brouillon?.aUnePhoto === true;
  const initiale = etapeDeErreur(erreurs[0]);
  const actuelle = ETAPES[initiale];

  const etapes: EtapeAssistant[] = ETAPES.map((g) => {
    if (g === "photo")
      return { id: g, titre: T.pastilles[g], requis: ["photo"], champs: ["photo"] };
    if (g === "accord")
      return { id: g, titre: T.pastilles[g], requis: ["accord"], champs: ["accord"] };
    const qs = questionsDuGroupe(g as GroupeMaPage);
    return {
      id: g,
      titre: T.pastilles[g as GroupeMaPage],
      requis: qs.filter((q) => q.obligatoire || q.id === "secteurs_choix").map((q) => `q_${q.id}`),
      champs: qs.map((q) => `q_${q.id}`),
    };
  });

  const ligneQuestion = (q: Question, libelle?: ReactNode) => (
    <div key={q.id} className="grid gap-5">
      <Question
        q={q}
        valeur={reponses[q.id] ?? ""}
        libelle={libelle}
        erreur={messageDuChamp(q, reponses[q.id] ?? "")}
        annee={anneeCourante}
      />
      {q.id === "lieu" ? (
        <div>
          <label className="flex min-h-[48px] items-start gap-3 text-[18px]">
            <input
              type="checkbox"
              name="afficherVille"
              value="oui"
              defaultChecked={brouillon?.afficherVille === true}
              className="mt-1 size-6 shrink-0"
            />
            <span>{CASE_AFFICHER_VILLE_V2.libelle}</span>
          </label>
          <p className={aideCls}>{CASE_AFFICHER_VILLE_V2.aide}</p>
        </div>
      ) : null}
    </div>
  );

  /** Section d'une étape : visible seulement si c'est l'étape courante (le client prend le relais). */
  const etape = (
    g: string,
    titreEtape: string,
    corps: ReactNode,
    aide?: string,
    facultatif = false,
  ) => (
    <section
      key={g}
      id={`groupe-${g}`}
      data-etape={g}
      hidden={g !== actuelle}
      aria-labelledby={`titre-${g}`}
    >
      <h2 id={`titre-${g}`} className={titre}>
        {titreEtape}
        {facultatif ? (
          <span className="border-border text-fg-soft ml-3 rounded-md border px-2 py-0.5 align-middle font-sans text-[16px] font-normal">
            {T.facultatif}
          </span>
        ) : null}
      </h2>
      {aide ? <p className={aideCls}>{aide}</p> : null}
      <div className="mt-4">{corps}</div>
    </section>
  );

  const sections = GROUPES.map((g) => {
    const infos = GROUPES_MA_PAGE_V2[g];
    if (g === "photo") {
      return etape(
        g,
        infos.titre,
        <>
          <p className="text-[18px] font-semibold">
            {T.photoTitre}
            <Marque necessaire />
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CRITERES_PHOTO.map((c) => {
              const court = T.criteresCourts[c.id];
              const ok = court?.ok ?? true;
              return (
                <li
                  key={c.id}
                  className={`flex min-h-[56px] items-center gap-2 rounded-xl border p-2.5 text-[18px] leading-tight ${
                    ok ? "border-border bg-paper" : "border-error bg-terracotta-soft"
                  }`}
                >
                  <Picto
                    nom={ok ? "ok" : "non"}
                    className={`size-6 shrink-0 ${ok ? "text-sage" : "text-error"}`}
                  />
                  <span>
                    {court?.court ?? c.texte}
                    <span className="sr-only">{ok ? " : oui" : " : à éviter"}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <details className="mt-2">
            <summary className="text-terracotta-deep inline-flex min-h-[44px] cursor-pointer items-center text-[18px] font-semibold underline underline-offset-4">
              {T.exemplesPhoto}
            </summary>
            <ul className="text-fg-soft mt-1 list-disc pl-5 text-[18px] leading-snug">
              {EXEMPLES_PHOTO.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            <p className="text-fg-soft mt-2 text-[18px]">
              {T.aEviter} {PHOTO_A_EVITER}
            </p>
          </details>
          {dejaPhoto ? (
            <p className="bg-sage-soft mt-4 rounded-xl p-3 text-[18px]">{T.photoEnregistree}</p>
          ) : null}
          {avertissement ? (
            <p className="bg-sand mt-3 rounded-xl p-3 text-[18px]">
              {avertissement === "floue"
                ? T.avertissementFloue
                : avertissement === "petite"
                  ? T.avertissementPetite
                  : `${T.avertissementFloue} ${T.avertissementPetite}`}
            </p>
          ) : null}
          <ReprisePhotoEspace id={id} jeton={jeton} proposee={reprisePhoto}>
            <ChampPhoto
              choisir={T.photoChoisir}
              changer={T.photoChanger}
              alt={T.photoAlt}
              preparation={T.photoPreparation}
              tropLourde={T.erreurs["photo_lourde"]!}
            />
          </ReprisePhotoEspace>
          <details className="bg-paper border-border mt-5 rounded-2xl border p-4">
            <summary className="min-h-[48px] cursor-pointer py-2.5 text-[19px] font-bold">
              {T.photoOptimiserTitre}
            </summary>
            <p className="mt-2 text-[18px] leading-relaxed">{T.photoOptimiserTexte}</p>
            <p
              className="bg-sand mt-3 rounded-xl p-3 text-[18px] leading-relaxed"
              data-testid="prompt-photo"
            >
              {T.photoOptimiserPrompt}
            </p>
            <BoutonCopier
              texte={T.photoOptimiserPrompt}
              libelle={T.photoOptimiserCopier}
              copie={T.photoOptimiserCopie}
            />
          </details>
        </>,
      );
    }
    const qs = questionsDuGroupe(g);
    const facultatif = /\(facultatif\)\s*$/.test(infos.titre);
    const titreNet = infos.titre.replace(/\s*\(facultatif\)\s*$/, "");

    if (g === "parcours") {
      const nombre = [1, 2, 3, 4];
      const blocs = nombre.map((i) => (
        <div key={i} className="grid gap-5">
          {qs.filter((q) => q.id.startsWith(`etape_${i}_`)).map((q) => ligneQuestion(q))}
        </div>
      ));
      const remplies = nombre.filter((i) =>
        qs.some((q) => q.id.startsWith(`etape_${i}_`) && (reponses[q.id] ?? "") !== ""),
      );
      return etape(
        g,
        titreNet,
        <ParcoursEtapes
          blocs={blocs}
          visibles={Math.max(...remplies, 1)}
          ajouter={T.ajouterEtape}
        />,
        T.aideParcours,
      );
    }

    if (g === "secteurs") {
      const parId = (qid: string) => qs.find((q) => q.id === qid);
      const choix = parId("secteurs_choix");
      const autre = parId("secteur_autre");
      const aAutre = secteursCoches(reponses["secteurs_choix"]).includes("Autre");
      return etape(
        g,
        titreNet,
        <ChampsSecteurs
          compteur={T.secteursCompteur}
          sansNom={T.secteurSansNom}
          choix={choix ? ligneQuestion(choix) : null}
          suite={
            <>
              {autre ? (
                <div data-secteur-autre="" hidden={!aAutre}>
                  {ligneQuestion(autre)}
                </div>
              ) : null}
              {[1, 2, 3].map((rang) => {
                const q = parId(`secteur_${rang}_phrase`);
                if (!q) return null;
                const nom = nomSecteur(rang, reponses["secteurs_choix"], reponses["secteur_autre"]);
                return (
                  <div key={q.id} data-phrase-secteur={rang} hidden={nom === undefined}>
                    {ligneQuestion(q, libelleSecteurPhrase(rang, nom))}
                  </div>
                );
              })}
            </>
          }
        />,
        T.aideSecteurs,
      );
    }

    return etape(
      g,
      titreNet,
      <div className="grid gap-5">
        {qs.map((q) => ligneQuestion(q))}
        {g === "presentation" && choixRedaction ? (
          <ChampsChoixRedaction reponses={reponses} />
        ) : null}
      </div>,
      infos.aide,
      facultatif || g === "terrain" || g === "pour_finir",
    );
  });

  const accord = etape(
    "accord",
    "Votre accord",
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {T.accordResume.map((r) => (
          <li key={r.picto} className={PICTO_TUILE}>
            <Picto nom={r.picto} className="text-terracotta-deep size-8" />
            <span>{r.texte}</span>
          </li>
        ))}
      </ul>
      <details className="bg-paper border-border mt-4 rounded-2xl border p-4">
        <summary className="min-h-[44px] cursor-pointer text-[19px] font-bold">
          {T.lireAccord}
        </summary>
        <p className="mt-2 text-[18px] font-bold">{ACCORD_PAGE_V2.titre}</p>
        {ACCORD_PAGE_V2.paragraphes.map((p) => (
          <div key={p.titre} className="mt-3">
            <p className="text-[18px] font-semibold">{p.titre}</p>
            <p className="text-fg-soft mt-1 text-[18px] leading-relaxed">{p.texte}</p>
          </div>
        ))}
      </details>
      <label className="mt-4 flex min-h-[48px] items-start gap-3 text-[18px] font-semibold">
        <input type="checkbox" name="accord" value="oui" className="mt-1 size-6 shrink-0" />
        <span>
          {ACCORD_PAGE_V2.caseLibelle}
          <Marque necessaire />
        </span>
      </label>
      <p className={aideCls}>{ACCORD_PAGE_V2.aide}</p>
    </>,
  );

  return (
    <form noValidate action={preparerMaPageAction} encType="multipart/form-data" className="mt-6">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />
      {modeModifier ? <input type="hidden" name="modifier" value="1" /> : null}

      <p>
        <a
          href={lienExemple}
          target="_blank"
          rel="noopener noreferrer"
          className="text-terracotta-deep inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
        >
          {T.voirPageExemple}
        </a>
      </p>
      <p className="bg-sage-soft mt-3 rounded-xl p-3 text-[18px]" data-message-ia="haut">
        {T.messageIA}
      </p>
      <p className="text-fg-soft mt-3 text-[18px]">{T.necessaireLigne}</p>

      <div className="mt-4">
        <AssistantEtapes
          etapes={etapes}
          initiale={initiale}
          dejaPhoto={dejaPhoto}
          etapeSur={T.etapeSur}
          precedent={T.precedent}
          suivant={T.suivant}
          faite={T.etapeFaite}
          libelleNav="Les groupes de questions"
          brouillon={
            <>
              <button
                type="submit"
                formAction={enregistrerBrouillonAction}
                formNoValidate
                className="border-terracotta text-terracotta-deep hover:bg-terracotta-soft focus-visible:outline-terracotta inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl border-2 px-6 text-[18px] font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid"
              >
                {T.boutonBrouillon}
              </button>
              <EnregistrementAuto
                enregistrer={enregistrerBrouillonAutoAction}
                enregistre={T.autoEnregistre}
                echec={T.autoEchec}
              />
            </>
          }
          final={
            <>
              <button
                type="submit"
                className="bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[56px] w-full items-center justify-center rounded-2xl px-6 text-[18px] font-bold text-white focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid"
              >
                {T.boutonPreparer}
              </button>
              <p className={aideCls} data-message-ia="envoi">
                {T.messageIA}
              </p>
              <p className={aideCls}>{T.sousBouton}</p>
            </>
          }
        >
          {sections}
          {accord}
        </AssistantEtapes>
      </div>
    </form>
  );
}
