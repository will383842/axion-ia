// Le détail d'un réseau du kit : sa durée, son parcours, ses textes à copier. Ses IMAGES sont montrées au-dessus,
// tout de suite, par `VisuelsReseaux` ; ce détail est replié sous elles.
// Il ne lit que l'entrée du réseau fournie par `kitDe` (API de la session du moteur de rendu) : rien n'est
// reconstruit ici, ni le nom des fichiers (donné par le serveur), ni les textes. Composant SERVEUR.

import { KIT_RESEAUX as T } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import type { KitPersonne } from "@/features/apporteurs-reseau/supports/reseaux";

import type { ContexteEspace } from "./contexte";

const H2 = "font-serif text-[26px] leading-tight font-medium scroll-mt-20";
const CHAMP =
  "border-border bg-paper mt-3 block w-full min-w-0 rounded-xl border p-4 text-[18px] leading-relaxed";

export type ReseauAdapte = KitPersonne["reseaux"][number];

export function EcranReseauKit({
  reseau,
  kit,
  afficher = (s) => s,
}: {
  /** Gardé pour les appelants ; le détail ne porte plus de lien (les images sont au-dessus). */
  readonly ctx?: ContexteEspace;
  readonly reseau: ReseauAdapte;
  readonly kit: KitPersonne;
  /** Mise en forme à l'affichage (nouvel espace : espaces insécables). Jamais les textes à copier. */
  readonly afficher?: (texte: string) => string;
}): React.JSX.Element {
  const { descriptif, personne } = kit;
  return (
    <section data-reseau-detail={reseau.cle} aria-labelledby={`kit-${reseau.cle}`} className="mt-4">
      <h2 id={`kit-${reseau.cle}`} className={`${H2} sr-only`}>
        {reseau.nom}
      </h2>
      {reseau.pourquoi ? (
        <p className="mt-2 text-[18px] leading-relaxed">{afficher(reseau.pourquoi)}</p>
      ) : null}
      {reseau.dureeEstimee ? (
        <p className="text-fg-soft mt-1 text-[18px]">{T.duree(reseau.dureeEstimee)}</p>
      ) : null}
      {reseau.avertissements.map((a) => (
        <p key={a} className="mt-2 text-[18px] leading-relaxed" data-avertissement="">
          {afficher(a)}
        </p>
      ))}

      <h3 className="mt-6 font-serif text-[22px] leading-snug font-medium">{T.etapesTitre}</h3>
      {reseau.etapesAdaptees.length === 0 ? (
        <p className="mt-3 text-[18px] leading-relaxed">{T.etapesBientot}</p>
      ) : (
        <ol className="mt-3 grid gap-4">
          {reseau.etapesAdaptees.map((e) => (
            <li key={e.numero} className="text-[18px] leading-relaxed">
              <span className="text-fg-soft block font-bold">{T.etape(e.numero)}</span>
              <span className="block font-bold">{afficher(e.titre)}</span>
              <span className="block">{afficher(e.texte)}</span>
              {e.repereEcran ? (
                <span className="text-fg-soft block">{afficher(T.repere(e.repereEcran))}</span>
              ) : null}
            </li>
          ))}
        </ol>
      )}

      <h3 className="mt-8 font-serif text-[22px] leading-snug font-medium">{T.textesTitre}</h3>
      <p className="text-fg-soft mt-1 text-[18px]">{T.textesAide}</p>
      {reseau.champs.map((c) => (
        <div key={`${c.champ}-${c.longueur}`} className="mt-4">
          <p className="text-[18px] font-bold">{afficher(T.champ(c.champ, c.max))}</p>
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
        <p className="text-[18px] font-bold">
          {reseau.champLien
            ? `${personne.sansPage ? T.sansPage.lienTitre : T.lienTitre} : ${reseau.champLien}`
            : personne.sansPage
              ? T.sansPage.lienTitre
              : T.lienTitre}
        </p>
        <input
          readOnly
          type="text"
          aria-label={`${reseau.nom} : ${personne.sansPage ? T.sansPage.lienTitre : T.lienTitre}`}
          defaultValue={personne.url}
          className={`${CHAMP} min-h-[48px]`}
          data-lien-page=""
        />
      </div>
    </section>
  );
}
