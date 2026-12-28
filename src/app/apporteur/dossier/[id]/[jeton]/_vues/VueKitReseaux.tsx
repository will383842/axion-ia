// « MON KIT RÉSEAUX » : les IMAGES d'abord, toutes, réseau par réseau (bannière, photo de profil, publications),
// chacune avec son bouton « Télécharger ». Sous elles, repliés : les étapes et les textes à copier de chaque réseau,
// puis le prompt de photo. Aucun parcours à ouvrir avant de voir les images. Aucun JavaScript client.
// Les contenus viennent de `kitDe` ; Facebook, Instagram, LinkedIn et TikTok seulement (ni YouTube ni Google
// Business, décisions de Will).

import type { KitPersonne } from "@/features/apporteurs-reseau/supports/reseaux";
import {
  insecable,
  KIT_RESEAUX as T,
} from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";

import { lienOnglet, type ContexteEspace } from "./contexte";
import { EcranReseauKit } from "./EcranReseauKit";
import { VisuelsReseaux, reseauxMontres } from "./VisuelsReseaux";

const BOUTON =
  "border-terracotta text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center rounded-xl border-2 px-5 text-[18px] font-bold";
const REPLI = "bg-paper border-border mt-4 min-w-0 rounded-2xl border p-5";
const RESUME = "min-h-[48px] cursor-pointer text-[20px] font-bold";
const CHAMP =
  "border-border bg-paper mt-3 block w-full min-w-0 rounded-xl border p-4 text-[18px] leading-relaxed";

export interface PropsVueKitReseaux {
  readonly ctx: ContexteEspace;
  /** Le kit de la personne ; `null` : pas de kit (voir `raison`). */
  readonly kit: KitPersonne | null;
  readonly raison?: keyof typeof T.pasDeKit | undefined;
  /** Le réseau demandé par l'adresse (`?reseau=`) : son détail s'ouvre déplié. */
  readonly reseauDemande?: string | undefined;
  /** Nouvel espace : un guillemet ne reste jamais seul à la ligne ; l'espace actuel ne change pas. */
  readonly v10?: boolean;
  /** Kit « sans page » : bandeau d'invitation ; `refus` = la personne a dit « Je ne souhaite pas de page » (lien discret). */
  readonly sansPage?: { readonly refus: boolean; readonly photo?: boolean } | undefined;
  /** Nouvel espace : un titre pour les images, pour ne sauter aucun niveau (lecteur d'écran). */
  readonly titreImages?: string | undefined;
}

export function VueKitReseaux({
  ctx,
  kit,
  raison = "indisponible",
  reseauDemande,
  sansPage,
  titreImages,
  v10 = false,
}: PropsVueKitReseaux): React.JSX.Element {
  const afficher = v10 ? insecable : undefined;
  const reseaux = kit ? reseauxMontres(kit) : [];
  return (
    <>
      <p className="mt-3 text-[18px] leading-relaxed">{T.intro}</p>

      {kit && sansPage ? (
        <div className="mt-4" data-kit-sans-page={sansPage.refus ? "refus" : "invitation"}>
          {sansPage.refus ? (
            <p className="text-fg-soft text-[18px] leading-relaxed">
              {T.sansPage.refus}{" "}
              <a href={lienOnglet(ctx, "/ma-page")} className="underline">
                {T.sansPage.creerDiscret}
              </a>
            </p>
          ) : (
            <>
              <p className="text-[18px] leading-relaxed">
                {sansPage.photo ? T.sansPage.lignePhoto : T.sansPage.ligne}
              </p>
              <a href={lienOnglet(ctx, "/ma-page")} className={BOUTON}>
                {T.sansPage.creer}
              </a>
            </>
          )}
        </div>
      ) : null}

      {!kit || reseaux.length === 0 ? (
        <p className="mt-8 text-[18px] leading-relaxed" data-pas-de-kit={raison}>
          {T.pasDeKit[raison]}
        </p>
      ) : (
        <>
          {titreImages ? <h2 className="sr-only">{titreImages}</h2> : null}
          <VisuelsReseaux ctx={ctx} kit={kit} tous {...(afficher ? { afficher } : {})} />

          <h2 className="mt-10 font-serif text-[26px] leading-tight font-medium">
            {T.etapesEtTextes}
          </h2>
          {reseaux.map((r) => (
            <details
              key={r.cle}
              className={REPLI}
              open={r.cle === reseauDemande}
              data-detail-reseau={r.cle}
            >
              <summary className={RESUME}>{r.nom}</summary>
              <EcranReseauKit ctx={ctx} reseau={r} kit={kit} {...(afficher ? { afficher } : {})} />
            </details>
          ))}

          {sansPage ? null : (
            <details className={REPLI} data-conseils-kit="">
              <summary className={RESUME}>{T.promptTitre}</summary>
              <p className="text-fg-soft mt-2 text-[18px]">{T.promptAide}</p>
              <textarea
                readOnly
                rows={6}
                aria-label={T.promptEtiquette}
                defaultValue={T.prompt}
                className={CHAMP}
                data-prompt-photo=""
              />
            </details>
          )}
        </>
      )}

      <a href={lienOnglet(ctx, "/supports")} className={BOUTON}>
        {T.retour}
      </a>
    </>
  );
}
