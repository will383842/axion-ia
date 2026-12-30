// LES VISUELS DU KIT RÉSEAUX, montrés tout de suite : pour chaque réseau (Facebook, Instagram, LinkedIn, TikTok),
// la bannière (ou la publication à épingler) et la photo de profil, à son nom et aux couleurs de sa page, chacune
// avec son bouton « Télécharger ». Partagé par « Mes supports », « Mon kit réseaux » et la console (lecture seule).
//
// Composant SERVEUR ; seul le cadre de chaque aperçu (`CadreApercu`, petit composant client) suit le chargement
// de l'image (« Préparation… », `aria-busy`). Les aperçus sont des WebP réduits (`?apercu=1` ou route console),
// chargés à la demande (`loading="lazy"`), avec `width`/`height` posés : CLS nul. Ils ne dépassent jamais la
// largeur de l'écran (`max-w-full`, grilles à `minmax(min(100%, …))`).
// Décisions de Will : ni YouTube ni Google Business ; aucune bannière ni photo ne porte téléphone, e-mail ou QR
// (les gabarits n'en reçoivent pas : `PersonneKit` n'a ni téléphone ni e-mail).

import { lienTelechargement } from "@/lib/content-disposition";
import { dimensionsApercu } from "@/features/apporteurs-reseau/supports/miniatures";
import { visuelExigePhoto } from "@/features/apporteurs-reseau/supports/kit-reseaux-photo";
import { KIT_RESEAUX as T } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import type { KitPersonne } from "@/features/apporteurs-reseau/supports/reseaux";

import { lienApercuKit, lienDocument, type ContexteEspace } from "./contexte";
import { CadreApercu } from "./CadreApercu";
import { LienInerte } from "./LienInerte";

type Reseau = KitPersonne["reseaux"][number];
type Visuel = Reseau["visuels"][number];

/** Les seuls réseaux montrés (décision de Will) : Facebook, Instagram, LinkedIn, TikTok. */
export const RESEAUX_MONTRES = ["facebook", "instagram", "linkedin", "tiktok"] as const;

export const BOUTON_TELECHARGER =
  "bg-terracotta-deep inline-flex min-h-[48px] items-center justify-center rounded-xl px-5 text-[18px] font-bold text-white";

/** Les réseaux du kit qu'on montre, dans l'ordre du kit. */
export function reseauxMontres(kit: KitPersonne): Reseau[] {
  return kit.reseaux.filter((r) => (RESEAUX_MONTRES as readonly string[]).includes(r.cle));
}

/** La bannière du réseau (sinon sa publication à épingler) et sa photo de profil. */
export function visuelsPrincipaux(r: Reseau): { principal: Visuel | null; profil: Visuel | null } {
  const principal =
    r.visuels.find((v) => v.id === "couverture" || v.id === "banniere") ??
    r.visuels.find((v) => v.id === "publication-epinglee") ??
    null;
  return { principal, profil: r.visuels.find((v) => v.id === "photo-profil") ?? null };
}

