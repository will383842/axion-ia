// L'écran AUTONOME d'un réseau du kit : sa durée, son parcours, ses images à télécharger, ses textes à copier.
// Il ne lit que l'entrée du réseau fournie par `kitDe` (API de la session du moteur de rendu) : rien n'est
// reconstruit ici, ni le nom des fichiers (donné par le serveur), ni les textes. Composant SERVEUR.

import { lienTelechargement } from "@/lib/content-disposition";
import { KIT_RESEAUX as T } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import { visuelExigePhoto } from "@/features/apporteurs-reseau/supports/kit-reseaux-photo";
import type { KitPersonne } from "@/features/apporteurs-reseau/supports/reseaux";

import { lienDocument, type ContexteEspace } from "./contexte";
import { LienInerte } from "./LienInerte";

const BOUTON =
  "border-terracotta text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center rounded-xl border-2 px-5 text-[18px] font-bold";
const CARTE = "bg-paper border-border flex min-w-0 flex-col rounded-2xl border p-5";
const H2 = "font-serif text-[26px] leading-tight font-medium scroll-mt-20";
const CHAMP =
  "border-border bg-paper mt-3 block w-full min-w-0 rounded-xl border p-4 text-[18px] leading-relaxed";

export type ReseauAdapte = KitPersonne["reseaux"][number];

export function EcranReseauKit({
  ctx,
  reseau,
  kit,
}: {
  readonly ctx: ContexteEspace;
  readonly reseau: ReseauAdapte;
  readonly kit: KitPersonne;
}): React.JSX.Element {
  const { descriptif, personne } = kit;
  return (
    <section data-reseau={reseau.cle} aria-labelledby={`kit-${reseau.cle}`} className="mt-6">
      <h2 id={`kit-${reseau.cle}`} className={H2}>
        {reseau.nom}
      </h2>
      {reseau.pourquoi ? (
        <p className="mt-2 text-[18px] leading-relaxed">{reseau.pourquoi}</p>
      ) : null}
      {reseau.dureeEstimee ? (
        <p className="text-fg-soft mt-1 text-[18px]">{T.duree(reseau.dureeEstimee)}</p>
      ) : null}
      {reseau.avertissements.map((a) => (
        <p key={a} className="mt-2 text-[18px] leading-relaxed" data-avertissement="">
          {a}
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
              <span className="block font-bold">{e.titre}</span>
              <span className="block">{e.texte}</span>
              {e.repereEcran ? (
                <span className="text-fg-soft block">{T.repere(e.repereEcran)}</span>
              ) : null}
            </li>
          ))}
        </ol>
      )}

      <h3 className="mt-8 font-serif text-[22px] leading-snug font-medium">{T.imagesTitre}</h3>
      <p className="text-fg-soft mt-1 text-[18px]">
        {personne.sansPage
          ? personne.jetonPhoto
            ? T.sansPage.imagesAidePhoto
            : T.sansPage.imagesAide
          : T.imagesAide}
      </p>
      {reseau.visuels.length === 0 ? (
        <p className="mt-3 text-[18px] leading-relaxed">{T.imagesBientot}</p>
      ) : (
        <ul className="mt-4 grid gap-4 min-[900px]:grid-cols-2">
          {reseau.visuels.map((v) => {
            // Sans photo publique validée, la route répond 404 pour ce visuel : pas de lien promis.
            const sansPhoto =
              visuelExigePhoto(v.gabarit) && !personne.sansPage && !personne.jetonPhoto;
            const lienBrut = lienDocument(ctx, `/supports/kit-reseaux/${reseau.cle}/${v.id}/png`);
            const lien = sansPhoto ? null : lienBrut;
            return (
              <li key={v.id} className={CARTE} data-visuel={v.id}>
                <h4 className="font-serif text-[22px] leading-snug font-medium">{v.libelle}</h4>
                <p className="text-fg-soft mt-1 text-[18px]">{v.usage}</p>
                <p className="text-fg-soft mt-1 text-[18px]">
                  {`PNG · ${v.largeur} × ${v.hauteur}`}
                </p>
                {lienBrut && !sansPhoto ? (
                  // Aperçu réduit du visuel : la même route PNG que le téléchargement, chargée à la demande.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={lienBrut}
                    alt={`Aperçu : ${v.libelle}`}
                    width={v.largeur}
                    height={v.hauteur}
                    loading="lazy"
                    decoding="async"
                    data-apercu-visuel={v.id}
                    className="border-border mt-3 block h-auto max-h-[240px] w-auto max-w-full self-start rounded-lg border"
                  />
                ) : null}
                <div className="mt-auto">
                  {lien ? (
                    <a href={lienTelechargement(lien)} className={BOUTON}>
                      {T.telecharger}
                    </a>
                  ) : sansPhoto && lienBrut ? (
                    <p className="mt-3 text-[18px]" data-sans-photo="">
                      {T.photoRequise}
                    </p>
                  ) : (
                    <p className="mt-3 text-[18px] font-bold">
                      <LienInerte texte={T.telecharger} />
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <h3 className="mt-8 font-serif text-[22px] leading-snug font-medium">{T.textesTitre}</h3>
      <p className="text-fg-soft mt-1 text-[18px]">{T.textesAide}</p>
      {reseau.champs.map((c) => (
        <div key={`${c.champ}-${c.longueur}`} className="mt-4">
          <p className="text-[18px] font-bold">{T.champ(c.champ, c.max)}</p>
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
