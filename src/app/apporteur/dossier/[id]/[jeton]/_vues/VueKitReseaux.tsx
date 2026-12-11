// « MON KIT RÉSEAUX » : un onglet par réseau (liens `?reseau=`, aucun JavaScript client), l'écran autonome du
// réseau choisi, puis le prompt de photo. Les contenus viennent de `kitDe` ; l'onglet d'un réseau que
// `kitDe` ne renvoie pas (Google Business, interrupteur d'équipe éteint) n'existe pas.

import type { CleReseau, KitPersonne } from "@/features/apporteurs-reseau/supports/reseaux";
import { KIT_RESEAUX as T } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";

import { lienOnglet, type ContexteEspace } from "./contexte";
import { EcranReseauKit } from "./EcranReseauKit";

const BOUTON =
  "border-terracotta text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center rounded-xl border-2 px-5 text-[18px] font-bold";
const ONGLET =
  "inline-flex min-h-[48px] items-center rounded-xl border-2 px-4 text-[18px] font-bold";
const H2 = "font-serif text-[26px] leading-tight font-medium scroll-mt-20";
const CHAMP =
  "border-border bg-paper mt-3 block w-full min-w-0 rounded-xl border p-4 text-[18px] leading-relaxed";

export interface PropsVueKitReseaux {
  readonly ctx: ContexteEspace;
  /** Le kit de la personne ; `null` : pas de kit (voir `raison`). */
  readonly kit: KitPersonne | null;
  readonly raison?: keyof typeof T.pasDeKit | undefined;
  /** Le réseau demandé par l'adresse ; inconnu ou absent : le premier du kit. */
  readonly reseauDemande?: string | undefined;
  /** Kit « sans page » : bandeau d'invitation ; `refus` = la personne a dit « Je ne souhaite pas de page » (lien discret). */
  readonly sansPage?: { readonly refus: boolean; readonly photo?: boolean } | undefined;
}

export function VueKitReseaux({
  ctx,
  kit,
  raison = "indisponible",
  reseauDemande,
  sansPage,
}: PropsVueKitReseaux): React.JSX.Element {
  const reseaux = kit?.reseaux ?? [];
  const actif = reseaux.find((r) => r.cle === (reseauDemande as CleReseau)) ?? reseaux[0];
  return (
    <>
      <p className="mt-3 text-[18px] leading-relaxed">{T.intro}</p>
      <a href={lienOnglet(ctx, "/supports")} className={BOUTON}>
        {T.retour}
      </a>

      {kit && sansPage ? (
        <div className="mt-6" data-kit-sans-page={sansPage.refus ? "refus" : "invitation"}>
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

      {!kit || !actif ? (
        <p className="mt-8 text-[18px] leading-relaxed" data-pas-de-kit={raison}>
          {T.pasDeKit[raison]}
        </p>
      ) : (
        <>
          <nav className="mt-8" aria-labelledby="kit-reseaux-choix">
            <h2 id="kit-reseaux-choix" className={H2}>
              {T.reseauxTitre}
            </h2>
            <ul className="mt-3 flex flex-wrap gap-3">
              {reseaux.map((r) => (
                <li key={r.cle}>
                  <a
                    href={`${lienOnglet(ctx, "/supports/kit-reseaux")}?reseau=${r.cle}`}
                    aria-current={r.cle === actif.cle ? "page" : undefined}
                    data-onglet={r.cle}
                    className={`${ONGLET} ${r.cle === actif.cle ? "border-terracotta bg-terracotta text-paper" : "border-border text-fg"}`}
                  >
                    {r.nom}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <EcranReseauKit ctx={ctx} reseau={actif} kit={kit} />

          {sansPage ? null : (
            <section className="mt-10" aria-labelledby="kit-prompt">
              <h2 id="kit-prompt" className={H2}>
                {T.promptTitre}
              </h2>
              <p className="text-fg-soft mt-1 text-[18px]">{T.promptAide}</p>
              <textarea
                readOnly
                rows={6}
                aria-label={T.promptEtiquette}
                defaultValue={T.prompt}
                className={CHAMP}
                data-prompt-photo=""
              />
            </section>
          )}
        </>
      )}
    </>
  );
}
