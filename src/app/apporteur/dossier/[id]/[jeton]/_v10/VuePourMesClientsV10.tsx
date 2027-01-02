// « POUR MES CLIENTS » (E-08, avec E-09 les fiches et E-10 la carte), nouveau design. SERVEUR, zéro JavaScript
// client propre à cette vue (seuls les aperçus du kit en ont, ceux de l'ancienne vue) : recherche = formulaire
// GET, guide = <details>. Les fiches viennent du catalogue : audience « client » à remettre, les autres sous
// « Pour moi ». Les liens PDF sont ceux de l'ancienne vue. Lecture seule en console.

import { flyerPropose } from "@/features/apporteurs-reseau/supports/flyers-2027/remplacement";
import {
  CLE_AFFICHE_JOURNEE_IA,
  fichesAffichables,
  fichesCorrespondantes,
} from "@/features/apporteurs-reseau/supports/catalogue";
import type { FlyerA5PourVue } from "@/features/apporteurs-reseau/supports/flyers-a5/apercu";
import type { DonneesFlyers } from "@/features/apporteurs-reseau/supports/flyers-2027/vue";
import type { CleGuide } from "@/features/apporteurs-reseau/supports/guides/textes";
import { KIT_RESEAUX } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import { ranger } from "@/features/apporteurs-reseau/supports/rangement";
import type { KitPersonne } from "@/features/apporteurs-reseau/supports/reseaux";

import { lienDocument, lienOnglet, estConsole, type ContexteEspace } from "../_vues/contexte";
import { VisuelsReseaux } from "../_vues/VisuelsReseaux";
import { Bloc } from "./blocs/Bloc";
import { EnTeteSection } from "./blocs/EnTeteSection";
import { Icone } from "./icones";
import { BienImprimer } from "./supports/BienImprimer";
import { CarteCatalogue } from "./supports/CarteCatalogue";
import { CarteDeVisite, type DonneesCarte } from "./supports/CarteDeVisite";
import { CarteFicheVedette } from "./supports/CarteFicheVedette";
import { CarteFlyer, CarteFlyerVedette } from "./supports/CarteFlyer";
import { BlocGuides, VueGuide } from "./supports/Guides";
import { CarteSupport } from "./supports/CarteSupport";
import { KitImprimer } from "./supports/KitImprimer";
import { PageSupport, type SupportDispo } from "./supports/PageSupport";
import { TiroirOuvert, Tiroirs } from "./supports/Tiroirs";
import { TEXTES_KIT } from "./textes-v10/kit-imprimer";
import { TEXTES_SUPPORTS as T } from "./textes-v10/supports";

export interface PropsVuePourMesClientsV10 {
  readonly ctx: ContexteEspace;
  /** Ce que la personne a tapé dans « Chercher une fiche ». */
  readonly q: string;
  /** La carte de visite ; `null` : interrupteur éteint (ou console) : la section est absente. */
  readonly carte: DonneesCarte | null;
  /** « Mon kit réseaux » (la PR 3403) : les visuels, absents si son interrupteur est éteint. */
  readonly kitReseaux?: boolean;
  /** Le kit de la personne ; `null` : pas encore de kit, `kitRaison` dit pourquoi. */
  readonly kit?: KitPersonne | null;
  readonly kitRaison?: keyof typeof KIT_RESEAUX.pasDeKit;
  /** L'affiche « Journée IA » : comme l'ancienne vue, absente tant que son interrupteur est éteint. */
  readonly afficheJourneeIa?: boolean;
  /** Les flyers 2027 au nom de la personne ; absents en console. */
  readonly flyers?: DonneesFlyers | null;
  /**
   * Les flyers à remplir montrables (`APPORTEUR_FLYERS_A5_ENABLED` et fichiers déposés) : dans les tiroirs, ils
   * remplacent les anciens du même sujet. Absents ou vides : les anciens.
   */
  readonly flyersA5?: readonly FlyerA5PourVue[];
  /**
   * « Mon kit à imprimer » : remplace « Bien imprimer ». La page ne le demande que si
   * `APPORTEUR_KIT_IMPRIMER_ENABLED` ET les flyers à prix sont allumés ; sans carte ni flyers, ancien onglet.
   */
  readonly kitImprimer?: boolean;
  /** Le dossier compressé du kit vient d'échouer. */
  readonly kitErreur?: boolean;
  /** Les guides « Pour moi » (`APPORTEUR_GUIDES_ENABLED`) ; absents : éteint. */
  readonly guides?: { readonly nom: string; readonly ouvert: CleGuide | null };
  /**
   * Les quatre tiroirs (`APPORTEUR_SUPPORTS_TIROIRS_ENABLED`), avec ce que dit l'adresse ; absent : éteint, la
   * page est celle d'avant. Allumé, la recherche `q` n'existe plus.
   */
  readonly tiroirs?: {
    readonly tiroir?: string | undefined;
    readonly support?: string | undefined;
    readonly public?: string | undefined;
    readonly voir?: string | undefined;
    readonly accord?: string | undefined;
  };
}