function UnVisuel({
  ctx,
  kit,
  reseau,
  v,
  rond = false,
  afficher,
  echecAvantChargement,
}: {
  ctx: ContexteEspace;
  kit: KitPersonne;
  reseau: Reseau;
  v: Visuel;
  rond?: boolean;
  afficher: (texte: string) => string;
  echecAvantChargement?: boolean | undefined;
}): React.JSX.Element {
  const sansPhoto =
    visuelExigePhoto(v.gabarit) && !kit.personne.sansPage && !kit.personne.jetonPhoto;
  const couleurs = ctx.mode === "apporteur" && ctx.couleurs ? `?couleurs=${ctx.couleurs}` : "";
  const telechargement = lienDocument(
    ctx,
    `/supports/kit-reseaux/${reseau.cle}/${v.id}/png${couleurs}`,
  );
  const d = dimensionsApercu(v.largeur, v.hauteur);
  const vertical = v.hauteur > v.largeur;
  return (
    <figure className="flex min-w-0 flex-col gap-3" data-visuel={v.id}>
      {sansPhoto ? (
        <p className="text-[18px]" data-sans-photo="">
          {T.photoRequise}
        </p>
      ) : (
        <CadreApercu
          src={lienApercuKit(ctx, reseau.cle, v.id)}
          alt={`${v.libelle} — ${reseau.nom}`}
          largeur={rond ? 160 : d.largeur}
          hauteur={rond ? 160 : d.hauteur}
          idVisuel={v.id}
          rond={rond}
          texte={T.apercuPrepare}
          texteErreur={T.apercuIndisponible}
          echecAvantChargement={echecAvantChargement}
          classe={
            rond
              ? "border-paper block h-[160px] w-[160px] max-w-full rounded-full border-4 shadow-md"
              : vertical
                ? "border-border block w-[180px] max-w-full rounded-lg border"
                : "border-border block w-full max-w-full rounded-lg border"
          }
        />
      )}
      <figcaption className="text-[18px] font-bold">
        {afficher(v.libelle)}
        <span className="text-fg-soft block font-normal">{`${v.largeur} × ${v.hauteur} px`}</span>
      </figcaption>
      {telechargement && !sansPhoto ? (
        <a
          href={lienTelechargement(telechargement)}
          className={`${BOUTON_TELECHARGER} self-start`}
          data-telecharger-visuel={v.id}
        >
          {T.telecharger}
        </a>
      ) : telechargement ? null : (
        <p className="text-[18px] font-bold">
          <LienInerte texte={T.telecharger} />
        </p>
      )}
    </figure>
  );
}

/**
 * Les visuels, réseau par réseau. `tous` : tous les visuels du réseau (écran « Mon kit réseaux ») ; sinon la
 * bannière (ou publication) et la photo de profil (« Mes supports »).
 */
export function VisuelsReseaux({
  ctx,
  kit,
  tous = false,
  afficher = (s) => s,
  echecAvantChargement,
}: {
  ctx: ContexteEspace;
  kit: KitPersonne;
  tous?: boolean;
  /** Mise en forme des légendes (nouvel espace : espaces insécables). */
  afficher?: (texte: string) => string;
  echecAvantChargement?: boolean | undefined;
}): React.JSX.Element {
  return (
    <div className="mt-4 grid gap-6" data-visuels-reseaux="">
      {reseauxMontres(kit).map((r) => {
        const { principal, profil } = visuelsPrincipaux(r);
        const autres = tous
          ? r.visuels.filter((v) => v.id !== principal?.id && v.id !== profil?.id)
          : [];
        return (
          <section
            key={r.cle}
            className="bg-paper border-border min-w-0 rounded-2xl border p-4 sm:p-5"
            aria-labelledby={`visuels-${r.cle}`}
            data-reseau={r.cle}
          >
            <h3 id={`visuels-${r.cle}`} className="font-serif text-[24px] leading-snug font-medium">
              {r.nom}
            </h3>
            <div className="mt-3 grid gap-5 min-[700px]:grid-cols-[minmax(0,1fr)_auto]">
              {principal ? (
                <UnVisuel
                  echecAvantChargement={echecAvantChargement}
                  afficher={afficher}
                  ctx={ctx}
                  kit={kit}
                  reseau={r}
                  v={principal}
                />
              ) : null}
              {profil ? (
                <UnVisuel
                  echecAvantChargement={echecAvantChargement}
                  afficher={afficher}
                  ctx={ctx}
                  kit={kit}
                  reseau={r}
                  v={profil}
                  rond
                />
              ) : null}
            </div>
            {autres.length > 0 ? (
              <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] gap-5">
                {autres.map((v) => (
                  <UnVisuel
                    echecAvantChargement={echecAvantChargement}
                    afficher={afficher}
                    key={v.id}
                    ctx={ctx}
                    kit={kit}
                    reseau={r}
                    v={v}
                  />
                ))}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
