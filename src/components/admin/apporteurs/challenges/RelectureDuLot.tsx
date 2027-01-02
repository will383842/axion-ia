// Publier plusieurs brouillons : les contrôles en haut, chaque challenge, puis UN SEUL accord (le nombre à
// taper). Rendu par le serveur : la case d'annonce change les lignes par le style seul (`group-has`), et le
// serveur rejoue tout à l'accord.

import type { ReactNode } from "react";

import type { ControleDuLot } from "@/features/apporteurs-reseau/actions-calendrier-console";

import { AccordDuLot } from "./AccordDuLot";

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
/** Montré tant que l'annonce est cochée, ou l'inverse. */
const SI_ANNONCE = "group-has-[[data-annonce]:not(:checked)]/lot:hidden";
const SANS_ANNONCE = "hidden group-has-[[data-annonce]:not(:checked)]/lot:flex";

function Controle({ c, classe = "flex" }: { c: ControleDuLot; classe?: string }) {
  return (
    <li className={`gap-2 break-words ${classe}`}>
      <span aria-hidden="true">{c.etat === "oui" ? "✓" : "✗"}</span>
      <span className={c.etat === "oui" ? "" : "text-[color:var(--color-admin-danger)]"}>
        {c.libelle} : {c.etat}
      </span>
    </li>
  );
}

function annonceDe(l: LigneDuLot): string {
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
  const n = lignes.length;
  // Le contrôle de l'annonce n'a plus d'objet si elle est décochée : il ne ferme pas le bouton, le
  // serveur le refait avec le choix envoyé.
  const ferme =
    manquants > 0 || n === 0 || controles.some((c) => c.cle !== "annonce" && c.etat !== "oui");

  const contenu = (
    <>
      <section aria-label="Contrôles" className={cadre}>
        <h2 className="font-semibold">Contrôles</h2>
        <ul className="mt-2 flex flex-col gap-1">
          {controles.map((c) =>
            c.cle === "annonce" && c.etat !== "oui" ? (
              [
                <Controle key={c.cle} c={c} classe={`flex ${SI_ANNONCE}`} />,
                <Controle key="sans" c={{ ...c, etat: "oui" }} classe={SANS_ANNONCE} />,
              ]
            ) : (
              <Controle key={c.cle} c={c} />
            ),
          )}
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
            data-annonce=""
            defaultChecked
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
          {lectureSeule ? null : !l.annoncable ? (
            <p className="mt-2">Ne s’annonce pas : sa règle est propre à chacun.</p>
          ) : annonceDisponible ? (
            <>
              <p className={`mt-2 break-words ${SI_ANNONCE}`}>{annonceDe(l)}</p>
              <p className={`mt-2 ${SANS_ANNONCE}`}>Pas d’annonce par e-mail.</p>
            </>
          ) : (
            <p className="mt-2">Pas d’annonce par e-mail.</p>
          )}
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
              required
              className="min-h-[48px] w-32 rounded border px-3"
            />
          </label>
        </section>
      )}
    </>
  );

  // En lecture seule : ni formulaire, ni bouton.
  if (lectureSeule)
    return <div className="flex min-w-0 flex-col gap-[var(--space-admin-4)]">{contenu}</div>;
  return (
    <AccordDuLot ferme={ferme} libelle={n > 1 ? `Publier les ${n} challenges` : "Publier"}>
      {contenu}
    </AccordDuLot>
  );
}
