"use client";
// use-client: les listes (mois facultatif, année) composent la période dans UN champ du même nom que l'ancien
// champ texte (`q_etape_N_periode`) : le serveur reçoit exactement le même texte qu'avant (voir `periode.ts`).
// Sans JavaScript, la valeur déjà enregistrée repart telle quelle (champ caché). Une période libre non reconnue (ancien brouillon)
// reste dans un champ texte de secours, jamais perdue ; choisir dans les listes la remplace.

import { useRef, useState, useSyncExternalStore } from "react";

import {
  composerPeriode,
  finAvantDebut,
  lirePeriode,
  NOMS_MOIS,
  type PeriodeSaisie,
} from "./periode";

const LISTE =
  "border-border-strong bg-paper focus:border-terracotta focus:outline-terracotta block min-h-[52px] w-full rounded-xl border px-3 text-[18px] focus:outline-2 focus:outline-offset-1";
const ETIQ = "text-fg-soft block text-[18px] font-semibold";

export interface TextesPeriode {
  debut: string;
  fin: string;
  mois: string;
  annee: string;
  sansMois: string;
  sansAnnee: string;
  enCours: string;
  exemple: string;
  votrePeriode: string;
  secours: string;
  secoursAide: string;
  finAvantDebut: string;
}

export function ChampPeriode({
  nom,
  id,
  valeur,
  anneeCourante,
  max,
  textes: T,
  idErreurServeur,
}: {
  nom: string;
  /** Identifiant du message d'erreur du serveur (affiché par le formulaire sous ce champ), relié à la liste « année » du début. */
  idErreurServeur?: string | undefined;
  /** Identifiant de l'ancre `#q-etape_N_periode` : porté par la liste « année » du début. */
  id: string;
  valeur: string;
  anneeCourante: number;
  max: number;
  textes: TextesPeriode;
}) {
  const lue =
    valeur.trim() === ""
      ? { debutMois: 0, debutAnnee: 0, finMois: 0, finAnnee: 0, enCours: false }
      : lirePeriode(valeur);
  const [libre, setLibre] = useState(lue === null);
  const [p, setP] = useState<PeriodeSaisie>(
    lue ?? { debutMois: 0, debutAnnee: 0, finMois: 0, finAnnee: 0, enCours: false },
  );
  const [texte, setTexte] = useState(valeur);
  // Avant le JavaScript : un champ texte réel (<noscript>) ; ensuite, le champ caché composé par les listes.
  const monte = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const sortie = useRef<HTMLInputElement>(null);
  const finAnnee = useRef<HTMLSelectElement>(null);
  const annees = Array.from({ length: anneeCourante - 1959 }, (_, i) => anneeCourante - i);
  const erreur = finAvantDebut(p);

  function changer(suite: Partial<PeriodeSaisie>) {
    const n = { ...p, ...suite };
    if (n.enCours) n.finMois = n.finAnnee = 0;
    const chaine = composerPeriode(n);
    setP(n);
    setLibre(false);
    setTexte(chaine);
    // Valeur posée tout de suite : l'assistant relit le formulaire dès l'événement « change ».
    if (sortie.current) sortie.current.value = chaine;
    finAnnee.current?.setCustomValidity(finAvantDebut(n) ? T.finAvantDebut : "");
  }

  const liste = (prefixe: "debut" | "fin", mois: number, annee: number, ids?: string) => (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <label htmlFor={`${id}-${prefixe}-mois`} className={ETIQ}>
          {T.mois}
        </label>
        <select
          id={`${id}-${prefixe}-mois`}
          value={mois}
          disabled={prefixe === "fin" && p.enCours}
          onChange={(e) => changer({ [`${prefixe}Mois`]: Number(e.target.value) })}
          className={`${LISTE} mt-1`}
        >
          <option value={0}>{T.sansMois}</option>
          {NOMS_MOIS.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={ids ?? `${id}-${prefixe}-annee`} className={ETIQ}>
          {T.annee}
        </label>
        <select
          id={ids ?? `${id}-${prefixe}-annee`}
          ref={prefixe === "fin" ? finAnnee : undefined}
          aria-invalid={
            prefixe === "fin" ? (erreur ? true : undefined) : idErreurServeur ? true : undefined
          }
          aria-describedby={
            prefixe === "fin" ? (erreur ? `${id}-fin-erreur` : undefined) : idErreurServeur
          }
          value={annee}
          disabled={prefixe === "fin" && p.enCours}
          onChange={(e) => changer({ [`${prefixe}Annee`]: Number(e.target.value) })}
          className={`${LISTE} mt-1`}
        >
          <option value={0}>{T.sansAnnee}</option>
          {annees.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  return (
    <div data-champ-periode="">
      <div className="grid gap-4">
        {libre ? (
          <div>
            <label htmlFor={`${id}-secours`} className={ETIQ}>
              {T.secours}
            </label>
            <input
              id={`${id}-secours`}
              ref={sortie}
              name={nom}
              maxLength={max}
              value={texte}
              onChange={(e) => setTexte(e.target.value)}
              className={`${LISTE} mt-1`}
            />
            <p className="text-fg-soft mt-1 text-[18px]">{T.secoursAide}</p>
          </div>
        ) : monte ? (
          <input ref={sortie} type="hidden" name={nom} value={texte} readOnly />
        ) : (
          <noscript>
            <label htmlFor={`${id}-secours`} className={ETIQ}>
              {T.secours}
            </label>
            <input
              id={`${id}-secours`}
              name={nom}
              maxLength={max}
              defaultValue={valeur}
              className={`${LISTE} mt-1`}
            />
          </noscript>
        )}
        <fieldset className="grid gap-2">
          <legend className="text-[18px] font-bold">{T.debut}</legend>
          {liste("debut", p.debutMois, p.debutAnnee, id)}
        </fieldset>
        <fieldset className="grid gap-2">
          <legend className="text-[18px] font-bold">{T.fin}</legend>
          {liste("fin", p.finMois, p.finAnnee)}
          <label className="flex min-h-[48px] items-center gap-3 text-[18px]">
            <input
              type="checkbox"
              checked={p.enCours}
              onChange={(e) => changer({ enCours: e.target.checked })}
              className="size-6 shrink-0"
            />
            <span>{T.enCours}</span>
          </label>
        </fieldset>
        <p className="text-fg-soft text-[18px]">{T.exemple}</p>
        {erreur ? (
          <p id={`${id}-fin-erreur`} role="alert" className="text-error text-[18px] font-semibold">
            {T.finAvantDebut}
          </p>
        ) : texte && !libre ? (
          <p aria-live="polite" className="text-[18px]">
            {T.votrePeriode} <strong>{texte}</strong>
          </p>
        ) : null}
      </div>
    </div>
  );
}
