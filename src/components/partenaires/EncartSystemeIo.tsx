import type { ReactNode } from "react";
import { FeuillePartenaires } from "@/components/partenaires/EncartsParrainage";
import { OFFRE_SYSTEME_IO, type TuileSystemeIo } from "@/content/partenaires/offres";
import {
  classeEvenementPartenaire,
  ligneReserveSystemeIo,
  parrainageActif,
} from "@/lib/partenaires/offres-visibles";

/**
 * Encart Systeme.io du blog 2027 : composant SERVEUR, quatre icônes SVG EN LIGNE (pas de sprite global).
 * Rend `null` si `PARRAINAGE_BLOC=off`. Le placement (jamais sur sélection ni comparatif, 900 px d'écart avec les autres
 * encarts) est décidé par `placerEncarts`, pas ici.
 */

const ICONES: Record<TuileSystemeIo["id"], ReactNode> = {
  mail: (
    <>
      <rect
        x="3"
        y="5"
        width="18"
        height="14"
        rx="3"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="m4 7 8 6 8-6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  vente: (
    <path
      d="M4 5h16l-6 7v6l-4 2v-8z"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  ),
  site: (
    <>
      <rect
        x="3"
        y="4"
        width="18"
        height="16"
        rx="3"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path d="M3 9h18" fill="none" stroke="currentColor" strokeWidth="2" />
    </>
  ),
  forma: (
    <>
      <rect
        x="3"
        y="4"
        width="18"
        height="12"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path d="m10 8 4 2-4 2z" fill="currentColor" />
      <path d="M8 20h8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
};

/** « e-mail » ne se coupe jamais en fin de ligne. */
function sansCoupure(texte: string): ReactNode {
  const [avant = "", ...apres] = texte.split("e-mail");
  if (apres.length === 0) return texte;
  return (
    <>
      {avant}
      <span className="nw">e-mail</span>
      {apres.join("e-mail")}
    </>
  );
}

export function EncartSystemeIo({
  maintenant,
  feuille = true,
}: {
  maintenant: Date;
  /** `false` : la page a déjà écrit `<FeuillePartenaires />` plus haut (une seule feuille par page). */
  feuille?: boolean;
}) {
  void maintenant;
  const o = OFFRE_SYSTEME_IO;
  if (!parrainageActif() || !o.actif || !o.lien.startsWith("https://")) return null;
  return (
    <aside className="sy-enc" aria-label="Publicité : offre partenaire" data-nosnippet>
      {feuille ? <FeuillePartenaires /> : null}
      <span className="pa-pub">{o.etiquette}</span>
      <p className="sy-t">{o.titre}</p>
      <p className="sy-l">{o.phrase}</p>
      <ul className="sy-tuiles">
        {o.tuiles.map((t) => (
          <li key={t.id}>
            <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
              {ICONES[t.id]}
            </svg>
            <b>{sansCoupure(t.titre)}</b>
            <span>{t.texte}</span>
          </li>
        ))}
      </ul>
      <p className="sy-gratuit">
        <b>{o.gratuit}</b>
        {o.gratuitSuite}
      </p>
      <a
        className={["sy-btn", classeEvenementPartenaire("systemeio", "corps")]
          .filter(Boolean)
          .join(" ")}
        href={o.lien}
        target="_blank"
        rel="sponsored nofollow noopener"
        aria-label="Essayer gratuitement Systeme.io (nouvel onglet, lien d’affiliation)"
      >
        {o.bouton}
      </a>
      <p className="pa-mini">{ligneReserveSystemeIo()}</p>
    </aside>
  );
}
