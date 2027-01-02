import { MENTION_SANS_LICENCE_IA } from "../hub-contenu";
import { insecables } from "@/lib/galerie/typographie";
import Link from "next/link";
import { AFFICHES_IA_OUVERTE, CHEMIN_AFFICHES } from "@/content/affiches";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq, type QuestionFaq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { RelanceImages } from "@/components/galerie/RelanceImages";
import { Feuilles2027, FinNuit2027, Icone2027 } from "@/components/pages-2027/ressources/commun";
import { Heros2027, dateLongue } from "@/app/[locale]/actualites/_v2027/commun";
import {
  FIN_GALERIE_2027,
  LICENCE_2027,
  PASTILLE_GALERIE_2027,
  PASTILLE_LOGOS_2027,
  SCENE_ALT_2027,
  SCENE_GALERIE_2027,
} from "./contenu-2027";
import { GrilleImages2027, Scene, type ImageGalerie } from "./commun";

export interface LienGalerie {
  nom: string;
  href: string;
  /** Pastille de la rubrique ou de la vue en cours. */
  courant?: boolean;
}

export interface RegionGalerie {
  nom: string;
  href: string;
  villes: ReadonlyArray<LienGalerie>;
  /** Vignette de la région : l'image déclarée dans le JSON-LD de la page est donc aussi affichée. */
  vignette?: ImageGalerie;
}

export interface PaginationGalerie {
  page: number;
  derniere: number;
  /** Adresse (sans préfixe de langue ajouté ici : déjà complète) de la page `n`. */
  href: (n: number) => string;
}

export interface PropsGalerie2027 {
  /** Titre de la page (un mot d'accent possible). */
  h1: TexteAccent;
  /** « En bref » : première phrase citable. */
  bref: string;
  /** Pastille du héros (texte court). */
  pastille?: string;
  /** Nombre d'images annoncé, sous licence CC BY 4.0 sauf logos et images réservées. */
  nbImages: number;
  /** Fil d'Ariane (dernier = page courante). Les adresses portent déjà la requête de la vue. */
  fil: ReadonlyArray<{ nom: string; href: string }>;
  rubriques: ReadonlyArray<LienGalerie>;
  images: ReadonlyArray<ImageGalerie>;
  /** Parcours par thème de la mise en place (hub nu). */
  themes?: ReadonlyArray<LienGalerie>;
  /** Villes rangées par région (hub nu). */
  regions?: ReadonlyArray<RegionGalerie>;
  introVilles?: string | undefined;
  pagination?: PaginationGalerie;
  faq: ReadonlyArray<QuestionFaq> | null;
  /** Offres liées, la plus proche de la rubrique en tête. */
  offres: ReadonlyArray<{ nom: string; href: string; texte: string }>;
  /** Mention de la rubrique des logos (tous droits réservés) : remplace tout texte « CC BY » du cadre. */
  mention?: string;
  /** Nœuds JSON-LD de la page (graphe de l'ancienne page, sans BreadcrumbList ni FAQPage). */
  graphe: ReadonlyArray<Record<string, unknown>>;
  /** Mise à jour la plus récente des images montrées. */
  maj?: Date | null;
}

