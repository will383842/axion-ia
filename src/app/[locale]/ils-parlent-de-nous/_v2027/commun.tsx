import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import type { Passage } from "@/content/ils-parlent-de-nous";
import { secondesDe } from "./jsonld-2027";

export const Feuille2027 = () => <FeuillePage2027 cle="ils-parlent-de-nous" />;

export function dateLisible(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Espaces insécables à l'affichage d'un titre saisi à la main : jamais de « ? », « : » ou « » » seul en début de ligne.
 * Affichage seulement : le JSON-LD et le fil d'Ariane gardent le texte d'origine.
 */
export function typo(s: string): string {
  return s
    .replace(/ ([?!;])/g, "\u202f$1")
    .replace(/ ([:»])/g, "\u00a0$1")
    .replace(/« /g, "«\u00a0");
}

/** Date courte des cartes : « 12 janv. 2027 ». */
export function dateCourte(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Durée ISO 8601 → « 12 min 40 s », « 34 min », « 1 h 05 min » ; `null` si absente ou illisible. */
export function dureeLisible(duree?: string): string | null {
  const total = secondesDe(duree);
  if (!total) return null;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const deux = (n: number) => String(n).padStart(2, "0");
  if (h) return m ? `${h} h ${deux(m)} min` : `${h} h`;
  if (!m) return `${s} s`;
  return s ? `${m} min ${deux(s)} s` : `${m} min`;
}

/** Titre saisi à la main, dernier mot en accent (charte § 7 : un mot d'accent par titre). Un seul mot : pas d'accent. */
export function titreAccentue(titre: string): TexteAccent {
  const t = typo(titre.trim());
  const i = t.lastIndexOf(" ");
  return i < 0 ? t : { avant: t.slice(0, i + 1), accent: t.slice(i + 1) };
}

/** Vignette affichable : seulement une image de notre site. Celle d'un tiers appellerait la plateforme avant le clic. */
export const vignetteLocale = (vignette?: string): string | null =>
  vignette && /^\/(?!\/)/.test(vignette) ? vignette : null;

export const relSource = (p: Passage): string =>
  p.sponsorise ? "sponsored noopener noreferrer external" : "noopener noreferrer external";

/** `m:ss` ou `h:mm:ss` pour un moment clé. */
export function horodatage(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export function AppelFinal2027({ depuis }: { depuis: string }) {
  return (
    <Section fond="mocha" etiquette="t-appel" appelFinal>
      <Titre
        niveau={2}
        texte={{ avant: "Du temps rendu à vos équipes\u202f? ", accent: "Parlons-en." }}
        id="t-appel"
        large
      />
      <p>Un échange en visio ou par téléphone, gratuit et sans engagement.</p>
      <BoutonAppel depuis={depuis} />
    </Section>
  );
}
