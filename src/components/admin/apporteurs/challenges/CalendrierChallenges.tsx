"use client";
// use-client: useActionState (rapport d'import, de duplication et fichier exporté).

// Calendrier des challenges : importer, exporter, dupliquer. Tout ce qui est créé est un brouillon.

import { startTransition, useActionState } from "react";

import {
  dupliquerCalendrierAction,
  exporterCalendrierAction,
  importerCalendrierAction,
  programmerPublicationAction,
  type EtatProgrammation,
  type EtatCalendrier,
} from "@/features/apporteurs-reseau/actions-calendrier-console";

const LIBELLES = {
  a_creer: "Sera créé",
  cree: "Créé",
  deja_present: "Déjà présent",
  refuse: "Refusé",
} as const;

const bouton = "rounded border px-3 py-1";
const champ = "w-full min-w-0 rounded border px-2 py-1";
const titre = "text-[length:var(--text-admin-lg)] font-semibold";
// 24 px : la taille de cible conseillée.
const caseACocher = "mr-2 h-6 w-6 align-middle";

function Rapport({ etat }: { etat: EtatCalendrier }) {
  if (etat.etat === "erreur")
    return (
      <p role="alert" className="text-[color:var(--color-admin-danger)]">
        {etat.message}
      </p>
    );
  if (etat.etat !== "rapport") return null;
  return (
    <div role="status">
      <p>{etat.message}</p>
      <ul className="mt-2 flex flex-col gap-1">
        {etat.lignes.map((l) => (
          <li key={l.id} className="break-words">
            <strong>{LIBELLES[l.etat]}</strong> : {l.titre || l.id}
            {l.motif ? ` (${l.motif})` : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CalendrierChallenges({
  challenges,
}: {
  challenges: { id: string; libelle: string }[];
}) {
  const [imp, importer, enImport] = useActionState<EtatCalendrier, FormData>(
    importerCalendrierAction,
    { etat: "initial" },
  );
  const [exp, exporter, enExport] = useActionState<EtatCalendrier>(exporterCalendrierAction, {
    etat: "initial",
  });
  const [dup, dupliquer, enCopie] = useActionState<EtatCalendrier, FormData>(
    dupliquerCalendrierAction,
    { etat: "initial" },
  );
  return (
    <>
      <section className="flex flex-col gap-[var(--space-admin-3)]">
        <h2 className={titre}>Importer un calendrier</h2>
        <form
          action={importer}
          // Sans cela, React vide le formulaire : le fichier essayé à blanc ne serait plus choisi.
          onSubmit={(e) => {
            e.preventDefault();
            const bouton = (e.nativeEvent as SubmitEvent).submitter;
            const fd = new FormData(e.currentTarget, bouton);
            startTransition(() => importer(fd));
          }}
          className="flex flex-col gap-2"
        >
          <label htmlFor="fichier">Fichier du calendrier (JSON)</label>
          <input id="fichier" name="fichier" type="file" accept=".json,application/json" required />
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              name="geste"
              value="simuler"
              disabled={enImport}
              className={bouton}
            >
              Essayer à blanc
            </button>
            <button
              type="submit"
              name="geste"
              value="importer"
              disabled={enImport}
              className={bouton}
            >
              Créer les brouillons
            </button>
          </div>
        </form>
        <Rapport etat={imp} />
      </section>

      <section className="flex flex-col gap-[var(--space-admin-3)]">
        <h2 className={titre}>Exporter</h2>
        <form action={exporter}>
          <button type="submit" disabled={enExport} className={bouton}>
            Préparer le fichier
          </button>
        </form>
        <Rapport etat={exp} />
        {exp.etat === "export" ? (
          <a
            href={`data:application/json;charset=utf-8,${encodeURIComponent(exp.json)}`}
            download="calendrier-challenges.json"
            className="underline"
          >
            Télécharger le calendrier
          </a>
        ) : null}
      </section>

      <section className="flex flex-col gap-[var(--space-admin-3)]">
        <h2 className={titre}>Dupliquer</h2>
        {challenges.length === 0 ? <p>Aucun challenge à dupliquer pour le moment.</p> : null}
        <form action={dupliquer} className="grid grid-cols-1 gap-2 md:grid-cols-3 [&>*]:min-w-0">
          <label className="flex flex-col gap-1">
            Challenge
            <select name="id" className={champ}>
              {challenges.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.libelle}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Décalage en mois
            <input name="mois" type="number" min={1} max={24} defaultValue={1} className={champ} />
          </label>
          <button type="submit" name="geste" value="un" disabled={enCopie} className={bouton}>
            Dupliquer ce challenge
          </button>
          <label className="flex flex-col gap-1">
            Année à recopier
            <input name="annee" type="number" defaultValue={2027} className={champ} />
          </label>
          <button type="submit" name="geste" value="annee" disabled={enCopie} className={bouton}>
            Dupliquer l’année en brouillons
          </button>
        </form>
        <Rapport etat={dup} />
      </section>
    </>
  );
}

export function ProgrammerPublication({
  id,
  version,
  empreinte,
  accordMax,
  peutAnnoncer = false,
}: {
  id: string;
  version: string;
  empreinte: string;
  accordMax: number;
  /** Faux : annonces éteintes, droit absent ou règle propre à chacun. La case n'existe pas. */
  peutAnnoncer?: boolean;
}) {
  const [etat, programmer, enCours] = useActionState<EtatProgrammation, FormData>(
    programmerPublicationAction,
    { message: null },
  );
  return (
    <form
      action={programmer}
      // Sans cela, React vide le formulaire : la saisie serait perdue à chaque refus.
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => programmer(fd));
      }}
      className="mt-2 flex flex-col gap-2"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="empreinte" value={empreinte} />
      <label className="flex flex-col gap-1">
        Jour de publication
        <input name="jour" type="date" required className={champ} />
      </label>
      <label className="flex flex-col gap-1">
        Référence de l’accord (qui, quand). N’écrivez aucun nom d’apporteur.
        <input name="accord" required maxLength={accordMax} className={champ} />
      </label>
      <label>
        <input type="checkbox" name="oui" value="oui" required className={caseACocher} /> J’ai le
        oui pour ce challenge, ce règlement et cette date.
      </label>
      <label>
        <input type="checkbox" name="dejaCommence" value="oui" className={caseACocher} /> La date
        suit le premier jour : je publie un challenge déjà commencé.
      </label>
      <label>
        <input type="checkbox" name="affiche" value="oui" className={caseACocher} /> Chaque carte de
        l’affiche correspond à un article du règlement (si le challenge en a).
      </label>
      {peutAnnoncer ? (
        <label>
          <input type="checkbox" name="annoncer" value="oui" className={caseACocher} /> et
          l’annoncer le 20
        </label>
      ) : null}
      {etat.message ? (
        <p role="alert" className="text-[color:var(--color-admin-danger)]">
          {etat.message}
        </p>
      ) : null}
      <button type="submit" disabled={enCours} className={`self-start ${bouton}`}>
        Programmer
      </button>
    </form>
  );
}
