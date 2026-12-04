/**
 * Bloc « Infographies » d'une page (lot S-3, plan § 3.1) — COMPOSANT SERVEUR, aucun JavaScript client.
 *
 * Lit les images d'épingle reçues pour le chemin (`lireInfographiesDeLaPage`, en cache, ISR) et rend,
 * pour chacune : `<figure data-epingle>` + `<img>` natif différé au ratio réservé, légende et crédit
 * selon la source, texte de l'infographie en HTML, JSON-LD `ImageObject`.
 *
 * ⛔ Ne rend RIEN — pas même le titre — quand il n'y a aucune image, quand l'interrupteur est
 * éteint, quand la base est le bouchon du build, ou en cas d'erreur de lecture : une page sans image
 * est strictement identique à ce qu'elle était avant ce lot.
 *
 * ⛔ Placé en bas de page, sous la ligne de flottaison : jamais de chargement prioritaire, jamais
 * `next/image` (les variantes sont déjà produites par le pipeline d'import de la banque d'images).
 */
import type { ReactNode } from "react";
import { Container } from "@/components/layout/Container";
import { JsonLd } from "@/components/marketing/JsonLd";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import {
  ANCRE_LICENCE_IMAGES,
  CHEMIN_LICENCE_IMAGES,
  URL_LICENCE_CC_BY_4,
} from "@/lib/licence-images";
import { buildEpingleImageObject } from "@/lib/seo/epingle-image";
import type { InfographieAffichee } from "@/server/epingles/affichage";
import { lireInfographiesDeLaPage } from "@/server/epingles/lecture-page";

interface Props {
  /** Chemin FR de la page, tel que déclaré dans `ROUTES_AVEC_INFOGRAPHIES` (ex. `/fr/secteurs/btp_immobilier`). */
  chemin: string;
  /** Les infographies sont en français : toute autre langue ne rend rien. */
  locale?: string;
}

const LIEN = "underline underline-offset-2 hover:text-fg";
const REL = "noopener noreferrer";

function Credit({ i }: { i: InfographieAffichee }): ReactNode {
  const societe = IDENTITE_LEGALE.legalName;
  if (i.licence === "unsplash") {
    return (
      <>
        Photo :{" "}
        {i.urlPhotographe ? (
          <a href={i.urlPhotographe} rel={REL} className={LIEN}>
            {i.photographe}
          </a>
        ) : (
          i.photographe
        )}{" "}
        /{" "}
        <a href={i.urlPhoto ?? "https://unsplash.com"} rel={REL} className={LIEN}>
          Unsplash
        </a>{" "}
        · mise en page {societe}
      </>
    );
  }
  if (i.licence === "all-rights-reserved") {
    return (
      <>
        {societe}, tous droits réservés (
        <a href={`${CHEMIN_LICENCE_IMAGES}#${ANCRE_LICENCE_IMAGES}`} className={LIEN}>
          licence des images
        </a>
        )
      </>
    );
  }
  return (
    <>
      Infographie {societe}, licence{" "}
      <a href={URL_LICENCE_CC_BY_4} rel={REL} className={LIEN}>
        CC BY 4.0
      </a>
    </>
  );
}

function blocsDeTexte(texte: string): string[] {
  return texte
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
}

export async function InfographiesDeLaPage({ chemin, locale = "fr" }: Props): Promise<ReactNode> {
  if (locale !== "fr") return null;
  const images = await lireInfographiesDeLaPage(chemin);
  if (images.length === 0) return null;

  return (
    <section aria-labelledby="infographies-titre" className="border-border border-t py-12 sm:py-16">
      <Container>
        <h2 id="infographies-titre" className="text-fg text-2xl font-semibold tracking-tight">
          Infographies
        </h2>
        <div className="mt-8 grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((i) => (
            <div key={`${i.visuelId}#${i.index}`} className="flex flex-col gap-4">
              <figure data-epingle={i.marqueur} className="m-0 max-w-[480px]">
                {/* eslint-disable-next-line @next/next/no-img-element -- variantes déjà produites par la banque d'images, ratio réservé (CLS 0) */}
                <img
                  src={i.src}
                  srcSet={i.srcSet}
                  sizes="(max-width: 768px) 100vw, 480px"
                  width={i.largeur}
                  height={i.hauteur}
                  style={{ height: "auto" }}
                  loading="lazy"
                  decoding="async"
                  alt={i.texteAlt}
                  className="border-border w-full rounded-lg border"
                />
                <figcaption className="text-fg-soft mt-3 text-sm leading-relaxed">
                  {i.legende} · <Credit i={i} />
                </figcaption>
              </figure>
              {i.texteInfographie ? (
                <div className="texte-infographie text-fg-soft max-w-[480px] space-y-3 text-sm leading-relaxed">
                  {blocsDeTexte(i.texteInfographie).map((b, n) => (
                    <p key={n} className="whitespace-pre-line">
                      {b}
                    </p>
                  ))}
                </div>
              ) : null}
              <JsonLd data={buildEpingleImageObject(i)} />
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
