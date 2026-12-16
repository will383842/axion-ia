// « MES SUPPORTS » : des VISUELS d'abord, tout de suite, sans rien déplier. Chaque fiche en miniature (première
// page) avec « Télécharger le PDF » dessous ; la carte de visite recto et verso ; les bannières et photos de profil
// par réseau. Les conseils (impression, remise) sont repliés en bas, dans « Conseils ».
// Partagé entre l'espace de l'apporteur et la vue administrateur (lecture seule). Composant SERVEUR, aucun
// JavaScript client : la recherche est un `<form method="get">` natif, le repli un `<details>`.
// La liste des fiches vient du catalogue (`supports/catalogue.ts`) : rien n'est écrit en dur ici.
// Images : miniatures statiques (CDN) à dimensions fixes, la première chargée tout de suite, les autres à la
// demande ; CLS nul ; jamais plus larges que l'écran.

import {
  CLE_AFFICHE_JOURNEE_IA,
  FAMILLES_SUPPORTS,
  familleDe,
  fichesAffichables,
  fichesCorrespondantes,
  formatLibelle,
  type SupportCatalogue,
} from "@/features/apporteurs-reseau/supports/catalogue";
import {
  HAUTEUR_MINIATURE,
  LARGEUR_MINIATURE,
  cheminMiniature,
} from "@/features/apporteurs-reseau/supports/miniatures";
import { KIT_RESEAUX } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import type { KitPersonne } from "@/features/apporteurs-reseau/supports/reseaux";

import { estConsole, lienDocument, lienOnglet, type ContexteEspace } from "./contexte";
import { LienInerte } from "./LienInerte";
import { MES_SUPPORTS as T } from "./textes-mes-supports";
import { BOUTON_TELECHARGER, VisuelsReseaux } from "./VisuelsReseaux";

const BOUTON =
  "border-terracotta text-terracotta-deep inline-flex min-h-[48px] items-center rounded-xl border-2 px-5 text-[18px] font-bold";
const CARTE = "bg-paper border-border flex min-w-0 flex-col gap-3 rounded-2xl border p-4";
const GRILLE = "mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-5";
const H2 = "font-serif text-[26px] leading-tight font-medium scroll-mt-20";

function Pastille(): React.JSX.Element {
  return (
    <span className="bg-mocha text-mocha-fg inline-block self-start rounded-full px-3 py-1 text-[18px] font-bold">
      {T.pourVousSeul}
    </span>
  );
}

function CarteFiche({
  f,
  ctx,
  prioritaire,
}: {
  f: SupportCatalogue;
  ctx: ContexteEspace;
  prioritaire: boolean;
}): React.JSX.Element {
  const lien = lienDocument(ctx, `/supports/fiche/${f.cle}/pdf`);
  return (
    <li className={CARTE} data-carte-support="" data-fiche={f.cle}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={cheminMiniature(f.cle)}
        alt={`Première page : ${f.titre}`}
        width={LARGEUR_MINIATURE}
        height={HAUTEUR_MINIATURE}
        loading={prioritaire ? "eager" : "lazy"}
        decoding="async"
        {...(prioritaire ? { fetchPriority: "high" as const } : {})}
        data-miniature={f.cle}
        className="border-border block h-auto w-full max-w-full rounded-lg border object-cover object-top"
        style={{ aspectRatio: `${LARGEUR_MINIATURE} / ${HAUTEUR_MINIATURE}` }}
      />
      {familleDe(f) === "pour-moi" ? <Pastille /> : null}
      <h3 className="font-serif text-[22px] leading-snug font-medium">{f.titre}</h3>
      <p className="text-fg-soft text-[18px] leading-snug">
        {f.quand} <span className="whitespace-nowrap">· {formatLibelle(f)}</span>
      </p>
      <div className="mt-auto">
        {lien ? (
          <a
            href={lien}
            className={`${BOUTON_TELECHARGER} w-full`}
            target="_blank"
            rel="noopener"
            data-telecharger-fiche={f.cle}
          >
            {T.telecharger}
          </a>
        ) : (
          <p className="text-[18px] font-bold">
            <LienInerte texte={T.telecharger} />
          </p>
        )}
        {/* Une fiche à remettre a deux fichiers : le PDF bureau (ci-dessus) et le PDF imprimeur (fond perdu 1,5 mm). */}
        {lien && f.sorties.includes("imprimeur") ? (
          <a
            href={`${lien}?sortie=imprimeur`}
            className={`${BOUTON} mt-2 w-full justify-center`}
            target="_blank"
            rel="noopener"
            data-telecharger-fiche-imprimeur={f.cle}
          >
            {T.telechargerImprimeur}
          </a>
        ) : null}
        {lien && f.sorties.includes("imprimeur") ? (
          <a
            href="#imprimer"
            className="mt-2 block min-h-[48px] py-3 text-center text-[18px] font-bold underline"
            data-comment-commander={f.cle}
          >
            {T.commentCommander}
          </a>
        ) : null}
      </div>
    </li>
  );
}

