// Formulaire « Ma page » v2 : composant SERVEUR, formulaire NATIF (`<form action=…>`), aucun état client.
// Les valeurs viennent du brouillon (`defaultValue`) ; le bouton « Enregistrer » ignore la validation du navigateur
// (`formNoValidate`) pour que rien ne se perde. Seul le champ photo est un composant client (`ChampPhoto`).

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

import { enregistrerBrouillonAction, preparerMaPageAction } from "./actions-v2";
import { BoutonCopier } from "./BoutonCopier";
import { ChampPhoto } from "./ChampPhoto";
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
const FACULTATIFS: ReadonlySet<GroupeMaPage> = new Set(["terrain", "pour_finir"]);

const champ =
  "border-border-strong bg-paper focus:border-terracotta focus:outline-terracotta mt-1 block min-h-[52px] w-full rounded-xl border px-3.5 text-[18px] focus:outline-2 focus:outline-offset-1";
const etiquette = "text-fg-soft block text-[18px] font-semibold";
const aideCls = "text-fg-soft mt-1 text-[18px]";
const titre = "font-serif text-[22px] font-medium";
const LIEN_PASTILLE =
  "border-border-strong bg-paper text-fg inline-flex min-h-[44px] items-center rounded-full border px-4 text-[18px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

const TOUTES: ReadonlyMap<string, Question> = new Map(
  [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2].map((q) => [q.id, q]),
);

function Question({
  q,
  valeur,
  libelle,
  erreur,
}: {
  q: Question;
  valeur: string;
  libelle?: string | undefined;
  /** Message sous le champ quand l'envoi l'a refusé (jamais une règle de plus : la règle reste celle du serveur). */
  erreur?: string | undefined;
}) {
  const note = q.obligatoire || q.id === "secteurs_choix" ? T.necessaire : T.facultatif;
  const titreQ = libelle ?? q.libelle;
  const id = `q-${q.id}`;
  const nom = `q_${q.id}`;
  return (
    <div>
      {q.id === "presenteeComme" || q.id === "secteurs_choix" ? (
        <span className={etiquette}>
          {titreQ} ({note})
        </span>
      ) : (
        <label htmlFor={id} className={etiquette}>
          {titreQ} ({note})
        </label>
      )}
      {q.id === "presenteeComme" ? (
        <div id={id} role="radiogroup" aria-label={q.libelle} className="mt-2 grid gap-2">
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
        <div id={id} role="group" aria-label={q.libelle} className="mt-2 grid gap-1 sm:grid-cols-2">
          {SECTEURS_CHOIX_V2.map((s) => (
            <label key={s} className="flex min-h-[48px] items-center gap-3 text-[18px]">
              <input
                type="checkbox"
                name={nom}
                value={s}
                defaultChecked={secteursCoches(valeur).includes(s)}
                className="size-6 shrink-0"
              />
              <span>{s}</span>
            </label>
          ))}
        </div>
      ) : q.max <= 120 ? (
        <input id={id} name={nom} maxLength={q.max} defaultValue={valeur} className={champ} />
      ) : (
        <textarea
          id={id}
          name={nom}
          rows={q.max > 400 ? 7 : 4}
          maxLength={q.max}
          defaultValue={valeur}
          className={`${champ} py-3 leading-relaxed`}
        />
      )}
      {erreur ? (
        <p role="alert" className="text-terracotta-deep mt-1 text-[18px] font-bold">
          {erreur}
        </p>
      ) : null}
      {q.aide ? <p className={aideCls}>{q.aide}</p> : null}
      {q.exemple || q.aEviter ? (
        <details className="mt-2">
          <summary className="min-h-[44px] cursor-pointer text-[18px] font-bold">
            {T.voirExemple}
          </summary>
          {q.exemple ? (
            <p className="text-fg-soft mt-1 text-[18px]">
              {T.exemple} {q.exemple}
            </p>
          ) : null}
          {q.aEviter ? (
            <p className="text-fg-soft mt-1 text-[18px]">
              {T.aEviter} {q.aEviter}
            </p>
          ) : null}
        </details>
      ) : null}
    </div>
  );
}

/** « Ce que vous connaissez de « X », … » : la phrase suit le N-ième secteur coché. */
function libelleSecteurPhrase(
  id: string,
  choix: string | undefined,
  autre: string | undefined,
): string | undefined {
  const m = /^secteur_([123])_phrase$/.exec(id);
  if (!m) return undefined;
  const s = secteursCoches(choix)[Number(m[1]) - 1];
  if (!s) return undefined;
  const nom = s === "Autre" ? (autre ?? "").trim() || "Autre secteur" : s;
  return `Ce que vous connaissez de « ${nom} », en une ou deux phrases`;
}

