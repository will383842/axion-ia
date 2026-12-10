// « MES SUPPORTS » en trois familles : à remettre à un client, pour moi, à imprimer. Le corps de la page,
// partagé entre l'espace de l'apporteur et la vue administrateur (lecture seule). Composant SERVEUR, aucun
// JavaScript client : la recherche est un `<form method="get">` natif, les replis sont des `<details>`.
// La liste des fiches vient du catalogue (`supports/catalogue.ts`) : rien n'est écrit en dur ici.
// Hauteurs de carte libres mais sans image : CLS nul.

import {
  CLE_AFFICHE_JOURNEE_IA,
  familleDe,
  fichesAffichables,
  fichesCorrespondantes,
  formatLibelle,
  type SupportCatalogue,
} from "@/features/apporteurs-reseau/supports/catalogue";

import { KIT_RESEAUX } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";

import { estConsole, lienDocument, lienOnglet, type ContexteEspace } from "./contexte";
import { LienInerte } from "./LienInerte";
import { MES_SUPPORTS as T } from "./textes-mes-supports";

const BOUTON =
  "border-terracotta text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center rounded-xl border-2 px-5 text-[18px] font-bold";
const CARTE = "bg-paper border-border flex min-w-0 flex-col rounded-2xl border p-5";

function Pastille(): React.JSX.Element {
  return (
    <span className="bg-mocha text-mocha-fg mb-2 inline-block self-start rounded-full px-3 py-1 text-[18px] font-bold">
      {T.pourVousSeul}
    </span>
  );
}

function Carte({
  titre,
  quand,
  pourQui,
  format,
  lien,
  texteLien,
  pourVousSeul,
  nouvelOnglet,
}: {
  titre: string;
  quand: string | null;
  pourQui: string | null;
  format: string;
  lien: string | null;
  texteLien: string;
  pourVousSeul: boolean;
  nouvelOnglet: boolean;
}): React.JSX.Element {
  return (
    <li className={CARTE} data-carte-support="">
      {pourVousSeul ? <Pastille /> : null}
      <h3 className="font-serif text-[22px] leading-snug font-medium">{titre}</h3>
      {quand ? (
        <p className="mt-2 text-[18px] leading-relaxed">
          <span className="font-bold">{T.quand}</span> {quand}
        </p>
      ) : null}
      {pourQui ? (
        <p className="mt-1 text-[18px] leading-relaxed">
          <span className="font-bold">{T.pourQui}</span> {pourQui}
        </p>
      ) : null}
      <p className="text-fg-soft mt-1 text-[18px]">{format}</p>
      <div className="mt-auto">
        {lien ? (
          <a
            href={lien}
            className={BOUTON}
            {...(nouvelOnglet ? { target: "_blank", rel: "noopener" } : {})}
          >
            {texteLien}
          </a>
        ) : (
          <p className="mt-3 text-[18px] font-bold">
            <LienInerte texte={texteLien} />
          </p>
        )}
      </div>
    </li>
  );
}

function carteFiche(f: SupportCatalogue, ctx: ContexteEspace): React.JSX.Element {
  return (
    <Carte
      key={f.cle}
      titre={f.titre}
      quand={f.quand ?? null}
      pourQui={f.pourQui ?? (f.publics.length > 0 ? f.publics.join(", ") : null)}
      format={formatLibelle(f)}
      lien={lienDocument(ctx, `/supports/fiche/${f.cle}/pdf`)}
      texteLien={T.telecharger}
      pourVousSeul={familleDe(f) === "pour-moi"}
      nouvelOnglet
    />
  );
}

const GRILLE = "mt-4 grid gap-4 min-[900px]:grid-cols-2 min-[1200px]:grid-cols-3";
const H2 = "font-serif text-[26px] leading-tight font-medium scroll-mt-20";

