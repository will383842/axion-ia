// « Ma liste » (V4-08, lot 10-D4) : la liste personnelle des entreprises de l'apporteur, avec sa note
// privée. Serveur, aucun JavaScript client : formulaires et `<details>`. Ni date, ni compteur, ni rappel.
// Rien ici ne déclare ni ne réserve une entreprise. Jamais rendue en console ni en « voir en tant que ».

import * as Sentry from "@sentry/nextjs";

import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";
import {
  carnetActif,
  lireMaListe,
  LONGUEUR_NOM,
  LONGUEUR_NOTE,
  LONGUEUR_VILLE,
  type LigneMaListe,
} from "@/features/apporteurs-reseau/ma-liste";

import type { ContexteEspace } from "../../_vues/contexte";
import { EtatVide } from "../blocs/EtatVide";
import { ajouterLigneAction, noterLigneAction, retirerLigneAction } from "./actions-ma-liste";

export const TEXTES_MA_LISTE = {
  titre: "Ma liste",
  intro:
    "Votre aide-mémoire personnel : notre équipe ne le consulte pas depuis sa console. Ajouter une entreprise ici ne la déclare pas.",
  vide: "Votre liste est vide. Ajoutez une entreprise à laquelle vous pensez.",
  erreur: "Votre liste ne s'affiche pas pour le moment. Réessayez dans quelques minutes.",
  ajouter: "Ajouter une entreprise",
  nom: "Nom de l'entreprise",
  ville: "Ville (facultatif)",
  note: "Ma note (facultatif)",
  conseilNote: "N'y écrivez rien de personnel sur quelqu'un.",
  boutonAjouter: "Ajouter à ma liste",
  maNote: "Ma note",
  enregistrer: "Enregistrer la note",
  declarer: "Déclarer",
  retirer: "Retirer",
  confirmerRetrait: "Retirer de ma liste",
  avertissementRetrait: "La note sera effacée.",
  reponses: {
    ajoutee: "Entreprise ajoutée à votre liste.",
    notee: "Note enregistrée.",
    retiree: "Entreprise retirée de votre liste.",
    nom: "Indiquez le nom de l'entreprise.",
    indisponible: "Impossible pour le moment. Réessayez dans quelques minutes.",
  },
} as const;

const T = TEXTES_MA_LISTE;
export type ReponseMaListe = keyof typeof T.reponses;
type Reponse = ReponseMaListe;

const CHAMP =
  "border-border focus-visible:outline-terracotta bg-paper mt-1 min-h-[48px] w-full rounded-xl border px-3 text-[18px] focus-visible:outline-2 focus-visible:outline-solid";
const FOCUS =
  "focus-visible:outline-terracotta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";
const PLEIN = `bg-terracotta-deep text-paper ${FOCUS} min-h-[48px] w-full rounded-xl px-5 text-[18px] font-bold min-[500px]:w-auto`;
const LIEN = `text-terracotta-deep ${FOCUS} inline-flex min-h-[48px] cursor-pointer items-center font-bold underline underline-offset-4`;

