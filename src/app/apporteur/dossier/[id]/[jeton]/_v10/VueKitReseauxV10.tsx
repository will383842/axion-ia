// « MON KIT RÉSEAUX », nouvel espace (style B). Accueil : une carte par réseau, puis les outils et la photo.
// Un réseau (`?reseau=`) : ses images à son nom, ses étapes, ses textes à copier. Serveur ; le seul JavaScript est
// celui des aperçus, déjà partagé avec l'espace actuel. Les contenus viennent de `kitDe`, rien n'est reconstruit.

import {
  insecable,
  KIT_RESEAUX as T,
} from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import type { KitPersonne } from "@/features/apporteurs-reseau/supports/reseaux";

import { CHOIX_COULEURS } from "@/features/apporteurs-reseau/supports/reseaux/couleurs";
import { visuelExigePhoto } from "@/features/apporteurs-reseau/supports/kit-reseaux-photo";
import { dimensionsApercu } from "@/features/apporteurs-reseau/supports/miniatures";

import { CadreApercu } from "../_vues/CadreApercu";
import { T_UNIFIES } from "../outils/textes-unifies";
import { lienApercuKit, lienOnglet, type ContexteEspace } from "../_vues/contexte";
import { reseauxMontres, VisuelsReseaux, visuelsPrincipaux } from "../_vues/VisuelsReseaux";
import { Bloc, type Fond } from "./blocs/Bloc";
import { EcranReseauKitV10, EnTeteReseauV10 } from "./EcranReseauKitV10";
import { Icone } from "./icones";
import { TEXTES_SUPPORTS } from "./textes-v10/supports";

const FONDS: Record<string, Fond> = {
  linkedin: "encre",
  facebook: "terracotta",
  instagram: "safran",
  tiktok: "vert",
};
const TUILE =
  "bg-paper border-border text-fg inline-flex min-h-[56px] items-center gap-3 rounded-full border px-5 text-[18px] font-bold";
const CHAMP =
  "border-border bg-paper mt-3 block w-full min-w-0 rounded-xl border p-4 text-[18px] leading-relaxed";

/** Les vraies images de la personne sur la carte d'un réseau : sa photo de profil et sa bannière. Décoratif. */
function ApercusReseau({
  ctx,
  kit,
  reseau,
}: {
  ctx: ContexteEspace;
  kit: KitPersonne;
  reseau: KitPersonne["reseaux"][number];
}): React.JSX.Element | null {
  const { principal, profil } = visuelsPrincipaux(reseau);
  const montres = [profil, principal].flatMap((v) =>
    v && !(visuelExigePhoto(v.gabarit) && !kit.personne.sansPage && !kit.personne.jetonPhoto)
      ? [v]
      : [],
  );
  if (montres.length === 0) return null;
  return (
    <div aria-hidden="true" data-apercus-reseau="" className="flex items-center gap-3">
      {montres.map((v) => {
        const d = dimensionsApercu(v.largeur, v.hauteur);
        const rond = v === profil;
        return (
          <CadreApercu
            echecAvantChargement
            key={v.id}
            src={lienApercuKit(ctx, reseau.cle, v.id)}
            alt=""
            largeur={rond ? 96 : d.largeur}
            hauteur={rond ? 96 : d.hauteur}
            idVisuel={v.id}
            rond={rond}
            texte=""
            texteErreur=""
            classe={
              rond
                ? "border-paper block size-24 shrink-0 rounded-full border-3"
                : v.hauteur > v.largeur
                  ? "border-paper block w-24 rounded-xl border-3"
                  : "border-paper block min-w-0 flex-1 rounded-xl border-3"
            }
          />
        );
      })}
    </div>
  );
}

export interface PropsVueKitReseauxV10 {
  readonly ctx: ContexteEspace;
  readonly kit: KitPersonne | null;
  readonly raison?: keyof typeof T.pasDeKit | undefined;
  readonly reseauDemande?: string | undefined;
  readonly sansPage?: { readonly refus: boolean; readonly photo?: boolean } | undefined;
  /** Présent seulement quand le choix des couleurs est ouvert (seul moteur allumé). */
  readonly choixCouleurs?: { readonly actif: string | null } | undefined;
}