export interface PropsVueMesSupports {
  readonly ctx: ContexteEspace;
  /** Ce que la personne a tapé dans « Chercher une fiche ». */
  readonly q: string;
  /** La carte de visite (aperçu et téléchargements), déjà rendue ; `null` : interrupteur éteint. */
  readonly carte: React.ReactNode | null;
  /** Le choix « accord » de la carte (`?accord=`) : repris par la recherche, qui sinon le perdrait. */
  readonly accord?: "m" | "f" | null;
  /** « Mon kit réseaux » (interrupteur `APPORTEUR_KIT_RESEAUX_ENABLED`) : la 4e famille, absente si éteint. */
  readonly kitReseaux?: boolean;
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
  afficheJourneeIa = false,
}: PropsVueMesSupports): React.JSX.Element {
  const recherche = q.trim();
  const toutes = fichesAffichables().filter(
    (f) => f.cle !== CLE_AFFICHE_JOURNEE_IA || afficheJourneeIa,
  );
  const trouvees = fichesCorrespondantes(toutes, recherche);
  const aRemettre = trouvees.filter((f) => familleDe(f) === "remettre");
  const pourMoi = trouvees.filter((f) => familleDe(f) === "pour-moi");
  const guide = lienDocument(ctx, "/guide");
  const outils = lienDocument(ctx, "/outils");
  const sansResultat = recherche !== "" && trouvees.length === 0;
  const montreKit = kitReseaux && recherche === "";

  return (
    <>
      <p className="mt-3 text-[18px] leading-relaxed">{T.intro}</p>

      <nav aria-label={T.titre} className="mt-4 flex flex-wrap gap-2">
        {(
          [
            ["remettre", T.pastilles.remettre],
            ["pour-moi", T.pastilles.pourMoi],
            ...(montreKit ? ([["kit-reseaux", KIT_RESEAUX.famille.pastille]] as const) : []),
            ["imprimer", T.pastilles.imprimer],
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
          <a href={lienOnglet(ctx, "/supports")} className={BOUTON}>
            {T.voirToutes}
          </a>
        </div>
      ) : null}

      {!sansResultat && toutes.length === 0 ? (
        <p className="mt-6 text-[18px] leading-relaxed">{T.aucuneFiche}</p>
      ) : null}

      {aRemettre.length > 0 ? (
        <section className="mt-8" aria-labelledby="remettre">
          <h2 id="remettre" className={H2}>
            {T.remettreTitre}
          </h2>
          <p className="text-fg-soft mt-1 text-[18px]">{T.remettreAide}</p>
          <ul className={GRILLE}>{aRemettre.map((f) => carteFiche(f, ctx))}</ul>
        </section>
      ) : null}

      <section className="mt-8" aria-labelledby="pour-moi">
        <h2 id="pour-moi" className={H2}>
          {T.pourMoiTitre}
        </h2>
        <p className="text-fg-soft mt-1 text-[18px]">{T.pourMoiAide}</p>
        <ul className={GRILLE}>
          {pourMoi.map((f) => carteFiche(f, ctx))}
          {recherche === "" ? (
            <>
              <Carte
                titre={T.guide.titre}
                quand={T.guide.quand}
                pourQui={null}
                format={T.guide.format}
                lien={guide}
                texteLien={T.ouvrir}
                pourVousSeul
                nouvelOnglet
              />
              <Carte
                titre={T.outils.titre}
                quand={T.outils.quand}
                pourQui={null}
                format={T.outils.format}
                lien={outils}
                texteLien={T.ouvrir}
                pourVousSeul
                nouvelOnglet={false}
              />
            </>
          ) : null}
        </ul>
      </section>

      {montreKit ? (
        <section className="mt-8" aria-labelledby="kit-reseaux">
          <h2 id="kit-reseaux" className={H2}>
            {KIT_RESEAUX.famille.titre}
          </h2>
          <p className="text-fg-soft mt-1 text-[18px]">{KIT_RESEAUX.intro}</p>
          <ul className={GRILLE}>
            <Carte
              titre={KIT_RESEAUX.famille.titre}
              quand={KIT_RESEAUX.famille.quand}
              pourQui={null}
              format={KIT_RESEAUX.famille.format}
              lien={lienDocument(ctx, "/supports/kit-reseaux")}
              texteLien={KIT_RESEAUX.famille.ouvrir}
              pourVousSeul
              nouvelOnglet={false}
            />
          </ul>
        </section>
      ) : null}

      {carte || toutes.length > 0 ? (
        <section className="mt-8" aria-labelledby="imprimer">
          <h2 id="imprimer" className={H2}>
            {T.imprimerTitre}
          </h2>
          <p className="text-fg-soft mt-1 text-[18px]">{T.imprimerAide}</p>
          {carte ? (
            <details className="bg-paper border-border mt-4 rounded-2xl border p-5">
              <summary className="min-h-[48px] cursor-pointer text-[20px] font-bold">
                {T.carteResume}
                <span className="text-fg-soft block text-[18px] font-normal">{T.carteAide}</span>
              </summary>
              <div className="mt-2">{carte}</div>
            </details>
          ) : null}
          <details className="bg-paper border-border mt-4 rounded-2xl border p-5">
            <summary className="min-h-[48px] cursor-pointer text-[20px] font-bold">
              {T.imprimerChezMoiTitre}
            </summary>
            <p className="mt-2 text-[18px] leading-relaxed">{T.imprimerChezMoi}</p>
          </details>
        </section>
      ) : null}

      {estConsole(ctx) ? null : <p className="text-fg-soft mt-8 text-[18px]">{T.aide}</p>}
    </>
  );
}
