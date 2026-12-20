import type { ReactNode } from "react";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { type OffrePartenaire } from "@/content/partenaires/offres";
import {
  classeEvenementPartenaire,
  ligneReserve,
  modeParrainage,
  offresVisibles,
  parrainageActif,
  primeAffichable,
  totalPrimes,
  type ModeParrainage,
} from "@/lib/partenaires/offres-visibles";

/**
 * Encarts de parrainage du blog 2027 (Finom, BoursoBank). Composants SERVEUR : aucun script, aucune image, aucune
 * donnée structurée. Textes et liens viennent de `src/content/partenaires/offres.ts`, jamais d'une maquette.
 * Chaque forme rend `null` si l'interrupteur `PARRAINAGE_BLOC=off` est posé ou si aucune offre n'a de lien.
 */

const NBSP = "\u00a0";
const euros = (n: number): string => `${n}${NBSP}€`;

interface Contexte {
  mode: Exclude<ModeParrainage, "aucun">;
  offres: readonly OffrePartenaire[];
  total: number | null;
  dateIso: string;
  maintenant: Date;
}

function contexte(maintenant: Date): Contexte | null {
  if (!parrainageActif()) return null;
  const mode = modeParrainage(maintenant);
  if (mode === "aucun") return null;
  const offres = offresVisibles(maintenant);
  const dateIso =
    offres
      .map((o) => o.primeVerifieeLe ?? "")
      .sort()
      .at(-1) || "2026-12-20";
  return {
    mode,
    offres,
    total: mode === "duo" ? totalPrimes(offres, maintenant) : null,
    dateIso,
    maintenant,
  };
}

/** Montant à citer dans un titre : le total en duo, la prime de Finom en solo ; `null` si non vérifié. */
function montantTitre(c: Contexte): number | null {
  if (c.mode === "duo") return c.total;
  return c.offres[0] ? primeAffichable(c.offres[0], c.maintenant) : null;
}

function Pub() {
  return <span className="pa-pub">Publicité · lien de parrainage</span>;
}

function Points({ points }: { points: readonly string[] }) {
  return (
    <ul className="pa-pts">
      {points.map((t) => (
        <li key={t}>{t === "IBAN français" ? <span className="nw">{t}</span> : t}</li>
      ))}
    </ul>
  );
}

function CarteOffre({
  o,
  place,
  maintenant,
}: {
  o: OffrePartenaire;
  place: string;
  maintenant: Date;
}) {
  const prime = primeAffichable(o, maintenant);
  const perso = o.cible === "perso";
  return (
    <div className={`pa-carte ${o.cible}`}>
      <div className="pa-tete">
        <span className="pa-nom">{o.nom}</span>
        <span className="pa-cap">{o.etiquette}</span>
      </div>
      <p className="pa-nature">{o.nature}</p>
      {prime !== null ? (
        <p className="pa-prime">
          <strong>{euros(prime)}</strong>
          <span>pour vous, à l’ouverture</span>
        </p>
      ) : null}
      <Points points={o.points} />
      <a
        className={`pa-btn${perso ? "contour" : ""} ${classeEvenementPartenaire(o.id, place)}`.trimEnd()}
        href={o.lien}
        target="_blank"
        rel="sponsored noopener"
        aria-label={`Ouvrir un compte ${o.cible} ${o.nom} (nouvel onglet, lien de parrainage)`}
      >
        {perso ? "Ouvrir mon compte perso" : "Ouvrir mon compte pro"}
      </a>
    </div>
  );
}

function Cartes({ c, place }: { c: Contexte; place: string }) {
  return (
    <>
      {c.offres.map((o) => (
        <CarteOffre key={o.id} o={o} place={place} maintenant={c.maintenant} />
      ))}
    </>
  );
}

/** Une seule petite ligne par encart : réserve, date, liens vers les conditions. */
export function PetiteLigne({
  mode,
  date,
  offres,
}: {
  mode: Exclude<ModeParrainage, "aucun">;
  date: string;
  offres: readonly OffrePartenaire[];
}) {
  const [reserve = "", nature = ""] = ligneReserve(mode, date).split(" · ");
  const liens: ReactNode[] = offres.map((o, i) => (
    <span key={o.id}>
      {i > 0 ? ", " : null}
      <a href={o.conditionsUrl} target="_blank" rel="noopener nofollow">
        {mode === "duo" ? `conditions ${o.nom}` : "conditions"}
      </a>
    </span>
  ));
  return (
    <p className="pa-mini pa-sous">
      {reserve} ({liens}) · {nature}
    </p>
  );
}

const ARIA_PUB = "Publicité : offre partenaire";

