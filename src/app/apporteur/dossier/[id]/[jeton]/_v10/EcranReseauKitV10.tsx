// Le détail d'un réseau, nouvel espace (style B) : le parcours en étapes numérotées, le détail replié
// sous « Où cliquer ? », puis chaque texte avec son bouton « Copier ». Serveur ; rien n'est reconstruit,
// tout vient de l'entrée du réseau fournie par `kitDe`. L'espace actuel garde `_vues/EcranReseauKit`.

import { KIT_RESEAUX as T } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import type { KitPersonne } from "@/features/apporteurs-reseau/supports/reseaux";

import { BoutonCopierKit } from "../_vues/BoutonCopierKit";
import type { ReseauAdapte } from "../_vues/EcranReseauKit";
import { Bloc } from "./blocs/Bloc";
import { Chevron } from "./blocs/Chevron";
import { Icone } from "./icones";
import { TEXTES_OUTILS } from "./textes-v10/outils";

const CHAMP =
  "bg-sand mt-3 block w-full min-w-0 rounded-2xl border-0 p-4 text-[18px] leading-relaxed";

/** L'en-tête du réseau : posé AVANT ses images. */
export function EnTeteReseauV10({
  reseau,
  afficher,
}: {
  readonly reseau: ReseauAdapte;
  readonly afficher: (texte: string) => string;
}): React.JSX.Element {
  return (
    <Bloc fond="encre" className="mt-4">
      <p className="text-[24px] font-extrabold">{reseau.nom}</p>
      {reseau.pourquoi ? (
        <p className="text-[18px] leading-relaxed">{afficher(reseau.pourquoi)}</p>
      ) : null}
      {reseau.dureeEstimee ? (
        <p className="text-[18px] font-bold">{T.duree(reseau.dureeEstimee)}</p>
      ) : null}
    </Bloc>
  );
}

export function EcranReseauKitV10({
  reseau,
  kit,
  afficher,
}: {
  readonly reseau: ReseauAdapte;
  readonly kit: KitPersonne;
  /** Mise en forme à l'affichage (espaces insécables). Jamais les textes à copier. */
  readonly afficher: (texte: string) => string;
}): React.JSX.Element {
  const { descriptif, personne } = kit;
  const copie = {
    textes: TEXTES_OUTILS,
    icones: {
      copier: <Icone nom="copier" taille={20} />,
      coche: <Icone nom="coche" taille={20} />,
    },
  };
  const titreLien = personne.sansPage ? T.sansPage.lienTitre : T.lienTitre;
  return (
    <section
      data-reseau-detail={reseau.cle}
      aria-labelledby={`kit-${reseau.cle}`}
      className="mt-4 grid gap-4"
    >
      <h2 id={`kit-${reseau.cle}`} className="sr-only">
        {reseau.nom}
      </h2>
      {reseau.avertissements.map((a) => (
        <p key={a} className="text-[18px] leading-relaxed" data-avertissement="">
          {afficher(a)}
        </p>
      ))}

      <h3 className="text-[20px] font-extrabold">{T.etapesTitre}</h3>
      {reseau.etapesAdaptees.length === 0 ? (
        <p className="text-[18px] leading-relaxed">{T.etapesBientot}</p>
      ) : (
        <>
          <ol className="grid gap-3 min-[640px]:grid-cols-2 min-[900px]:grid-cols-3">
            {reseau.etapesAdaptees.map((e) => (
              <li
                key={e.numero}
                className="bg-paper border-border flex items-center gap-4 rounded-2xl border p-4"
              >
                <span
                  aria-hidden="true"
                  className="bg-terracotta-deep text-paper grid size-12 shrink-0 place-items-center rounded-full text-[18px] font-extrabold"
                >
                  {e.numero}
                </span>
                <span className="min-w-0 text-[18px] font-bold">
                  <span className="sr-only">{`${T.etape(e.numero)} : `}</span>
                  {afficher(e.titre)}
                </span>
              </li>
            ))}
          </ol>
          <details className="group bg-paper border-border rounded-2xl border px-5">
            <summary className="focus-visible:outline-terracotta flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-3 text-[20px] font-bold focus-visible:outline-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
              {TEXTES_OUTILS.ouCliquer}
              <Chevron />
            </summary>
            <ol className="grid gap-4 pb-5">
              {reseau.etapesAdaptees.map((e) => (
                <li key={e.numero} className="text-[18px] leading-relaxed">
                  <span className="block font-bold">
                    {`${e.numero}. `}
                    {afficher(e.titre)}
                  </span>
                  <span className="block">{afficher(e.texte)}</span>
                  {e.repereEcran ? (
                    <span className="text-fg-soft block">{afficher(T.repere(e.repereEcran))}</span>
                  ) : null}
                </li>
              ))}
            </ol>
          </details>
        </>
      )}

      <h3 className="text-[20px] font-extrabold">{T.textesTitre}</h3>
      <p className="text-fg-soft text-[18px]">{T.textesAide}</p>
      <div className="grid items-start gap-4 min-[900px]:grid-cols-2">
        {reseau.champs.map((c) => (
          <Bloc key={`${c.champ}-${c.longueur}`} fond="blanc">
            <p className="text-[18px] font-bold">{afficher(T.champ(c.champ, c.max))}</p>
            <textarea
              readOnly
              rows={c.longueur === "long" ? 8 : 3}
              aria-label={`${reseau.nom} : ${c.champ}`}
              defaultValue={descriptif[c.longueur]}
              className={CHAMP}
              data-champ={c.longueur}
            />
            <BoutonCopierKit
              {...copie}
              texte={descriptif[c.longueur]}
              nom={`${TEXTES_OUTILS.copier} : ${c.champ}`}
            />
          </Bloc>
        ))}
        <Bloc fond="blanc">
          <p className="text-[18px] font-bold">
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
          <BoutonCopierKit
            {...copie}
            texte={personne.url}
            nom={`${TEXTES_OUTILS.copier} : ${titreLien}`}
          />
        </Bloc>
      </div>
    </section>
  );
}