/** Hub de la galerie v2027 (hub nu et vues filtrées) : le corps seul, les données viennent de la page. */
export function CorpsGalerie2027(p: PropsGalerie2027) {
  const aParties = p.themes && p.themes.length > 0;
  return (
    <CadrePage2027 cle="galerie">
      <Feuilles2027 />
      {/* Police de repli du héros : mêmes lignes avant et après l'arrivée de Manrope (CLS). */}
      <FeuillePage2027 cle="galerie-repli" />
      <RelanceImages />
      <JsonLd graphe={p.graphe} />
      <Heros2027
        fond="ivoire"
        fil={p.fil}
        retour={{ nom: "Accueil", href: "" }}
        // « : » jamais en tête de ligne (règle des fiches) : sinon Manrope et son repli coupaient différemment.
        titre={typeof p.h1 === "string" ? insecables(p.h1) : p.h1}
        bref={insecables(p.bref)}
        bas={
          <p className="ac-pastille">
            {p.pastille ?? (p.mention ? PASTILLE_LOGOS_2027 : PASTILLE_GALERIE_2027)}
          </p>
        }
        maj={
          p.maj ? (
            <>
              Mis à jour le{" "}
              <time dateTime={p.maj.toISOString().slice(0, 10)}>{dateLongue(p.maj)}</time>
            </>
          ) : undefined
        }
        droite={<Scene src={SCENE_GALERIE_2027} alt={SCENE_ALT_2027} prioritaire />}
      />

      <Section fond="sable" id="images" etiquette="t-images">
        <Titre niveau={2} texte={{ avant: "Les ", accent: "images" }} id="t-images" />
        <p className="ac-chapo">
          {p.mention ??
            `${p.nbImages} image${p.nbImages > 1 ? "s" : ""}. Licence CC BY 4.0, hors logos et images réservées. ${MENTION_SANS_LICENCE_IA}`}
        </p>
        <nav aria-label="Filtrer par rubrique">
          <ul className="gg-chips">
            <li>
              <Link
                className="gg-chip"
                href="/fr/galerie"
                prefetch={false}
                {...(!p.rubriques.some((r) => r.courant) && !p.pagination
                  ? { "aria-current": "page" }
                  : {})}
              >
                Toutes
              </Link>
            </li>
            {p.rubriques.map((r) => (
              <li key={r.href}>
                <Link
                  className="gg-chip"
                  href={r.href}
                  prefetch={false}
                  {...(r.courant ? { "aria-current": "page" } : {})}
                >
                  {r.nom}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {p.images.length > 0 ? (
          <GrilleImages2027 images={p.images} prioritaire={false} badge={!p.mention} />
        ) : (
          <p>Aucune image pour cette sélection : parcourez les rubriques ci-dessus.</p>
        )}
        {p.pagination && p.pagination.derniere > 1 ? (
          <>
            {p.pagination.page > 1 ? (
              <link rel="prev" href={p.pagination.href(p.pagination.page - 1)} />
            ) : null}
            {p.pagination.page < p.pagination.derniere ? (
              <link rel="next" href={p.pagination.href(p.pagination.page + 1)} />
            ) : null}
            <nav aria-label="Pagination" className="gg-pages">
              {p.pagination.page > 1 ? (
                <Link rel="prev" href={p.pagination.href(p.pagination.page - 1)} prefetch={false}>
                  Précédent
                </Link>
              ) : null}
              {Array.from({ length: p.pagination.derniere }, (_, i) => i + 1).map((n) => (
                <Link
                  key={n}
                  href={p.pagination!.href(n)}
                  prefetch={false}
                  {...(n === p.pagination!.page ? { "aria-current": "page" } : {})}
                >
                  {n}
                </Link>
              ))}
              {p.pagination.page < p.pagination.derniere ? (
                <Link rel="next" href={p.pagination.href(p.pagination.page + 1)} prefetch={false}>
                  Suivant
                </Link>
              ) : null}
            </nav>
          </>
        ) : null}
      </Section>

      {aParties && AFFICHES_IA_OUVERTE ? (
        <p className="p27-in">
          <Link className="gg-chip" href={`/fr${CHEMIN_AFFICHES}`} prefetch={false}>
            Nos affiches et flyers
          </Link>
        </p>
      ) : null}

      {aParties ? (
        <Section id="themes" etiquette="t-themes">
          <Titre
            niveau={2}
            texte={{ avant: "Mise en place : ", accent: "exemples par tâche" }}
            id="t-themes"
          />
          <ul className="gg-chips">
            {p.themes!.map((t) => (
              <li key={t.href}>
                <Link className="gg-chip" href={t.href} prefetch={false}>
                  {t.nom}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {p.regions && p.regions.length > 0 ? (
        <Section fond="sable" id="villes" etiquette="t-villes">
          <Titre
            niveau={2}
            texte={{ avant: "Nos villes, ", accent: "région par région" }}
            id="t-villes"
          />
          {p.introVilles ? <p className="ac-chapo">{p.introVilles}</p> : null}
          {p.regions.map((r) => (
            <div key={r.href}>
              <h3 className="gg-sous">
                <Link href={r.href} prefetch={false} className="ac-lien">
                  {r.nom}
                </Link>
              </h3>
              <ul className="gg-liste">
                {r.villes.map((v) => (
                  <li key={v.href}>
                    <Link href={v.href} prefetch={false}>
                      {v.nom}
                    </Link>
                  </li>
                ))}
              </ul>
              {r.vignette ? <GrilleImages2027 images={[r.vignette]} prioritaire={false} /> : null}
            </div>
          ))}
        </Section>
      ) : null}

      {/* Rubrique des logos : ces trois gestes valent pour la CC BY, jamais pour un logo. */}
      {p.mention ? null : (
        <Section id="licence" etiquette="t-licence">
          <Titre
            niveau={2}
            texte={{ avant: "Licence : ce que vous ", accent: "pouvez faire" }}
            id="t-licence"
          />
          <div className="gg-trois">
            {LICENCE_2027.map((l, i) => (
              <div key={l.titre}>
                <h3>
                  <Icone2027
                    nom={(["copie", "crayon", "modifier"] as const)[i] ?? "coche"}
                    classe="gg-ico"
                  />{" "}
                  {l.titre}
                </h3>
                <p>{l.texte}</p>
              </div>
            ))}
          </div>
        </Section>
      )}

      {p.faq && p.faq.length > 0 ? (
        <Section fond="sable" id="faq" etiquette="t-faq">
          <Titre niveau={2} texte={{ avant: "Questions sur les ", accent: "images" }} id="t-faq" />
          <Faq id="faq-galerie" questions={p.faq} />
        </Section>
      ) : null}

      <Section id="offres" etiquette="t-offres">
        <Titre niveau={2} texte={{ avant: "Pour aller ", accent: "plus loin" }} id="t-offres" />
        <ul className="gg-outils">
          {p.offres.map((o) => (
            <li key={o.href}>
              <article className="gg-outil">
                <div>
                  <h3>
                    <Link href={o.href} prefetch={false}>
                      {o.nom}
                    </Link>
                  </h3>
                  <p>{o.texte}</p>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </Section>

      <FinNuit2027 titre={FIN_GALERIE_2027} depuis="galerie" />
    </CadrePage2027>
  );
}
