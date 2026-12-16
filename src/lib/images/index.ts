/**
 * Système d'images publiques unique d'Axion-IA.com (lot 0 : module, tests et planche de contact ;
 * aucune route ne l'appelle encore).
 *
 *   rendreImage(role, donnees, format?)  → Response PNG (runtime `nodejs` obligatoire)
 *   urlImage(role, donnees)              → URL signée (relative)
 *   altImage(role, donnees)              → texte alternatif
 *
 * ⚠️ Serveur seulement (fs, sharp, crypto) : jamais importé par un fichier `"use client"`
 * (`__tests__/bundle.spec.ts`). ⚠️ Aucun import de `@/env`, `@/lib/brand`, `@/lib/site-url`.
 */
import type { ReactElement } from "react";
import { ImageResponse } from "next/og";

import { borner, type TypeMime } from "./borne";
import { NOM_MARQUE } from "./charte";
import { enTetesCache } from "./cache";
import { geometrie, type Geometrie, type NomFormat } from "./formats";
import { chargerLogo } from "./logo";
import { chargerPhoto } from "./photos";
import { chargerPolices } from "./polices";
import { SCHEMAS, type DonneesEntree, type DonneesRole, type Role } from "./regles";
import { GABARITS } from "./roles";
import type { Contexte, Gabarit } from "./roles/commun";

export { urlImage, lireUrlImage, CHEMIN_IMAGES } from "./url";
export { IMAGES_VERSION, enTetesCache } from "./cache";
export { OCTETS_MAX } from "./borne";
export { ROLES, type Role, type DonneesEntree } from "./regles";
export { FORMATS, type NomFormat } from "./formats";

export const ALT_NEUTRE = `${NOM_MARQUE}, start-up française de transformation des entreprises par l'IA.`;

interface Resolu<R extends Role> {
  role: R;
  donnees: DonneesRole<R>;
}

/** Valide les données ; si elles ne passent pas les règles, retombe sur la carte « marque » neutre. */
function resoudre(role: Role, donnees: unknown): Resolu<Role> {
  const essai = SCHEMAS[role].safeParse(donnees ?? {});
  if (essai.success) return { role, donnees: essai.data };
  return { role: "marque", donnees: SCHEMAS.marque.parse({}) };
}

/** Arbre React d'une image (avant rastérisation) : sert au rendu et aux tests. */
export async function construireArbre(
  role: Role,
  donnees: unknown,
  format: NomFormat = "partage",
): Promise<{ arbre: ReactElement; geo: Geometrie; role: Role; alt: string }> {
  const r = resoudre(role, donnees);
  const gabarit = GABARITS[r.role] as unknown as Gabarit<Role>;
  const geo = geometrie(format);
  const chemins = gabarit.photos(r.donnees as never);
  const [logoSrc, ...images] = await Promise.all([
    chargerLogo("couleur"),
    ...chemins.map((c) => chargerPhoto(c)),
  ]);
  const photos = Object.fromEntries(chemins.map((c, i) => [c, images[i]!]));
  const ctx: Contexte = { geo, logoSrc: logoSrc!, photos };
  return {
    arbre: gabarit.arbre(r.donnees as never, ctx),
    geo,
    role: r.role,
    alt: gabarit.alt(r.donnees as never),
  };
}

interface Rendu {
  octets: Buffer;
  typeMime: TypeMime;
  /** Rôle réellement rendu (« marque » si les données ont été refusées). */
  rendu: Role;
}

/**
 * Mémoire des derniers rendus (même rôle, mêmes données, même format → mêmes octets). Les routes
 * publiques ne servent qu'un ensemble fermé de cartes (rôle et titre résolus côté serveur) et
 * Cloudflare ne garde pas ces réponses sans extension : sans cette mémoire, chaque aperçu demandé
 * par un réseau social, et chaque paramètre de requête ajouté, relançait Satori puis sharp sur le
 * VPS. Bornée à `RENDUS_MAX` entrées (≈ 130 Ko chacune) ; les rendus en vol sont partagés.
 */
const RENDUS_MAX = 64;
// Liste ordonnée (plus ancien en tête), pas une Map : le cliquet RGPD 39-5 compte les `.delete(`.
let rendus: Array<readonly [string, Promise<Rendu>]> = [];

function rendreMemorise(role: Role, donnees: unknown, format: NomFormat): Promise<Rendu> {
  const cle = JSON.stringify([role, format, donnees ?? {}]);
  const connu = rendus.find(([k]) => k === cle);
  if (connu) {
    rendus = [...rendus.filter(([k]) => k !== cle), connu];
    return connu[1];
  }
  const promesse = (async (): Promise<Rendu> => {
    const [{ arbre, geo, role: rendu }, polices] = await Promise.all([
      construireArbre(role, donnees, format),
      chargerPolices(),
    ]);
    const brut = await new ImageResponse(arbre, {
      width: geo.l,
      height: geo.h,
      fonts: polices.map((p) => ({ name: p.name, data: p.data, weight: p.weight, style: p.style })),
    }).arrayBuffer();
    const { octets, typeMime } = await borner(Buffer.from(brut));
    return { octets, typeMime, rendu };
  })();
  promesse.catch(() => {
    rendus = rendus.filter(([k]) => k !== cle);
  });
  rendus = [...rendus, [cle, promesse] as const].slice(-RENDUS_MAX);
  return promesse;
}

/** Nombre de rendus gardés en mémoire (tests : la mémoire reste bornée). */
export const tailleMemoireRendus = (): number => rendus.length;
export { RENDUS_MAX };

export interface OptionsRendu {
  /** URL versionnée (`v=` courant) : cache d'un an, immuable. */
  versionnee?: boolean | undefined;
  /**
   * Vrai si la carte demandée a été remplacée par la carte « marque » neutre (signature fausse,
   * clé absente…) : jamais de cache immuable, la même URL doit pouvoir se réparer.
   */
  repli?: boolean | undefined;
}

/**
 * Rend l'image d'un rôle (PNG, ou JPEG si le PNG dépasse 300 Ko). Données invalides ou interdites :
 * carte « marque » neutre, sans cache immuable.
 */
export async function rendreImage<R extends Role>(
  role: R,
  donnees: DonneesEntree<R>,
  format: NomFormat = "partage",
  options: OptionsRendu = {},
): Promise<Response> {
  const { octets, typeMime, rendu } = await rendreMemorise(role, donnees, format);
  const repli = (options.repli ?? false) || rendu !== role;
  return new Response(new Uint8Array(octets), {
    status: 200,
    headers: {
      "Content-Type": typeMime,
      ...enTetesCache((options.versionnee ?? false) && !repli),
    },
  });
}

/** Texte alternatif d'une image (toujours « Axion-IA.com », jamais « Axion-IA.com » seul). */
export function altImage<R extends Role>(role: R, donnees: DonneesEntree<R>): string {
  const essai = SCHEMAS[role].safeParse(donnees ?? {});
  if (!essai.success) return ALT_NEUTRE;
  const gabarit = GABARITS[role] as unknown as Gabarit<Role>;
  return gabarit.alt(essai.data as never);
}
