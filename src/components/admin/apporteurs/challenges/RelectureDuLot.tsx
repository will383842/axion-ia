"use client";
// use-client: useActionState, et la case d'annonce qui change les lignes avant l'accord.

// Publier plusieurs brouillons : les contrôles en haut, chaque challenge, puis UN SEUL accord (le nombre à
// taper). Le serveur rejoue tout : rien ici ne publie à lui seul.

import { startTransition, useActionState, useState, type ReactNode } from "react";

import {
  publierPlusieursAction,
  type ControleDuLot,
  type EtatProgrammation,
} from "@/features/apporteurs-reseau/actions-calendrier-console";

export interface LigneDuLot {
  id: string;
  version: string;
  titre: string;
  /** Dates, paiement, niveaux, réservé, règlement : rendus par la page. */
  fiche: ReactNode;
  annoncable: boolean;
  jourAnnonce: string;
  destinataires: number | null;
  dejaCommence: boolean;
  cartes: boolean;
}

const dateFr = (iso: string) => iso.split("-").reverse().join("/");
const caseEtTexte = "flex min-h-[48px] items-center gap-3";
const cadre = "rounded-lg border p-3 sm:p-4";

function annonceDe(l: LigneDuLot, annoncer: boolean): string {
  if (!l.annoncable) return "Ne s’annonce pas : sa règle est propre à chacun.";
  if (!annoncer) return "Pas d’annonce par e-mail.";
  const combien =
    l.destinataires === null
      ? "destinataires inconnus"
      : `${l.destinataires} destinataire${l.destinataires > 1 ? "s" : ""} estimé${l.destinataires > 1 ? "s" : ""} aujourd’hui`;
  return `Annonce prévue le ${dateFr(l.jourAnnonce)}, ${combien}.`;
}

export function RelectureDuLot({
  controles,
  lignes,
  manquants,
  annonceDisponible,
  lectureSeule = false,
}: {
  controles: ControleDuLot[];
  lignes: LigneDuLot[];
  /** Cochés qui ne sont plus des brouillons lisibles. */
  manquants: number;
  annonceDisponible: boolean;
  /** Un administrateur relit, sans pouvoir publier : ni case, ni accord, ni bouton. */
  lectureSeule?: boolean;
}) {
  const [etat, publier, enCours] = useActionState<EtatProgrammation, FormData>(
    publierPlusieursAction,
    { message: null },
  );
  const [annoncer, setAnnoncer] = useState(annonceDisponible);
  const [nombre, setNombre] = useState("");
  // Sans annonce, le contrôle de l'annonce n'a plus d'objet. Le serveur fait le même calcul.
  const lus = controles.map((c) =>
    c.cle === "annonce" && !annoncer ? { ...c, etat: "oui" as const } : c,
  );
  const ouvert = manquants === 0 && lignes.length > 0 && lus.every((c) => c.etat === "oui");
  const n = lignes.length;

  return (
    <form
      action={publier}
      // Sans cela, React vide le formulaire : la saisie serait perdue à chaque refus.
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => publier(fd));
      }}
      className="flex min-w-0 flex-col gap-[var(--space-admin-4)]"
    >
      <section aria-label="Contrôles" className={cadre}>
        <h2 className="font-semibold">Contrôles</h2>
        <ul className="mt-2 flex flex-col gap-1">
          {lus.map((c) => (
            <li key={c.cle} className="flex gap-2 break-words">
              <span aria-hidden="true">{c.etat === "oui" ? "✓" : "✗"}</span>
              <span className={c.etat === "oui" ? "" : "text-[color:var(--color-admin-danger)]"}>
                {c.libelle} : {c.etat}
              </span>
            </li>
          ))}
        </ul>
        {manquants > 0 ? (
          <p role="alert" className="mt-2 text-[color:var(--color-admin-danger)]">
            Relisez : un challenge a changé. Revenez au calendrier et cochez de nouveau.
          </p>
        ) : null}
      </section>

      {lectureSeule ? (
        <p>Lecture seule : publier est réservé au super administrateur.</p>
      ) : annonceDisponible ? (
        <label className={caseEtTexte}>
          <input
            type="checkbox"
            name="annoncer"
            value="oui"
            checked={annoncer}
            onChange={(e) => setAnnoncer(e.target.checked)}
            className="size-6 shrink-0"
          />
          <span>Annoncer chaque challenge par e-mail, à sa date.</span>
        </label>
      ) : (
        <p>Aucun e-mail d’annonce ne partira.</p>
      )}

      {lignes.map((l) => (
        <section key={l.id} aria-label={l.titre} className={`${cadre} min-w-0`}>
          <input type="hidden" name="id" value={l.id} />
          <input type="hidden" name={`version-${l.id}`} value={l.version} />
          <h2 className="font-semibold break-words">{l.titre}</h2>
          {l.fiche}
          {lectureSeule ? null : <p className="mt-2 break-words">{annonceDe(l, annoncer)}</p>}
        </section>
      ))}

      {lectureSeule ? null : (
        <section aria-label="Accord" className={`${cadre} flex flex-col gap-2`}>
          <h2 className="font-semibold">Votre accord</h2>
          <p>
            En confirmant, vous attestez avoir relu chaque règle et chaque règlement, savoir qu’une
            fois vus ils ne changent plus, et que les conditions sont les mêmes pour tous les
            apporteurs.
          </p>
          {lignes.some((l) => l.dejaCommence) ? (
            <label className={caseEtTexte}>
              <input
                type="checkbox"
                name="dejaCommence"
                value="oui"
                required
                className="size-6 shrink-0"
              />
              <span>Je publie aussi un challenge déjà commencé.</span>
            </label>
          ) : null}
          {lignes.some((l) => l.cartes) ? (
            <label className={caseEtTexte}>
              <input
                type="checkbox"
                name="affiche"
                value="oui"
                required
                className="size-6 shrink-0"
              />
              <span>Chaque carte d’affiche correspond à un article de son règlement.</span>
            </label>
          ) : null}
          <label className="flex flex-col gap-1">
            Pour confirmer, tapez le nombre de challenges cochés ({n})
            <input
              name="nombre"
              inputMode="numeric"
              autoComplete="off"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="min-h-[48px] w-32 rounded border px-3"
            />
          </label>
          {etat.message ? (
            <p role="alert" className="break-words text-[color:var(--color-admin-danger)]">
              {etat.message}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={!ouvert || nombre.trim() !== String(n) || enCours}
            aria-busy={enCours || undefined}
            className="admin-button min-h-[48px]! self-start disabled:opacity-50"
          >
            Publier {n > 1 ? `les ${n} challenges` : "le challenge"}
          </button>
        </section>
      )}
    </form>
  );
}
