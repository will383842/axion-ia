import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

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

/** `m:ss` ou `h:mm:ss` pour un moment clé. */
export function horodatage(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export function AppelFinal2027({ depuis }: { depuis: string }) {
  return (
    <Section fond="mocha" etiquette="t-appel">
      <Titre niveau={2} texte={{ avant: "Parlons de votre ", accent: "projet" }} id="t-appel" />
      <p>Un échange, en visio ou par téléphone, gratuit et sans engagement.</p>
      <BoutonAppel depuis={depuis} />
    </Section>
  );
}
