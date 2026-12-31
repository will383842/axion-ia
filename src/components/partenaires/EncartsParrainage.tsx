import type { ReactNode } from "react";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { type OffrePartenaire } from "@/content/partenaires/offres";
import {
  classeEvenementPartenaire,
  ligneLegale,
  ligneReserveBoursoBank,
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
 * Aucun encart partenaire dans la colonne collante ; une seule ligne légale par encart.
 */

/**
 * Assemble des classes avec UN espace entre elles. Pas de gabarit `pa-duo${x ? " x2" : ""}` : le plugin Tailwind de
 * Prettier retire l'espace de tête du littéral et recolle les noms (`pa-duox2`).
 */
const cx = (...classes: Array<string | false | null | undefined>): string =>
  classes.filter(Boolean).join(" ");

const NBSP = "\u00a0";
const euros = (n: number): string => `${n}${NBSP}€`;

interface Contexte {
  mode: Exclude<ModeParrainage, "aucun">;
  offres: readonly OffrePartenaire[];
  total: number | null;
  maintenant: Date;
}

function contexte(maintenant: Date): Contexte | null {
  if (!parrainageActif()) return null;
  const mode = modeParrainage();
  if (mode === "aucun") return null;
  const offres = offresVisibles();
  return {
    mode,
    offres,
    total: mode === "duo" ? totalPrimes(offres, maintenant) : null,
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
  const libelle = perso ? "Ouvrir mon compte perso" : "Ouvrir mon compte pro";
  return (
    <div className={cx("pa-carte", perso && "perso")}>
      <div className="pa-tete">
        <span className="pa-nom">{o.nom}</span>
        <span className="pa-cap">{o.etiquette}</span>
      </div>
      <p className="pa-nature">{o.nature}</p>
      {prime !== null ? (
        <p className="pa-prime">
          <strong>{euros(prime)}</strong>
          <span>offerts</span>
        </p>
      ) : null}
      <Points points={o.points} />
      <a
        className={cx("pa-btn", perso && "contour", classeEvenementPartenaire(o.id, place))}
        href={o.lien}
        target="_blank"
        rel="sponsored nofollow noopener"
        aria-label={`${libelle}, ${o.nom} (nouvel onglet, lien de parrainage)`}
      >
        {libelle}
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

/** UNE seule ligne légale par encart : nature du lien, émetteur(s), liens vers les conditions. Sans date. */
export function PetiteLigne({ offres }: { offres: readonly OffrePartenaire[] }) {
  const { debut, liens } = ligneLegale(offres);
  const corps: ReactNode[] = liens.map((l, i) => (
    <span key={l.url}>
      {i > 0 ? " et " : null}
      <a href={l.url} target="_blank" rel="noopener nofollow">
        {l.texte}
      </a>
    </span>
  ));
  const reserve = offres.map(ligneReserveBoursoBank).find((r) => r !== null);
  return (
    <p className="pa-mini">
      {debut}
      {corps}
      {reserve ? ` · ${reserve}` : null}
    </p>
  );
}

/**
 * La feuille `partenaires.css`. UNE SEULE PAR PAGE : la feuille de page n'est plus dédoublonnée par React
 * (cf. `feuille-en-ligne.tsx`), chaque encart qui l'écrit l'écrit en entier (7 Ko). Une page qui pose plusieurs
 * encarts écrit `<FeuillePartenaires />` une fois, avant le premier, et passe `feuille={false}` à chacun
 * (`EncartParrainage`, `FinParrainage`, `BarreParrainage`, `EncartSystemeIo`).
 * Par défaut (`feuille` absent), chaque encart écrit encore sa feuille : il reste habillé posé seul.
 */
export function FeuillePartenaires() {
  return <FeuillePage2027 cle="partenaires" />;
}

/**
 * Hors du blog : la feuille des encarts, puis sa retouche de tailles de texte (règle de forme des pages 2027).
 * À écrire une fois par page ; les encarts reçoivent alors `feuille={false}`.
 */
export function FeuillesPartenairesHorsBlog() {
  return (
    <>
      <FeuillePartenaires />
      <FeuillePage2027 cle="partenaires-lisible" />
    </>
  );
}

const ARIA_PUB = "Publicité : offre partenaire";

export function EncartParrainage({
  maintenant,
  id = "offres-parrainage",
  feuille = true,
}: {
  maintenant: Date;
  id?: string;
  /** `false` : la page a déjà écrit `<FeuillePartenaires />` plus haut. */
  feuille?: boolean;
}) {
  const c = contexte(maintenant);
  if (!c) return null;
  const m = montantTitre(c);
  const titre =
    c.mode === "duo"
      ? m !== null
        ? `Pro et perso${NBSP}: jusqu’à ${euros(m)} offerts`
        : "Pro et perso, deux comptes en ligne"
      : m !== null
        ? `Votre compte pro${NBSP}: ${euros(m)} offerts`
        : "Votre compte pro en ligne";
  return (
    <aside className="pa-encart" id={id} aria-label={ARIA_PUB} data-nosnippet>
      {feuille ? <FeuillePartenaires /> : null}
      <Pub />
      <p className="pa-t">{titre}</p>
      <div className={cx("pa-duo", c.mode === "duo" && "x2")}>
        <Cartes c={c} place="encart" />
      </div>
      <PetiteLigne offres={c.offres} />
    </aside>
  );
}

/** Même encart, sans prime ni prix : pour les pages qui n'affichent aucun montant (cas concrets, comparatifs). */
function sansMontants(c: Contexte): Contexte {
  return {
    ...c,
    total: null,
    offres: c.offres.map((o) => ({
      ...o,
      prime: null,
      points: o.points.filter((t) => !t.includes("€")) as unknown as OffrePartenaire["points"],
    })),
  };
}

/** Titre de la carte de fin : montant tiré de `c.total` (duo) ou de la prime de Finom (solo) ; null = sans somme. */
function titreFin(c: Contexte): ReactNode {
  const m = montantTitre(c);
  if (c.mode === "duo") {
    return m !== null ? (
      <>
        Deux comptes, <em className="acc">jusqu’à {euros(m)} offerts</em>
      </>
    ) : (
      "Deux comptes en ligne"
    );
  }
  return m !== null ? (
    <>
      Un compte pro, <em className="acc">{euros(m)} offerts</em>
    </>
  ) : (
    "Un compte pro en ligne"
  );
}

export function FinParrainage({
  maintenant,
  cible = false,
  feuille = true,
  sansMontant = false,
}: {
  maintenant: Date;
  cible?: boolean;
  /** `false` : la page a déjà écrit `<FeuillePartenaires />` plus haut. */
  feuille?: boolean;
  /** `true` : ni prime ni prix (titre sans somme, points chiffrés en euros retirés). */
  sansMontant?: boolean;
}) {
  const base = contexte(maintenant);
  if (!base) return null;
  const c = sansMontant ? sansMontants(base) : base;
  const duo = c.mode === "duo";
  return (
    <aside
      className="pa-fin"
      id={cible ? "offres-parrainage" : undefined}
      aria-label={ARIA_PUB}
      data-nosnippet
    >
      {feuille ? <FeuillePartenaires /> : null}
      {duo && c.total !== null ? (
        <span className="pa-cachet" aria-hidden="true">
          Jusqu’à<b>{euros(c.total)}</b>offerts
        </span>
      ) : null}
      <Pub />
      <p className="pa-t">{titreFin(c)}</p>
      <div className={cx("pa-duo", duo && "x2")}>
        <Cartes c={c} place="fin" />
      </div>
      <PetiteLigne offres={c.offres} />
    </aside>
  );
}

/** Barre fine sous 1000 px : case à cocher + CSS, aucun script. À poser en dernier enfant du cadre. */
export function BarreParrainage({
  maintenant,
  feuille = true,
}: {
  maintenant: Date;
  /** `false` : la page a déjà écrit `<FeuillePartenaires />` plus haut. */
  feuille?: boolean;
}) {
  const c = contexte(maintenant);
  if (!c) return null;
  const duo = c.mode === "duo";
  const m = montantTitre(c);
  const texte =
    m === null
      ? "Ouvrir un compte en ligne"
      : duo
        ? `Jusqu’à ${euros(m)} offerts`
        : `${euros(m)} offerts`;
  return (
    <>
      {feuille ? <FeuillePartenaires /> : null}
      <input
        className="pa-cc"
        type="checkbox"
        id="pa-ferme"
        aria-label="Masquer l’offre de parrainage"
      />
      <div
        className={cx("pa-barre", duo && "duo")}
        role="complementary"
        aria-label={ARIA_PUB}
        data-nosnippet
      >
        <div className="pa-txt">
          <small>Publicité · lien de parrainage</small>
          <b>{texte}</b>
        </div>
        <a
          className={cx("pa-btn", classeEvenementPartenaire(duo ? "les-deux" : "finom", "barre"))}
          href="#offres-parrainage"
        >
          Voir les offres de parrainage
        </a>
        <label className="pa-x" htmlFor="pa-ferme" title="Masquer">
          <span aria-hidden="true">✕</span>
          <span className="pa-sr">Masquer l’offre</span>
        </label>
      </div>
    </>
  );
}