export function FormulaireMaPageV2({
  id,
  jeton,
  brouillon,
  lienExemple,
  reprisePhoto = false,
  erreurs = [],
}: {
  id: string;
  jeton: string;
  brouillon: BrouillonLu | null;
  lienExemple: string;
  /** La photo déjà déposée dans l'espace est proposée (décidé par la page, côté serveur). */
  reprisePhoto?: boolean;
  /** Codes `?e=` reconnus : message sous chaque champ fautif, groupe replié ouvert. */
  erreurs?: readonly string[];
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
    if (q.min && manque > 0) return T.encore(manque);
    return T.erreurs[codeDuChamp.get(q.id) ?? ""];
  };
  const reponses = brouillon?.reponses ?? {};
  const questionsDuGroupe = (g: GroupeMaPage): Question[] =>
    ORDRE_AFFICHAGE_MA_PAGE_V2.map((qid) => TOUTES.get(qid)).filter(
      (q): q is Question => q !== undefined && q.groupe === g && !/^secteur_[1-5]_nom$/.test(q.id),
    );
  const avertissement = brouillon?.photoAvertissement ?? null;

  return (
    <form
      noValidate
      action={preparerMaPageAction}
      encType="multipart/form-data"
      className="mt-6 grid gap-8"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="jeton" value={jeton} />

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

      <nav aria-label="Les groupes de questions" className="flex flex-wrap gap-2">
        {GROUPES.map((g) => (
          <a key={g} href={`#groupe-${g}`} className={LIEN_PASTILLE}>
            {T.pastilles[g]}
          </a>
        ))}
        <a href="#groupe-accord" className={LIEN_PASTILLE}>
          {T.pastilles.accord}
        </a>
      </nav>

      {GROUPES.map((g) => {
        const infos = GROUPES_MA_PAGE_V2[g];
        if (g === "photo") {
          return (
            <section key={g} id="groupe-photo" aria-labelledby="titre-photo">
              <h2 id="titre-photo" className={titre}>
                {infos.titre}
              </h2>
              <p className="mt-3 text-[18px] font-semibold">{`${T.photoTitre} (${T.necessaire})`}</p>
              <ul className="text-fg-soft mt-1 list-disc pl-5 text-[18px] leading-snug">
                {CRITERES_PHOTO.map((c) => (
                  <li key={c.id}>{c.texte}</li>
                ))}
              </ul>
              <details className="mt-3">
                <summary className="min-h-[44px] cursor-pointer text-[18px] font-bold">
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
              {brouillon?.aUnePhoto ? (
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
              <div className="bg-paper border-border mt-5 rounded-2xl border p-4">
                <h3 className="text-[19px] font-bold">{T.photoOptimiserTitre}</h3>
                <p className="mt-1 text-[18px] leading-relaxed">{T.photoOptimiserTexte}</p>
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
              </div>
              <ReprisePhotoEspace id={id} jeton={jeton} proposee={reprisePhoto}>
                <ChampPhoto
                  choisir={T.photoChoisir}
                  changer={T.photoChanger}
                  alt={T.photoAlt}
                  preparation={T.photoPreparation}
                  tropLourde={T.erreurs["photo_lourde"]!}
                />
              </ReprisePhotoEspace>
            </section>
          );
        }
        const qs = questionsDuGroupe(g);
        const corps = (
          <div className="mt-3 grid gap-5">
            {qs.map((q) => (
              <div key={q.id} className="grid gap-5">
                <Question
                  q={q}
                  valeur={reponses[q.id] ?? ""}
                  erreur={messageDuChamp(q, reponses[q.id] ?? "")}
                  libelle={libelleSecteurPhrase(
                    q.id,
                    reponses["secteurs_choix"],
                    reponses["secteur_autre"],
                  )}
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
            ))}
          </div>
        );
        if (FACULTATIFS.has(g)) {
          const reprise =
            qs.some((q) => (reponses[q.id] ?? "") !== "") ||
            qs.some((q) => champsFautifs.has(q.id));
          return (
            <details
              key={g}
              id={`groupe-${g}`}
              open={reprise}
              className="bg-paper border-border rounded-2xl border p-4"
            >
              <summary className="min-h-[44px] cursor-pointer text-[19px] font-bold">
                {infos.titre}
              </summary>
              {corps}
            </details>
          );
        }
        return (
          <section key={g} id={`groupe-${g}`} aria-labelledby={`titre-${g}`}>
            <h2 id={`titre-${g}`} className={titre}>
              {infos.titre}
            </h2>
            {infos.aide ? <p className={aideCls}>{infos.aide}</p> : null}
            {corps}
          </section>
        );
      })}

      <section id="groupe-accord" aria-labelledby="titre-accord">
        <h2 id="titre-accord" className={titre}>
          Votre accord
        </h2>
        <div className="bg-paper border-border mt-3 rounded-2xl border p-4">
          <p className="text-[18px] font-bold">{ACCORD_PAGE_V2.titre}</p>
          {ACCORD_PAGE_V2.paragraphes.map((p) => (
            <div key={p.titre} className="mt-3">
              <p className="text-[18px] font-semibold">{p.titre}</p>
              <p className="text-fg-soft mt-1 text-[18px] leading-relaxed">{p.texte}</p>
            </div>
          ))}
        </div>
        <label className="mt-4 flex min-h-[48px] items-start gap-3 text-[18px] font-semibold">
          <input type="checkbox" name="accord" value="oui" className="mt-1 size-6 shrink-0" />
          <span>{ACCORD_PAGE_V2.caseLibelle}</span>
        </label>
        <p className={aideCls}>{ACCORD_PAGE_V2.aide}</p>
      </section>

      <div className="grid gap-3">
        <button
          type="submit"
          formAction={enregistrerBrouillonAction}
          formNoValidate
          className="border-terracotta text-terracotta-deep hover:bg-terracotta-soft focus-visible:outline-terracotta inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl border-2 px-6 text-[18px] font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid"
        >
          {T.boutonBrouillon}
        </button>
        <button
          type="submit"
          className="bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[56px] w-full items-center justify-center rounded-2xl px-6 text-[18px] font-bold text-white focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid"
        >
          {T.boutonPreparer}
        </button>
        <p className={aideCls}>{T.sousBouton}</p>
      </div>
    </form>
  );
}
