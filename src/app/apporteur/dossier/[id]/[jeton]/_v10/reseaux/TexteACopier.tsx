// « Mon texte à copier » d'un réseau : chaque champ du réseau reçoit le bon descriptif (titre, court, moyen,
// long) et le lien de la page (ou l'accueil d'Axion-IA.com pour qui n'a pas de page). Les textes viennent de
// `kitDe` tels quels. SERVEUR : champs en lecture seule, sélection et copie au geste de l'utilisateur.

import type { KitPersonne } from "@/features/apporteurs-reseau/supports/reseaux";

import { TEXTES_RESEAUX as T } from "../textes-v10/reseaux";

type Reseau = KitPersonne["reseaux"][number];

const CHAMP =
  "border-border bg-paper text-fg mt-2 block w-full min-w-0 rounded-xl border p-4 text-[18px] leading-relaxed";

export function TexteACopier({
  reseau,
  kit,
}: {
  readonly reseau: Reseau;
  readonly kit: KitPersonne;
}): React.JSX.Element {
  const { descriptif, personne } = kit;
  const titreLien = personne.sansPage ? T.lienAccueil : T.lienPage;
  return (
    <section aria-labelledby={`texte-${reseau.cle}`}>
      <h3 id={`texte-${reseau.cle}`} className="text-fg text-[22px] leading-tight font-extrabold">
        {T.textesTitre}
      </h3>
      <p className="text-fg-soft mt-1 text-[18px] leading-relaxed">{T.textesAide}</p>
      {reseau.champs.map((c) => (
        <div key={`${c.champ}-${c.longueur}`} className="mt-4">
          <p className="text-fg text-[18px] font-bold">{T.champ(c.champ, c.max)}</p>
          <textarea
            readOnly
            rows={c.longueur === "long" ? 8 : 3}
            aria-label={`${reseau.nom} : ${c.champ}`}
            defaultValue={descriptif[c.longueur]}
            className={CHAMP}
            data-champ={c.longueur}
          />
        </div>
      ))}
      <div className="mt-4">
        <p className="text-fg text-[18px] font-bold">
          {reseau.champLien ? `${titreLien} : ${reseau.champLien}` : titreLien}
        </p>
        <input
          readOnly
          type="text"
          aria-label={`${reseau.nom} : ${titreLien}`}
          defaultValue={personne.url}
          className={`${CHAMP} min-h-[48px]`}
          data-lien-page=""
        />
      </div>
    </section>
  );
}