/** Rien si l'interrupteur est éteint, en console ou en « voir en tant que ». */
export async function MaListe({
  contexte,
  resultat,
}: {
  contexte: ContexteEspace;
  /** `?liste=` brut : toute valeur inconnue est ignorée. */
  resultat?: string | undefined;
}): Promise<React.JSX.Element | null> {
  if (!carnetActif() || contexte.mode !== "apporteur" || contexte.jeton === JETON_EMPRUNT)
    return null;
  let lignes: LigneMaListe[] | null = null;
  try {
    lignes = await lireMaListe(contexte.id);
  } catch (e) {
    const nom = e instanceof Error ? e.name : "inconnue";
    Sentry.captureException(new Error(`apporteur-ma-liste : lecture impossible (${nom})`), {
      tags: { service: "apporteur-ma-liste" },
    });
  }
  const message =
    resultat && Object.hasOwn(T.reponses, resultat) ? T.reponses[resultat as Reponse] : null;
  const caches = (
    <>
      <input type="hidden" name="id" value={contexte.id} />
      <input type="hidden" name="jeton" value={contexte.jeton} />
    </>
  );
  return (
    <section id="ma-liste" aria-labelledby="ma-liste-titre" className="space-y-4 text-[18px]">
      <h2 id="ma-liste-titre" className="text-fg text-[22px] font-bold">
        {T.titre}
      </h2>
      <p className="text-fg-soft">{T.intro}</p>
      {/* Toujours rendue : un lecteur d'écran n'annonce que les changements d'une zone déjà là. */}
      <p role="status" className="font-bold empty:!m-0">
        {message}
      </p>
      {lignes === null ? (
        <p role="alert" className="bg-paper border-border-strong rounded-2xl border-2 px-4 py-3">
          {T.erreur}
        </p>
      ) : (
        <>
          {lignes.length === 0 ? (
            <EtatVide icone="entreprises" phrase={T.vide} />
          ) : (
            <ul className="space-y-3">
              {lignes.map((l) => (
                <li key={l.id} className="bg-paper border-border rounded-2xl border px-4 py-3">
                  <h3 className="text-fg text-[19px] font-bold break-words">{l.denomination}</h3>
                  {l.ville ? <p className="text-fg-soft break-words">{l.ville}</p> : null}
                  {l.note ? <p className="mt-2 break-words whitespace-pre-line">{l.note}</p> : null}
                  <p className="mt-1">
                    <a href={`${contexte.base}/entreprises#declarer`} className={LIEN}>
                      {T.declarer}
                      <span className="sr-only"> {l.denomination}</span>
                    </a>
                  </p>
                  <details>
                    <summary className={LIEN}>
                      {T.maNote}
                      <span className="sr-only"> : {l.denomination}</span>
                    </summary>
                    <form action={noterLigneAction} className="space-y-3 py-2">
                      {caches}
                      <input type="hidden" name="ligne" value={l.id} />
                      <label className="block">
                        <span className="sr-only">
                          {T.maNote} : {l.denomination}
                        </span>
                        <textarea
                          name="note"
                          rows={3}
                          maxLength={LONGUEUR_NOTE}
                          defaultValue={l.note ?? ""}
                          className={`${CHAMP} py-2`}
                        />
                      </label>
                      <p className="text-fg-soft">{T.conseilNote}</p>
                      <button type="submit" className={PLEIN}>
                        {T.enregistrer}
                      </button>
                    </form>
                  </details>
                  <details>
                    <summary className={LIEN}>
                      {T.retirer}
                      <span className="sr-only"> {l.denomination}</span>
                    </summary>
                    <form action={retirerLigneAction} className="space-y-3 py-2">
                      {caches}
                      <input type="hidden" name="ligne" value={l.id} />
                      <p>{T.avertissementRetrait}</p>
                      <button type="submit" className={PLEIN}>
                        {T.confirmerRetrait}
                      </button>
                    </form>
                  </details>
                </li>
              ))}
            </ul>
          )}
          <details className="bg-paper border-border rounded-2xl border" open={resultat === "nom"}>
            <summary
              className={`text-terracotta-deep ${FOCUS} flex min-h-[48px] cursor-pointer items-center rounded-2xl px-4 font-bold`}
            >
              {T.ajouter}
            </summary>
            <form
              action={ajouterLigneAction}
              className="border-border space-y-3 border-t px-4 py-3"
            >
              {caches}
              <label className="block">
                <span className="block">{T.nom}</span>
                <input name="nom" required maxLength={LONGUEUR_NOM} className={CHAMP} />
              </label>
              <label className="block">
                <span className="block">{T.ville}</span>
                <input name="ville" maxLength={LONGUEUR_VILLE} className={CHAMP} />
              </label>
              <label className="block">
                <span className="block">{T.note}</span>
                <textarea
                  name="note"
                  rows={3}
                  maxLength={LONGUEUR_NOTE}
                  className={`${CHAMP} py-2`}
                />
              </label>
              <p className="text-fg-soft">{T.conseilNote}</p>
              <button type="submit" className={PLEIN}>
                {T.boutonAjouter}
              </button>
            </form>
          </details>
        </>
      )}
    </section>
  );
}