export function VueKitReseauxV10({
  ctx,
  kit,
  raison = "indisponible",
  reseauDemande,
  sansPage,
  choixCouleurs,
}: PropsVueKitReseauxV10): React.JSX.Element {
  const reseaux = kit ? reseauxMontres(kit) : [];
  const choisi = reseaux.find((r) => r.cle === reseauDemande) ?? null;
  const base = lienOnglet(ctx, "/supports/kit-reseaux");
  const couleurs = choixCouleurs?.actif ?? null;
  const suite = couleurs ? `&couleurs=${couleurs}` : "";
  return (
    <>
      <p className="mt-3 text-[18px] leading-relaxed">{insecable(T.intro)}</p>

      {choixCouleurs && kit ? (
        <div className="bg-paper border-border mt-4 rounded-2xl border p-4" data-choix-couleurs="">
          <p className="text-[18px] font-bold">{T_UNIFIES.couleurs}</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {CHOIX_COULEURS.map((c) => (
              <li key={c.cle}>
                <a
                  href={`${base}?${new URLSearchParams({ ...(choisi ? { reseau: choisi.cle } : {}), couleurs: c.cle })}`}
                  aria-current={couleurs === c.cle ? "true" : undefined}
                  className={`${TUILE} ${couleurs === c.cle ? "!bg-mocha !text-mocha-fg" : ""}`}
                >
                  {couleurs === c.cle ? <Icone nom="coche" taille={20} /> : null}
                  {c.nom}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {kit && sansPage ? (
        <Bloc fond="peche" className="mt-4">
          <div data-kit-sans-page={sansPage.refus ? "refus" : "invitation"}>
            {sansPage.refus ? (
              <p className="text-[18px] leading-relaxed">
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
                <a href={lienOnglet(ctx, "/ma-page")} className={`${TUILE} mt-3`}>
                  {T.sansPage.creer}
                </a>
              </>
            )}
          </div>
        </Bloc>
      ) : null}

      {!kit || reseaux.length === 0 ? (
        <Bloc fond="sable" className="mt-6">
          <p className="text-[18px] leading-relaxed" data-pas-de-kit={raison}>
            {insecable(T.pasDeKit[raison])}
          </p>
        </Bloc>
      ) : choisi ? (
        <>
          <EnTeteReseauV10 reseau={choisi} afficher={insecable} />
          <h2 className="sr-only">{T.imagesTitre}</h2>
          <VisuelsReseaux
            ctx={ctx}
            kit={{ ...kit, reseaux: [choisi] }}
            tous
            afficher={insecable}
            echecAvantChargement
          />
          <EcranReseauKitV10 reseau={choisi} kit={kit} afficher={insecable} />
          <p className="mt-6">
            <a href={couleurs ? `${base}?couleurs=${couleurs}` : base} className={TUILE}>
              {TEXTES_SUPPORTS.tousMesReseaux}
            </a>
          </p>
        </>
      ) : (
        <>
          <h2 className="sr-only">{T.reseauxTitre}</h2>
          <ul className="mt-4 grid grid-cols-1 gap-3 min-[640px]:grid-cols-2">
            {reseaux.map((r) => (
              <li key={r.cle} className="flex min-w-0">
                <Bloc
                  fond={FONDS[r.cle] ?? "blanc"}
                  href={`${base}?reseau=${r.cle}${suite}`}
                  className="min-h-[120px] w-full"
                >
                  <span className="text-[24px] font-extrabold">{r.nom}</span>
                  {kit ? <ApercusReseau ctx={ctx} kit={kit} reseau={r} /> : null}
                  {r.dureeEstimee ? (
                    <span className="text-[18px]">{T.duree(r.dureeEstimee)}</span>
                  ) : null}
                </Bloc>
              </li>
            ))}
          </ul>
        </>
      )}

      {choisi ? null : (
        <ul className="mt-4 flex flex-wrap gap-3">
          <li>
            <a href={lienOnglet(ctx, "/outils")} className={TUILE}>
              <Icone nom="fiche" taille={20} />
              {TEXTES_SUPPORTS.ancres.outils}
            </a>
          </li>
          <li>
            <a href={lienOnglet(ctx, "/photo")} className={TUILE}>
              <Icone nom="moi" taille={20} />
              {TEXTES_SUPPORTS.maPhoto}
            </a>
          </li>
        </ul>
      )}

      {kit && !choisi && !sansPage && reseaux.length > 0 ? (
        <details
          className="bg-paper border-border mt-4 rounded-2xl border p-5"
          data-conseils-kit=""
        >
          <summary className="min-h-[48px] cursor-pointer text-[20px] font-bold">
            {T.promptTitre}
          </summary>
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
      ) : null}

      <p className="mt-6">
        <a href={lienOnglet(ctx, "/supports")} className={TUILE}>
          {T.retour}
        </a>
      </p>
    </>
  );
}
