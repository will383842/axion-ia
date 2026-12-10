// « Mes réseaux » (écran E-14, lot DS-17) : la liste des réseaux, et UNE PAGE PAR RÉSEAU (`?reseau=<clé>`)
// avec le parcours pas à pas, « J'en ai déjà un », les images prêtes, le texte à copier et le lien officiel.
// Puis la signature d'e-mail. Tout le contenu vient du moteur du kit (`kitDe`, sessions 34 et 0e, lecture
// seule) : aucun dessin d'image, aucun canvas ici. SERVEUR, zéro JavaScript client.
//
// Le parcours est rendu par `EtapesReseau` ci-dessous, en attendant le composant `EtapeDemarrage` du lot
// DS-16 (pas encore fusionné) : au rebasage, ce seul bloc se remplace par `EtapeDemarrage`.

import type { CleReseau, KitPersonne } from "@/features/apporteurs-reseau/supports/reseaux";
import { KIT_RESEAUX as K } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";

import { lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { BoutonPrincipal } from "../blocs/BoutonPrincipal";
import { Carte } from "../blocs/Carte";
import { EtatVide } from "../blocs/EtatVide";
import { TEXTES_RESEAUX as T } from "../textes-v10/reseaux";
import { ImagesPretes } from "./ImagesPretes";
import { SignatureEmail } from "./SignatureEmail";
import { TexteACopier } from "./TexteACopier";

type Reseau = KitPersonne["reseaux"][number];

export interface PropsPageReseau {
  readonly ctx: ContexteEspace;
  /** `false` : l'interrupteur du kit est éteint, l'écran dit « Images prêtes éteintes ». */
  readonly kitAllume: boolean;
  readonly kit: KitPersonne | null;
  readonly raison?: keyof typeof K.pasDeKit | undefined;
  readonly reseauDemande?: string | undefined;
  /** Kit « sans page » : invitation douce, `refus` = la personne a dit ne pas vouloir de page. */
  readonly sansPage?: { readonly refus: boolean } | undefined;
}

const LIEN_DISCRET =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

function EtapesReseau({ reseau }: { readonly reseau: Reseau }): React.JSX.Element {
  return (
    <section aria-labelledby={`pas-${reseau.cle}`}>
      <h3 id={`pas-${reseau.cle}`} className="text-fg text-[22px] leading-tight font-extrabold">
        {T.etapesTitre}
      </h3>
      {reseau.dureeEstimee ? (
        <p className="text-fg-soft mt-1 text-[18px]">{K.duree(reseau.dureeEstimee)}</p>
      ) : null}
      {reseau.avertissements.map((a) => (
        <p key={a} className="mt-2 text-[18px] leading-relaxed" data-avertissement="">
          {a}
        </p>
      ))}
      {reseau.etapesAdaptees.length === 0 ? (
        <p className="mt-3 text-[18px] leading-relaxed">{K.etapesBientot}</p>
      ) : (
        <ol className="mt-3 grid gap-4">
          {reseau.etapesAdaptees.map((e) => (
            <li key={e.numero} className="text-[18px] leading-relaxed" data-etape={e.numero}>
              <span className="text-fg-soft block font-bold">{K.etape(e.numero)}</span>
              <span className="text-fg block font-bold">{e.titre}</span>
              <span className="block">{e.texte}</span>
              {e.repereEcran ? (
                <span className="text-fg-soft block">{K.repere(e.repereEcran)}</span>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Eteint({ ctx }: { readonly ctx: ContexteEspace }): React.JSX.Element {
  return (
    <div data-images-pretes-eteintes="">
      <h2 className="text-fg text-[24px] leading-tight font-extrabold">{T.eteintTitre}</h2>
      <div className="mt-4">
        <EtatVide
          icone="fiche"
          phrase={`${T.eteintPhrase} ${T.eteintRepli}`}
          action={{ href: lienOnglet(ctx, "/outils"), libelle: T.eteintAction }}
        />
      </div>
    </div>
  );
}

export function PageReseau({
  ctx,
  kitAllume,
  kit,
  raison = "indisponible",
  reseauDemande,
  sansPage,
}: PropsPageReseau): React.JSX.Element {
  if (!kitAllume) return <Eteint ctx={ctx} />;
  const reseaux = kit?.reseaux ?? [];
  const actif = reseauDemande ? reseaux.find((r) => r.cle === (reseauDemande as CleReseau)) : null;
  return (
    <div className="grid gap-8" data-mes-reseaux="">
      <div>
        <p className="text-[18px] leading-relaxed">{T.intro}</p>
        <a href={lienOnglet(ctx, "/supports")} className={LIEN_DISCRET}>
          {T.retourSupports}
        </a>
      </div>

      {kit && sansPage ? (
        <Carte>
          <div data-kit-sans-page={sansPage.refus ? "refus" : "invitation"}>
            <p className="text-[18px] leading-relaxed">
              {sansPage.refus ? K.sansPage.refus : T.invitation}
            </p>
            {sansPage.refus ? (
              <a href={lienOnglet(ctx, "/ma-page")} className={LIEN_DISCRET}>
                {K.sansPage.creerDiscret}
              </a>
            ) : (
              <div className="mt-3">
                <BoutonPrincipal href={lienOnglet(ctx, "/ma-page")}>
                  {T.invitationAction}
                </BoutonPrincipal>
              </div>
            )}
          </div>
        </Carte>
      ) : null}

      {!kit ? (
        <p className="text-[18px] leading-relaxed" data-pas-de-kit={raison}>
          {K.pasDeKit[raison]}
        </p>
      ) : actif ? (
        <section
          data-reseau={actif.cle}
          aria-labelledby={`reseau-${actif.cle}`}
          className="grid gap-8"
        >
          <div>
            <a href={`${lienOnglet(ctx, "/supports/kit-reseaux")}`} className={LIEN_DISCRET}>
              {T.retourListe}
            </a>
            <h2
              id={`reseau-${actif.cle}`}
              className="text-fg mt-1 text-[28px] leading-tight font-extrabold"
            >
              {actif.nom}
            </h2>
            {actif.pourquoi ? (
              <p className="mt-2 text-[18px] leading-relaxed">{actif.pourquoi}</p>
            ) : null}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <a
                href={T.adressesOfficielles[actif.cle]}
                target="_blank"
                rel="noopener noreferrer"
                data-lien-officiel=""
                className="border-terracotta text-terracotta-deep inline-flex min-h-[56px] items-center rounded-xl border-2 px-6 text-[17px] font-bold"
              >
                {T.lienOfficiel(actif.nom)}
              </a>
              <a href={`#images-${actif.cle}`} className={LIEN_DISCRET} data-deja-un="">
                {T.jaiDeja}
              </a>
            </div>
            <p className="text-fg-soft mt-2 text-[18px]">{T.lienOfficielAide}</p>
          </div>

          <p className="sr-only">{T.pasDeCompte}</p>
          <EtapesReseau reseau={actif} />
          <div>
            <p className="text-fg-soft text-[18px] font-bold" data-changer-images="">
              {T.changerImages}
            </p>
            <ImagesPretes
              ctx={ctx}
              reseau={actif}
              personne={kit.personne}
              prenom={kit.personne.nom}
            />
          </div>
          <TexteACopier reseau={actif} kit={kit} />
        </section>
      ) : (
        <nav aria-labelledby="reseaux-choix">
          <h2 id="reseaux-choix" className="text-fg text-[24px] leading-tight font-extrabold">
            {T.choisir}
          </h2>
          <ul className="mt-4 grid gap-3 min-[900px]:grid-cols-2">
            {reseaux.map((r) => (
              <li key={r.cle}>
                <a
                  href={`${lienOnglet(ctx, "/supports/kit-reseaux")}?reseau=${r.cle}`}
                  data-onglet={r.cle}
                  aria-label={T.ouvrirPage(r.nom)}
                  className="bg-paper border-border text-fg hover:border-terracotta flex min-h-[72px] flex-col justify-center rounded-2xl border p-4 text-[20px] font-bold"
                >
                  {r.nom}
                  <span className="text-fg-soft text-[18px] font-normal">{r.pourquoi}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {kit ? <SignatureEmail personne={kit.personne} /> : null}
    </div>
  );
}