const PILULE = "sb-onglet text-[18px] font-bold";
const TUILE_LIEN =
  "bg-paper border-border text-fg inline-flex min-h-[56px] items-center gap-3 rounded-full border px-5 text-[18px] font-bold";

export async function VuePourMesClientsV10({
  ctx,
  q,
  carte,
  kitReseaux = false,
  kit = null,
  kitRaison = "indisponible",
  afficheJourneeIa = false,
  flyers = null,
  flyersA5 = [],
  kitImprimer = false,
  kitErreur = false,
  guides,
  tiroirs,
}: PropsVuePourMesClientsV10): Promise<React.JSX.Element> {
  if (guides?.ouvert) {
    return VueGuide({ ctx, cle: guides.ouvert, nom: guides.nom, kitReseaux });
  }
  const recherche = q.trim();
  // Les flyers 2027 remplacent les anciennes fiches à remettre : restent les fiches « Pour moi » et, tant que le
  // flyer La Journée IA n'est pas proposé (réglage des prix éteint, ou pas de téléphone), l'affiche à son nom.
  const personne = flyers?.personne ?? null;
  const proposes = (flyers?.flyers ?? []).filter((f) =>
    flyerPropose(f.cle, personne !== null, afficheJourneeIa),
  );
  const affiche = afficheJourneeIa && !proposes.some((f) => f.cle === CLE_AFFICHE_JOURNEE_IA);
  if (tiroirs) {
    const catalogue2027 = await CarteCatalogue({ ctx });
    // En console il n'y a pas de lien personnel, donc pas d'aperçu : les anciens flyers restent.
    const aRemplir = estConsole(ctx) ? [] : flyersA5;
    const remplaces = new Set<string>(aRemplir.map((f) => f.cle));
    const ficheAffiche =
      affiche && !remplaces.has(CLE_AFFICHE_JOURNEE_IA)
        ? fichesAffichables().find((f) => f.cle === CLE_AFFICHE_JOURNEE_IA)
        : undefined;
    const disponibles: SupportDispo[] = [
      ...(catalogue2027
        ? [{ cle: "catalogue", titre: T.catalogue.titre, genre: "catalogue" as const }]
        : []),
      ...(carte ? [{ cle: "carte", titre: T.carte.titre, genre: "carte" as const, carte }] : []),
      ...(ficheAffiche
        ? [
            {
              cle: ficheAffiche.cle,
              titre: ficheAffiche.titre,
              genre: "affiche" as const,
              fiche: ficheAffiche,
            },
          ]
        : []),
      ...proposes
        .filter((f) => !remplaces.has(f.cle))
        .map((flyer) => ({
          cle: flyer.cle,
          titre: flyer.titre,
          genre: "flyer" as const,
          flyer,
          personne,
        })),
      ...aRemplir.map((flyer) => ({
        cle: flyer.cle,
        titre: T.a5.noms[flyer.cle],
        genre: "a5" as const,
        flyer,
      })),
    ];
    const choix = tiroirs.public === "association" ? "association" : "entreprise";
    const ranges = ranger(disponibles, choix);
    const ouvrables = ranges.flatMap((t) => t.supports).filter((s) => s.genre !== "catalogue");
    const ouvert = ranges.find((t) => t.cle === tiroirs.tiroir);
    // Le choix d'accord de la carte revient sans `?support=` : il rouvre la carte. « Après la Journée IA »
    // ouvre tout de suite son support.
    const demande =
      tiroirs.support ??
      (ouvert?.cle === "apres"
        ? ouvert.supports[0]?.cle
        : !tiroirs.tiroir && tiroirs.accord
          ? "carte"
          : undefined);
    const rang = ouvrables.findIndex((s) => s.cle === demande);
    const support = ouvrables[rang];
    const etat = {
      choix,
      voir: tiroirs.voir === "1",
      accord: carte?.accord ?? null,
    } as const;
    if (support) {
      return (
        <div data-supports-v10="">
          {await PageSupport({
            ctx,
            support,
            suivant: ouvrables.length > 1 ? ouvrables[(rang + 1) % ouvrables.length]! : null,
            etat,
          })}
        </div>
      );
    }
    if (ouvert && !tiroirs.support) {
      return <TiroirOuvert ctx={ctx} tiroir={ouvert} etat={etat} catalogue={catalogue2027} />;
    }
    return (
      <Tiroirs
        ctx={ctx}
        tiroirs={ranges}
        etat={etat}
        catalogue={catalogue2027}
        pourMoi={fichesAffichables().filter((f) => f.audience === "apporteur")}
        guides={guides !== undefined}
        imprimerOuvert={kitErreur}
        kit={
          kitImprimer && carte && flyers
            ? KitImprimer({ ctx, carte, flyers, erreur: kitErreur, sansQuoi: true })
            : null
        }
        kitReseaux={kitReseaux ? { raison: kit ? null : KIT_RESEAUX.pasDeKit[kitRaison] } : null}
      />
    );
  }
  const toutes = fichesAffichables().filter(
    (f) => f.audience === "apporteur" || (f.cle === CLE_AFFICHE_JOURNEE_IA && affiche),
  );
  const correspondantes = fichesCorrespondantes(toutes, recherche);
  const pourMoi = correspondantes.filter((f) => f.audience === "apporteur");
  const vedette = correspondantes.find((f) => f.audience === "client") ?? null;
  const lesFlyers = proposes.filter(
    (f) =>
      recherche === "" ||
      `flyer ${f.titre} ${f.phrase}`
        .toLocaleLowerCase("fr")
        .includes(recherche.toLocaleLowerCase("fr")),
  );
  const flyerVedette = lesFlyers.find((f) => f.cle === CLE_AFFICHE_JOURNEE_IA) ?? null;
  const autresFlyers = lesFlyers.filter((f) => f !== flyerVedette);
  const sansResultat = recherche !== "" && correspondantes.length === 0 && lesFlyers.length === 0;
  // Recherche sans support à remettre sous ce titre : ni section vide ni ancre qui y mène.
  const montreFiches = recherche === "" || autresFlyers.length > 0;
  // Appelée comme une fonction : un composant asynchrone imbriqué ne se rend pas en HTML statique.
  const sectionCarte = carte ? await CarteDeVisite({ ctx, carte, q: recherche }) : null;
  const accordCache = carte && carte.contexteCarte.accordPage === "n" ? carte.accord : null;
  const catalogue = recherche === "" ? await CarteCatalogue({ ctx }) : null;
  const lienOutils = lienDocument(ctx, "/outils");
  const montreKit = kitReseaux && recherche === "";

  // Sans recherche : un panneau par onglet, sans JavaScript (l'onglet ouvert est celui de l'ancre, voir la feuille de style).
  const onglets = recherche === "";
  const montreGuides = guides !== undefined && recherche === "";
  const vuePourMoi = pourMoi.length > 0 || montreGuides;
  const monKit = kitImprimer && carte && flyers ? { carte, flyers } : null;

  return (
    <div data-supports-v10="" data-onglets={onglets ? "" : undefined}>
      {/* Le bandeau mocha de la maquette jugée. Le `h1` reste celui du cadre, masqué à l'œil (feuille de style). */}
      <div className="sb-bloc sb-tete" data-fond="encre">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 aria-hidden="true" className="sb-titre-page font-extrabold">
            {monKit && onglets ? (
              <>
                <span data-titre-supports="">
                  {T.bandeau.titre} <em data-accent="">{T.bandeau.accent}</em>
                </span>
                <span data-titre-kit="">
                  {TEXTES_KIT.titre.debut} <em data-accent="">{TEXTES_KIT.titre.accent}</em>
                </span>
              </>
            ) : (
              <>
                {T.bandeau.titre} <em data-accent="">{T.bandeau.accent}</em>
              </>
            )}
          </h2>
          {estConsole(ctx) ? null : (
            <form
              method="get"
              className="flex min-w-0 flex-1 basis-full gap-2 min-[900px]:max-w-md min-[900px]:basis-[24rem]"
              role="search"
            >
              {accordCache ? <input type="hidden" name="accord" value={accordCache} /> : null}
              <label htmlFor="q-pour-mes-clients" className="sr-only">
                {T.recherche.libelle}
              </label>
              <input
                id="q-pour-mes-clients"
                name="q"
                type="search"
                defaultValue={recherche}
                placeholder={T.recherche.exemple}
                autoComplete="off"
                className="border-border bg-paper text-fg min-h-[56px] min-w-0 flex-1 rounded-full border px-5 text-[18px]"
              />
              <button
                type="submit"
                className="bg-terracotta min-h-[56px] rounded-full px-6 text-[18px] font-bold text-white"
              >
                {T.recherche.bouton}
              </button>
            </form>
          )}
        </div>
      </div>

      <p className="mt-4 text-[18px] leading-relaxed">{T.intro}</p>

      {catalogue}

      <nav aria-label={T.titre} className="sb-onglets mt-4">
        {montreFiches ? (
          <a href="#fiches" className={PILULE}>
            {T.onglets.fiches}
          </a>
        ) : null}
        {carte ? (
          <a href="#ma-carte" className={PILULE}>
            {T.onglets.carte}
          </a>
        ) : null}
        {vuePourMoi ? (
          <a href="#pour-moi" className={PILULE}>
            {T.onglets.pourMoi}
          </a>
        ) : null}
        {montreKit ? (
          <a href="#kit-reseaux" className={PILULE}>
            {T.ancres.reseaux}
          </a>
        ) : null}
        {monKit && !onglets ? null : (
          <a href="#bien-imprimer" className={PILULE}>
            {monKit ? TEXTES_KIT.onglet : T.onglets.imprimer}
          </a>
        )}
      </nav>

      {sansResultat ? (
        <Bloc fond="peche" className="mt-6">
          <div data-aucun-resultat="">
            <p className="text-[18px] leading-relaxed">{T.vide(recherche)}</p>
            <a
              href={lienOnglet(ctx, "/supports")}
              className="text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
            >
              {T.voirToutes}
            </a>
          </div>
        </Bloc>
      ) : null}

      <div data-onglet="fiches">
        {vedette ? <CarteFicheVedette fiche={vedette} ctx={ctx} /> : null}
        {flyerVedette ? (
          <CarteFlyerVedette flyer={flyerVedette} personne={personne} ctx={ctx} />
        ) : null}

        {montreFiches ? (
          <section id="fiches" aria-labelledby="titre-fiches" className="sb-ancre mt-8">
            <EnTeteSection id="titre-fiches" titre={T.fichesTitre} phrase={T.fichesPhrase} />
            {!sansResultat && !vedette && lesFlyers.length === 0 ? (
              <p className="mt-4 text-[18px] leading-relaxed">{T.aucuneFiche}</p>
            ) : null}
            <ul className="sb-mur mt-4">
              {autresFlyers.map((f) => (
                <CarteFlyer key={f.cle} flyer={f} personne={personne} ctx={ctx} />
              ))}
              {carte && recherche === "" ? (
                <li className="flex min-w-0 flex-col justify-end gap-2">
                  <a
                    href="#ma-carte"
                    className="sb-vignette-carte"
                    aria-hidden="true"
                    tabIndex={-1}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- SVG officiel, jamais redessiné. */}
                    <img
                      src="/images/axion-ia-logo-vectoriel-couleur.svg"
                      alt=""
                      width={1229}
                      height={521}
                      loading="lazy"
                      className="h-auto w-3/5"
                    />
                  </a>
                  <h3 className="text-fg text-[20px] leading-snug font-extrabold">
                    {T.carte.titre}
                  </h3>
                  <a href="#ma-carte" className={`${TUILE_LIEN} self-start`}>
                    {T.voirCarte}
                  </a>
                </li>
              ) : null}
            </ul>
          </section>
        ) : null}

        {lienOutils ? (
          <p className="mt-6">
            <a href={lienOutils} data-lien-outils="" className={TUILE_LIEN}>
              {T.ancres.outils}
            </a>
          </p>
        ) : null}
      </div>

      {montreKit ? (
        <div data-onglet="kit">
          <section
            id="kit-reseaux"
            aria-labelledby="titre-kit"
            data-kit-visuels=""
            className="sb-ancre mt-8"
          >
            <EnTeteSection id="titre-kit" titre={KIT_RESEAUX.famille.titre} phrase={T.kit.phrase} />
            {kit ? (
              <VisuelsReseaux ctx={ctx} kit={kit} echecAvantChargement />
            ) : (
              <p className="mt-4 text-[18px] leading-relaxed" data-pas-de-kit={kitRaison}>
                {KIT_RESEAUX.pasDeKit[kitRaison]}
              </p>
            )}
            <a href={lienOnglet(ctx, "/supports/kit-reseaux")} className={`${TUILE_LIEN} mt-3`}>
              <Icone nom="reseaux" taille={20} />
              {KIT_RESEAUX.famille.ouvrir}
            </a>
          </section>
        </div>
      ) : null}

      {vuePourMoi ? (
        <div data-onglet="moi">
          <section id="pour-moi" aria-labelledby="titre-pour-moi" className="sb-ancre mt-8">
            <Bloc fond="sable">
              <EnTeteSection
                id="titre-pour-moi"
                titre={T.pourMoi.titre}
                phrase={T.pourMoi.phrase}
              />
              <ul className="sb-mur">
                {pourMoi.map((f) => (
                  <CarteSupport key={f.cle} fiche={f} ctx={ctx} />
                ))}
              </ul>
              {montreGuides ? <BlocGuides ctx={ctx} /> : null}
            </Bloc>
          </section>
        </div>
      ) : null}

      {sectionCarte ? <div data-onglet="carte">{sectionCarte}</div> : null}
      <div data-onglet="imprimer">
        {monKit ? (
          onglets ? (
            <KitImprimer ctx={ctx} carte={monKit.carte} flyers={monKit.flyers} erreur={kitErreur} />
          ) : null
        ) : (
          <BienImprimer ctx={ctx} fiches={toutes} flyers={personne ? proposes : []} />
        )}
      </div>
    </div>
  );
}