export interface PropsVueMesSupports {
  readonly ctx: ContexteEspace;
  /** Ce que la personne a tapé dans « Chercher une fiche ». */
  readonly q: string;
  /** La carte de visite (aperçu recto/verso et téléchargements), déjà rendue ; `null` : interrupteur éteint. */
  readonly carte: React.ReactNode | null;
  /** Le choix « accord » de la carte (`?accord=`) : repris par la recherche, qui sinon le perdrait. */
  readonly accord?: "m" | "f" | null;
  /** « Mon kit réseaux » (interrupteur `APPORTEUR_KIT_RESEAUX_ENABLED`) : absent si éteint. */
  readonly kitReseaux?: boolean;
  /** Le kit de la personne (visuels par réseau) ; `null` : pas encore de kit (page hors ligne, accord manquant…). */
  readonly kit?: KitPersonne | null;
  /** Pourquoi il n'y a pas de kit (texte court affiché à la place des visuels). */
  readonly kitRaison?: keyof typeof KIT_RESEAUX.pasDeKit | undefined;
  /**
   * L'affiche Journée IA (interrupteur `equipe.apporteur_affiche_journee_ia`) : absente de la liste tant qu'il est
   * éteint (défaut).
   */
  readonly afficheJourneeIa?: boolean;
}

