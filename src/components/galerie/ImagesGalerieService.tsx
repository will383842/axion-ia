/**
 * Lot 7 (audit 22/12/2026) — « … en images » : quelques images de la galerie, juste avant l'appel final
 * d'une page de service v2027. Composant serveur, aucun JavaScript client.
 *
 * Une section du socle (bande, conteneur, titre avec un mot d'accent), un titre court, des images, rien d'autre :
 * le texte alternatif vient de la base. Rien du tout tant qu'aucune fiche indexable n'existe.
 *
 * CLS nul : la place de chaque image est réservée par son rapport largeur / hauteur (`--r`), avant son chargement.
 * Les images de la banque mêlent paysage et portrait : elles partagent une même hauteur, sans être rognées.
 * Téléphone et tablette : une bande qui défile au doigt (CSS seul) ; ordinateur : une seule rangée.
 * Feuille : `public/refonte/pages/images-service.css`, écrite seulement quand le bloc est rendu.
 */
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section, type FondSection } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import type { FicheService } from "@/server/image-bank/liens-croises";

/** Hauteurs de la bande, en px : les mêmes que dans `images-service.css`. */
const HAUTEUR_TELEPHONE = 230;
const HAUTEUR_TABLETTE = 280;

interface Props {
  readonly fiches: ReadonlyArray<FicheService>;
  readonly titre: TexteAccent;
  /** Fond de la bande : à choisir différent de la section qui précède. */
  readonly fond?: FondSection;
}

export function ImagesGalerieService({ fiches, titre, fond = "ivoire" }: Props) {
  if (fiches.length === 0) return null;
  const somme = fiches.reduce((total, f) => total + f.width / f.height, 0);
  return (
    <>
      <FeuillePage2027 cle="images-service" />
      <Section fond={fond} id="en-images" etiquette="t-en-images">
        <Titre niveau={2} id="t-en-images" large texte={titre} />
        <ul className="p27-gal">
          {fiches.map((f) => {
            const r = f.width / f.height;
            return (
              <li key={f.slug} style={{ "--r": r.toFixed(4) } as CSSProperties}>
                <Link href={`/fr/galerie/${f.slug}`} prefetch={false}>
                  <Image
                    src={f.src}
                    alt={f.alt}
                    width={f.width}
                    height={f.height}
                    loading="lazy"
                    sizes={`(min-width: 1024px) ${Math.ceil((r / somme) * 100)}vw, (min-width: 768px) ${Math.ceil(r * HAUTEUR_TABLETTE)}px, ${Math.ceil(r * HAUTEUR_TELEPHONE)}px`}
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>
    </>
  );
}
