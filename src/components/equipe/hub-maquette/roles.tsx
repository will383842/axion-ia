/**
 * Petits éléments communs du hub fidèle à la maquette validée (décision de Will du 08/12/2026) :
 * rôle d'une catégorie (forme + couleur), marques et pictogrammes du sprite, portrait d'une personne.
 * Composants serveur, aucun JavaScript.
 */
import type { Categorie, FichePublique } from "@/lib/equipe";
import type { IconePrestation } from "@/components/nav/prestations-nav";
import { contenuSymbole } from "./Sprite";

export type RoleCle = "spec" | "dev" | "rel" | "part" | "dir";

/** Catégorie du code → rôle de la maquette (forme et couleur du rôle). */
export const ROLE_DE: Readonly<Record<Categorie, RoleCle>> = {
  "specialiste-ia": "spec",
  developpeur: "dev",
  apporteur: "rel",
  partenaire: "part",
  direction: "dir",
};

export const ROLES_ORDRE: ReadonlyArray<RoleCle> = ["spec", "dev", "rel", "part", "dir"];

export function Marque({
  role,
  className = "",
  enLigne = false,
}: {
  role: RoleCle;
  className?: string;
  /** Dessine la forme dans le SVG lui-même : aucune dépendance au sprite de la page (cartes posées hors du hub). */
  enLigne?: boolean;
}) {
  if (enLigne) {
    return (
      <svg
        className={`mk ${className}`.trim()}
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
        dangerouslySetInnerHTML={{ __html: contenuSymbole(`m-${role}`) }}
      />
    );
  }
  return (
    <svg
      className={`mk ${className}`.trim()}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <use href={`#hm-m-${role}`} />
    </svg>
  );
}

export function Fleche() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <use href="#hm-fleche" />
    </svg>
  );
}

export function Picto({ id, className = "ico" }: { id: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <use href={`#hm-${id}`} />
    </svg>
  );
}

export const PICTO_PRESTATION: Readonly<Record<IconePrestation, string>> = {
  audit: "ico-jour",
  formations: "ico-form",
  implementation: "ico-integ",
  coaching: "ico-coach",
  web: "ico-integ",
};

/** Silhouette anonyme (sans nom ni visage) quand la personne n'a pas de photo consentie. */
export function silhouetteDe(accord: FichePublique["accord"], rang: number): string {
  const liste = accord === "f" ? ["f1", "f2", "f3"] : ["m1", "m2", "m3"];
  return liste[rang % liste.length] as string;
}

/** Photo à montrer : seulement avec un consentement daté (même règle que `PortraitCollaborateur`). */
export function photoConsentie(f: Pick<FichePublique, "photo">) {
  const p = f.photo;
  return p?.src && !Number.isNaN(Date.parse(p.consentementLe ?? "")) ? p : null;
}

/** Contenu d'une arche ou d'une pastille : la photo si elle existe, sinon la silhouette. */
export function Visage({
  fiche,
  rang,
  carre = false,
  alignement = "xMidYMax",
  alt = "",
  enLigne = false,
}: {
  /** Silhouette dessinée dans le SVG lui-même (sans sprite sur la page). */
  enLigne?: boolean;
  fiche: Pick<FichePublique, "photo" | "accord">;
  rang: number;
  carre?: boolean;
  alignement?: "xMidYMax" | "xMidYMid";
  /** Texte alternatif du grand portrait ; vide pour une pastille décorative. */
  alt?: string;
}) {
  const photo = photoConsentie(fiche);
  const v = photo?.variantes;
  if (photo && v) {
    const png = carre ? v.carre256 : photo.src;
    return (
      <picture>
        <source type="image/avif" srcSet={carre ? v.carre256Avif : v.avif} />
        <source type="image/webp" srcSet={carre ? v.carre256 : v.webp} />
        <img
          src={png}
          width={carre ? 256 : photo.largeur}
          height={carre ? 256 : photo.hauteur}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="photo"
        />
      </picture>
    );
  }
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element -- route de photo servie par nos routes
    return <img src={photo.src} alt={alt} loading="lazy" decoding="async" className="photo" />;
  }
  return (
    <svg
      className="sil"
      viewBox="0 0 200 250"
      preserveAspectRatio={`${alignement} slice`}
      aria-hidden="true"
      focusable="false"
      {...(enLigne
        ? { dangerouslySetInnerHTML: { __html: contenuSymbole(silhouetteDe(fiche.accord, rang)) } }
        : {})}
    >
      {enLigne ? undefined : <use href={`#hm-${silhouetteDe(fiche.accord, rang)}`} />}
    </svg>
  );
}

/** Découpe un titre autour d'un mot mis en italique souligné : « L'équipe d'Axion-IA.com » + « équipe ». */
export function decouperTitre(titre: string, mot: string): [string, string, string] | null {
  const i = titre.toLowerCase().indexOf(mot.toLowerCase());
  if (i < 0 || mot.trim() === "") return null;
  return [titre.slice(0, i), titre.slice(i, i + mot.length), titre.slice(i + mot.length)];
}