export function RailParrainage({ maintenant }: { maintenant: Date }) {
  const c = contexte(maintenant);
  if (!c) return null;
  const m = montantTitre(c);
  const titre =
    c.mode === "duo" ? (
      m !== null ? (
        <>
          Deux comptes, <em className="acc">{euros(m)}</em> pour vous
        </>
      ) : (
        <>Deux comptes en ligne</>
      )
    ) : m !== null ? (
      <>
        Votre compte pro, <em className="acc">{euros(m)}</em> pour vous
      </>
    ) : (
      <>Votre compte pro en ligne</>
    );
  return (
    <aside className="pa-rail" aria-label={ARIA_PUB} data-nosnippet>
      <FeuillePage2027 cle="partenaires" />
      <Pub />
      <p className="pa-t">{titre}</p>
      <Cartes c={c} place="rail" />
      <PetiteLigne mode={c.mode} date={c.dateIso} offres={c.offres} />
    </aside>
  );
}

export function EncartParrainage({
  maintenant,
  id = "offres-parrainage",
}: {
  maintenant: Date;
  id?: string;
}) {
  const c = contexte(maintenant);
  if (!c) return null;
  const m = montantTitre(c);
  const titre =
    c.mode === "duo"
      ? m !== null
        ? `Pro et perso${NBSP}: jusqu’à ${euros(m)} pour vous`
        : "Pro et perso, deux comptes en ligne"
      : m !== null
        ? `Votre compte pro${NBSP}: ${euros(m)} pour vous`
        : "Votre compte pro en ligne";
  return (
    <aside className="pa-encart" id={id} aria-label={ARIA_PUB} data-nosnippet>
      <FeuillePage2027 cle="partenaires" />
      <Pub />
      <p className="pa-t">{titre}</p>
      <div className={`pa-duo${c.mode === "duo" ? "x2" : ""}`}>
        <Cartes c={c} place="encart" />
      </div>
      <PetiteLigne mode={c.mode} date={c.dateIso} offres={c.offres} />
    </aside>
  );
}

export function FinParrainage({
  maintenant,
  cible = false,
}: {
  maintenant: Date;
  cible?: boolean;
}) {
  const c = contexte(maintenant);
  if (!c) return null;
  const duo = c.mode === "duo";
  return (
    <aside
      className="pa-fin"
      id={cible ? "offres-parrainage" : undefined}
      aria-label={ARIA_PUB}
      data-nosnippet
    >
      <FeuillePage2027 cle="partenaires" />
      {duo && c.total !== null ? (
        <span className="pa-cachet" aria-hidden="true">
          Jusqu’à<b>{euros(c.total)}</b>pour vous
        </span>
      ) : null}
      <Pub />
      <p className="pa-t">
        Payez <em className="acc">moins</em> {duo ? "pour vos comptes" : "pour votre compte pro"}
      </p>
      <p className="pa-l">
        {duo
          ? "Un compte pro chez Finom, un compte perso chez BoursoBank : chaque établissement verse sa prime à l’ouverture."
          : "Un compte professionnel en ligne chez Finom, qui verse sa prime à l’ouverture."}
      </p>
      <div className={`pa-duo${duo ? "x2" : ""}`}>
        <Cartes c={c} place="fin" />
      </div>
      <PetiteLigne mode={c.mode} date={c.dateIso} offres={c.offres} />
    </aside>
  );
}

/** Barre fine sous 1000 px : case à cocher + CSS, aucun script. À poser en dernier enfant du cadre. */
export function BarreParrainage({ maintenant }: { maintenant: Date }) {
  const c = contexte(maintenant);
  if (!c) return null;
  const duo = c.mode === "duo";
  const m = montantTitre(c);
  const texte =
    m === null
      ? "Ouvrir un compte en ligne"
      : duo
        ? `Jusqu’à ${euros(m)} pour vous`
        : `${euros(m)} pour vous`;
  return (
    <>
      <FeuillePage2027 cle="partenaires" />
      <input
        className="pa-cc"
        type="checkbox"
        id="pa-ferme"
        aria-label="Masquer l’offre de parrainage"
      />
      <div
        className={`pa-barre${duo ? "duo" : ""}`}
        role="complementary"
        aria-label={ARIA_PUB}
        data-nosnippet
      >
        <div className="pa-txt">
          <small>Publicité · lien de parrainage</small>
          <b>{texte}</b>
        </div>
        <a
          className={`pa-btn ${classeEvenementPartenaire(duo ? "les-deux" : "finom", "barre")}`.trimEnd()}
          href="#offres-parrainage"
        >
          Voir
        </a>
        <label className="pa-x" htmlFor="pa-ferme" title="Masquer">
          <span aria-hidden="true">✕</span>
          <span className="pa-sr">Masquer l’offre</span>
        </label>
      </div>
    </>
  );
}
