// « POUR MES CLIENTS » (E-08, avec E-09 les fiches et E-10 la carte), nouveau design. SERVEUR, zéro JavaScript
// client : recherche = formulaire GET, guide = <details>. Les fiches viennent du catalogue (audience « client »
// seulement : S11 et S17 n'y sont jamais), les liens PDF sont ceux de l'ancienne vue. Lecture seule en console.

import {
  CLE_AFFICHE_JOURNEE_IA,
  fichesAffichables,
  fichesCorrespondantes,
} from "@/features/apporteurs-reseau/supports/catalogue";
import { KIT_RESEAUX } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";

import { lienDocument, lienOnglet, estConsole, type ContexteEspace } from "../_vues/contexte";
import { Carte } from "./blocs/Carte";
import { EnTeteSection } from "./blocs/EnTeteSection";
import { Icone } from "./icones";
import { BienImprimer } from "./supports/BienImprimer";
import { CarteDeVisite, type DonneesCarte } from "./supports/CarteDeVisite";
import { CarteFicheVedette } from "./supports/CarteFicheVedette";
import { CarteSupport } from "./supports/CarteSupport";
import { TEXTES_SUPPORTS as T } from "./textes-v10/supports";

export interface PropsVuePourMesClientsV10 {
  readonly ctx: ContexteEspace;
  /** Ce que la personne a tapé dans « Chercher une fiche ». */
  readonly q: string;
  /** La carte de visite ; `null` : interrupteur éteint (ou console) : la section est absente. */
  readonly carte: DonneesCarte | null;
  /** « Mon kit réseaux » (la PR 3403) : un lien de plus, absent si son interrupteur est éteint. */
  readonly kitReseaux?: boolean;
  /** L'affiche « Journée IA » : comme l'ancienne vue, absente tant que son interrupteur est éteint. */
  readonly afficheJourneeIa?: boolean;
}

const LIEN_ANCRE =
  "bg-sand text-fg inline-flex min-h-[48px] items-center rounded-full px-5 text-[18px] font-bold";

export async function VuePourMesClientsV10({
  ctx,
  q,
  carte,
  kitReseaux = false,
  afficheJourneeIa = false,
}: PropsVuePourMesClientsV10): Promise<React.JSX.Element> {
  const recherche = q.trim();
  const clientes = fichesAffichables().filter(
    (f) => f.audience === "client" && (f.cle !== CLE_AFFICHE_JOURNEE_IA || afficheJourneeIa),
  );
  const trouvees = fichesCorrespondantes(clientes, recherche);
  const vedette = trouvees.find((f) => f.cle === CLE_AFFICHE_JOURNEE_IA) ?? null;
  const autres = trouvees.filter((f) => f !== vedette);
  const sansResultat = recherche !== "" && trouvees.length === 0;
  // Appelée comme une fonction : un composant asynchrone imbriqué ne se rend pas en HTML statique.
  const sectionCarte = carte ? await CarteDeVisite({ ctx, carte, q: recherche }) : null;
  const accordCache = carte && carte.contexteCarte.accordPage === "n" ? carte.accord : null;
  const lienOutils = lienDocument(ctx, "/outils");
  const kit = kitReseaux && recherche === "" ? lienDocument(ctx, "/supports/kit-reseaux") : null;

  return (
    <>
      <p className="mt-3 text-[18px] leading-relaxed">{T.intro}</p>

      <nav aria-label={T.titre} className="mt-4 flex flex-wrap gap-2">
        <a href="#fiches" className={LIEN_ANCRE}>
          {T.ancres.fiches}
        </a>
        {carte ? (
          <a href="#ma-carte" className={LIEN_ANCRE}>
            {T.ancres.carte}
          </a>
        ) : null}
        <a href="#bien-imprimer" className={LIEN_ANCRE}>
          {T.ancres.imprimer}
        </a>
        {lienOutils ? (
          <a href={lienOutils} data-lien-outils="" className={LIEN_ANCRE}>
            {T.ancres.outils}
          </a>
        ) : null}
      </nav>

      {estConsole(ctx) ? null : (
        <form method="get" className="mt-4 flex gap-2" role="search">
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
            className="border-border bg-paper min-h-[56px] min-w-0 flex-1 rounded-xl border px-4 text-[18px]"
          />
          <button
            type="submit"
            className="bg-terracotta min-h-[56px] rounded-xl px-6 text-[18px] font-bold text-white"
          >
            {T.recherche.bouton}
          </button>
        </form>
      )}

      {sansResultat ? (
        <Carte className="mt-6">
          <div data-aucun-resultat="">
            <p className="text-[18px] leading-relaxed">{T.vide(recherche)}</p>
            <a
              href={lienOnglet(ctx, "/supports")}
              className="text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
            >
              {T.voirToutes}
            </a>
          </div>
        </Carte>
      ) : null}

      {vedette ? <CarteFicheVedette fiche={vedette} ctx={ctx} /> : null}

      <section id="fiches" aria-labelledby="titre-fiches" className="mt-10 scroll-mt-20">
        <h2 id="titre-fiches" className="sr-only">
          {T.fichesTitre}
        </h2>
        <EnTeteSection titre={T.fichesTitre} phrase={T.fichesPhrase} />
        {!sansResultat && clientes.length === 0 ? (
          <p className="mt-4 text-[18px] leading-relaxed">{T.aucuneFiche}</p>
        ) : null}
        <ul className="mt-4 grid gap-4 min-[900px]:grid-cols-2">
          {autres.map((f) => (
            <CarteSupport key={f.cle} fiche={f} ctx={ctx} />
          ))}
          {recherche === "" ? (
            <li
              data-presentations=""
              className="bg-sand border-border-strong flex min-w-0 flex-col rounded-2xl border border-dashed p-5"
            >
              <h3 className="text-fg text-[22px] font-extrabold">{T.presentations.titre}</h3>
              <p className="mt-1 text-[18px] leading-relaxed">{T.presentations.phrase}</p>
              <p className="text-fg-soft mt-2 text-[18px] font-bold">{T.presentations.bientot}</p>
            </li>
          ) : null}
          {kit ? (
            <li className="bg-paper border-border flex min-w-0 flex-col rounded-2xl border p-5">
              <h3 className="text-fg text-[22px] font-extrabold">{KIT_RESEAUX.famille.titre}</h3>
              <p className="mt-1 text-[18px] leading-relaxed">{T.kit.phrase}</p>
              <a
                href={kit}
                className="text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4"
              >
                <Icone nom="reseaux" taille={20} />
                {KIT_RESEAUX.famille.ouvrir}
              </a>
            </li>
          ) : null}
        </ul>
      </section>

      {sectionCarte}
      <BienImprimer />
    </>
  );
}
