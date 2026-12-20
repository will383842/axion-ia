// Quatre tuiles de l'accueil + ligne d'état. Server Component, aucun JavaScript.

import Link from "next/link";
import { lienConsole } from "../liens";

export interface PropsTuiles {
  readonly adminPrefix: string;
  readonly aRelire: number;
  readonly campagnesEnCours: number;
  readonly publiesSemaine: number;
  readonly bloques: number;
}

export function Tuiles({
  adminPrefix,
  aRelire,
  campagnesEnCours,
  publiesSemaine,
  bloques,
}: PropsTuiles) {
  const tuiles = [
    {
      classe: "cc-t1",
      n: aRelire,
      libelle: "à relire",
      action: "Relire →",
      href: lienConsole(adminPrefix, "relire"),
    },
    {
      classe: "cc-t2",
      n: campagnesEnCours,
      libelle: campagnesEnCours > 1 ? "campagnes en cours" : "campagne en cours",
      action: "Voir →",
      href: lienConsole(adminPrefix, "campagnes"),
    },
    {
      classe: "cc-t3",
      n: publiesSemaine,
      libelle: publiesSemaine > 1 ? "publiés cette semaine" : "publié cette semaine",
      action: "Voir →",
      href: lienConsole(adminPrefix, "publies"),
    },
    {
      classe: "cc-t4",
      n: bloques,
      libelle: bloques > 1 ? "bloqués" : "bloqué",
      action: "Voir →",
      href: lienConsole(adminPrefix, "relire", undefined, "bloques"),
    },
  ];
  return (
    <>
      <div className="cc-tuiles">
        {tuiles.map((t) => (
          <Link key={t.classe} href={t.href} className={`cc-tuile ${t.classe}`}>
            <span className="cc-n">{t.n}</span>
            <span className="cc-l">{t.libelle}</span>
            <span className="cc-a">{t.action}</span>
          </Link>
        ))}
      </div>
      {aRelire === 0 && bloques === 0 ? (
        <p className="cc-info" role="status">
          ✓ Tout est à jour : rien à relire.
        </p>
      ) : null}
    </>
  );
}

/** Ligne d'état : l'information est dans le texte et le signe, pas dans la couleur. */
export function LigneEtat({ enPause }: { enPause: boolean }) {
  return enPause ? (
    <span className="cc-tag cc-framb" role="status">
      ⏸ En pause
    </span>
  ) : (
    <span className="cc-tag cc-vert" role="status">
      ● Tout tourne normalement
    </span>
  );
}