export function VueMesSupports({
  ctx,
  q,
  carte,
  accord = null,
  kitReseaux = false,
  kit = null,
  kitRaison = "indisponible",
  afficheJourneeIa = false,
}: PropsVueMesSupports): React.JSX.Element {
  const recherche = q.trim();
  const toutes = fichesAffichables().filter(
    (f) => f.cle !== CLE_AFFICHE_JOURNEE_IA || afficheJourneeIa,
  );
  const trouvees = fichesCorrespondantes(toutes, recherche);
  const parFamille = FAMILLES_SUPPORTS.map((nom) => ({
    nom,
    fiches: trouvees.filter((f) => f.categorie === nom),
  })).filter((f) => f.fiches.length > 0 || (f.nom === "Pour moi" && recherche === ""));
  const outils = lienDocument(ctx, "/outils");
  const sansResultat = recherche !== "" && trouvees.length === 0;
  const montreKit = kitReseaux && recherche === "";
  const montreCarte = carte !== null && recherche === "";
  const premiere = parFamille.find((f) => f.fiches.length > 0)?.fiches[0]?.cle;

  return (
    <>
      <p className="mt-3 text-[18px] leading-relaxed">{T.intro}</p>

      <nav aria-label={T.titre} className="mt-4 flex flex-wrap gap-2">
        {(
          [
            ...parFamille.map((f) => [T.familles[f.nom].ancre, f.nom] as const),
            ...(montreCarte ? ([["ma-carte", T.carteResume]] as const) : []),
            ...(montreKit ? ([["kit-reseaux", KIT_RESEAUX.famille.pastille]] as const) : []),
          ] as const
        ).map(([ancre, texte]) => (
          <a
            key={ancre}
            href={`#${ancre}`}
            className="border-border bg-paper text-fg inline-flex min-h-[48px] items-center rounded-full border px-4 text-[18px] font-semibold"
          >
            {texte}
          </a>
        ))}
      </nav>

      {estConsole(ctx) ? null : (
        <form method="get" className="mt-4 flex gap-2" role="search">
          {accord ? <input type="hidden" name="accord" value={accord} /> : null}
          <label htmlFor="q-supports" className="sr-only text-[18px]">
            {T.rechercheLibelle}
          </label>
          <input
            id="q-supports"
            name="q"
            type="search"
            defaultValue={recherche}
            placeholder={T.rechercheExemple}
            autoComplete="off"
            className="border-border bg-paper min-h-[48px] min-w-0 flex-1 rounded-xl border px-4 text-[18px]"
          />
          <button
            type="submit"
            className="bg-terracotta min-h-[48px] rounded-xl px-5 text-[18px] font-bold text-white"
          >
            {T.rechercheBouton}
          </button>
        </form>
      )}

      {sansResultat ? (
        <div className="bg-paper border-border mt-6 rounded-2xl border p-5" data-aucun-resultat="">
          <p className="text-[18px] leading-relaxed">{T.vide(recherche)}</p>
          <a href={lienOnglet(ctx, "/supports")} className={`${BOUTON} mt-3`}>
            {T.voirToutes}
          </a>
        </div>
      ) : null}

      {!sansResultat && toutes.length === 0 ? (
        <p className="mt-6 text-[18px] leading-relaxed">{T.aucuneFiche}</p>
      ) : null}

      {parFamille.map(({ nom, fiches }) => {
        const { ancre, sousTitre } = T.familles[nom];
        return (
          <section key={nom} className="mt-8" aria-labelledby={ancre} data-famille={ancre}>
            <h2 id={ancre} className={H2}>
              {nom}
            </h2>
            <p className="text-fg-soft mt-1 text-[18px]">{sousTitre}</p>
            <ul className={GRILLE}>
              {fiches.map((f) => (
                <CarteFiche key={f.cle} f={f} ctx={ctx} prioritaire={f.cle === premiere} />
              ))}
              {nom === "Pour moi" && recherche === "" ? (
                <li className={CARTE} data-carte-support="">
                  <Pastille />
                  <h3 className="font-serif text-[22px] leading-snug font-medium">
                    {T.outils.titre}
                  </h3>
                  <p className="text-fg-soft text-[18px] leading-snug">{T.outils.quand}</p>
                  <div className="mt-auto">
                    {outils ? (
                      <a href={outils} className={BOUTON}>
                        {T.ouvrir}
                      </a>
                    ) : (
                      <p className="text-[18px] font-bold">
                        <LienInerte texte={T.ouvrir} />
                      </p>
                    )}
                  </div>
                </li>
              ) : null}
            </ul>
          </section>
        );
      })}

      {montreCarte ? (
        <section className="mt-10" aria-labelledby="ma-carte" data-ma-carte="">
          <h2 id="ma-carte" className={H2}>
            {T.carteResume}
          </h2>
          <p className="text-fg-soft mt-1 text-[18px]">{T.carteAide}</p>
          {carte}
        </section>
      ) : null}

      {montreKit ? (
        <section className="mt-10" aria-labelledby="kit-reseaux" data-kit-visuels="">
          <h2 id="kit-reseaux" className={H2}>
            {KIT_RESEAUX.famille.titre}
          </h2>
          <p className="text-fg-soft mt-1 text-[18px]">{KIT_RESEAUX.famille.quand}</p>
          {kit ? (
            <VisuelsReseaux ctx={ctx} kit={kit} />
          ) : (
            <p className="mt-4 text-[18px] leading-relaxed" data-pas-de-kit={kitRaison}>
              {KIT_RESEAUX.pasDeKit[kitRaison]}
            </p>
          )}
          <a href={lienOnglet(ctx, "/supports/kit-reseaux")} className={`${BOUTON} mt-4`}>
            {KIT_RESEAUX.famille.ouvrir}
          </a>
        </section>
      ) : null}

      {carte || toutes.length > 0 ? (
        <details className="bg-paper border-border mt-10 rounded-2xl border p-5" id="imprimer" open>
          <summary className="min-h-[48px] cursor-pointer text-[20px] font-bold">
            {T.conseilsTitre}
          </summary>
          <ul className="mt-2 list-disc pl-6 text-[18px] leading-relaxed">
            <li>{T.remettreAide}</li>
            <li>
              <span className="font-bold">{T.imprimerChezMoiTitre} : </span>
              {T.imprimerChezMoi}
            </li>
            <li>{T.imprimerAide}</li>
          </ul>
          {toutes.some((f) => f.sorties.includes("imprimeur")) ? (
            <div className="mt-4" data-guide-fiches="">
              <h3 className="text-[20px] font-bold">{T.commanderFichesTitre}</h3>
              <p className="mt-1 text-[18px] leading-relaxed">{T.commanderFichesIntro}</p>
              <ol className="mt-2 list-decimal pl-6 text-[18px] leading-relaxed">
                {T.commanderFichesEtapes.map((e, i) => (
                  <li key={e}>
                    {i === 0 && afficheJourneeIa ? `${e} ${T.commanderFichesJourneeIa}` : e}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </details>
      ) : null}

      {estConsole(ctx) ? null : <p className="text-fg-soft mt-8 text-[18px]">{T.aide}</p>}
    </>
  );
}
