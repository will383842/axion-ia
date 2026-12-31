import { inversionInsecable } from "@/components/typo/inversion-insecable";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import Link from "next/link";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { buildBreadcrumbJsonLd } from "@/lib/seo";
import {
  CreditCarte,
  ImagePhoto,
  dateCourte,
  hrefArticle,
  jourIso,
  libelleRubrique,
  teinteDe,
  type CarteArticle2027,
} from "./commun";
import { dessinDe, dessinsSansVoisins } from "./dessins-voisins";
import { SPRITE_BLOG } from "./sprite";

/** Chemin des illustrations éditoriales de la maquette 28 (sans logo ni texte). */
const DOSSIER = "/refonte/pages/blog";

export type Scene =
  | "appel_offres"
  | "audit"
  | "coaching"
  | "conformite"
  | "formation"
  | "implementation"
  | "tpe"
  | "web";

const SCENE_PAR_RUBRIQUE: Readonly<Record<string, Scene>> = {
  "blog-audits-ia": "audit",
  "blog-formations-ia": "formation",
  "blog-implementations-ia": "implementation",
  "blog-coaching-1-to-1": "coaching",
  "blog-sites-web-augmentes": "web",
};

/** Choix éditorial de l'illustration pour les articles de la maquette (slugs réels) ; sinon la scène de la rubrique. */
const SCENE_PAR_ARTICLE: Readonly<Record<string, Scene>> = {
  "repondre-appel-offres-avec-ia": "appel_offres",
  "audit-conformite-ai-act-france-2026": "conformite",
  "ia-moins-de-10-salaries": "tpe",
  "heures-gagnees-ia-pme": "implementation",
  "comparatif-formation-claude-anthropic-equipe-france": "audit",
  "utiliser-ia-recrutement-formation-rh": "coaching",
  "formation-ia-dirigeants-gains-decisionnels": "tpe",
  "utiliser-ia-automatiser-comptabilite-pme-chatenay-malabry": "conformite",
  "atelier-rag-chatbot-documentation-interne-villeneuve-saint-georges": "audit",
  "formation-agents-ia-autonomes-developpeurs": "web",
  "securite-informatique-avant-ia": "audit",
  "formation-prompt-engineering-equipes-pme": "formation",
  "coaching-ia-dirigeant-btp-construction": "coaching",
  "creation-site-web-ia-grenoble-faq": "web",
};

const ALT_SCENE: Readonly<Record<Scene, string>> = {
  appel_offres:
    "Illustration : des documents, un classeur validé par une coche et un stylo sur un bureau, pour la préparation d’un dossier d’appel d’offres",
  audit: "Illustration : des documents annotés et une loupe, pour l’audit de l’IA en entreprise",
  coaching: "Illustration : deux personnes qui échangent, pour le coaching à l’IA",
  conformite: "Illustration : une balance et un document validé, pour la conformité",
  formation: "Illustration : une salle de formation avec un tableau, pour la formation à l’IA",
  implementation:
    "Illustration : des engrenages reliés à des outils, pour la mise en place de l’IA",
  tpe: "Illustration : une petite boutique et son équipe, pour l’IA dans une petite structure",
  web: "Illustration : une page web et son assistant, pour les sites web appuyés sur l’IA",
};

export function sceneDe(
  slug: string | null | undefined,
  categorySlug: string | null | undefined,
): Scene {
  if (slug) return dessinDe(slug, categorySlug ?? null, SCENE_PAR_ARTICLE[slug]);
  return (categorySlug ? SCENE_PAR_RUBRIQUE[categorySlug] : undefined) ?? "implementation";
}

export function altScene(scene: Scene): string {
  return ALT_SCENE[scene];
}

export function SpriteBlog() {
  return <div aria-hidden="true" dangerouslySetInnerHTML={{ __html: SPRITE_BLOG }} />;
}

export function Ico({ id, classe }: { id: string; classe?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" {...(classe ? { className: classe } : {})}>
      <use href={`#bg-${id}`} />
    </svg>
  );
}

export function ImgScene({
  scene,
  priorite = false,
  alt = "",
}: {
  scene: Scene;
  priorite?: boolean;
  alt?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- illustration SVG statique, dimensions fixes (CLS = 0)
    <img
      className="b-ph"
      src={`${DOSSIER}/scene-${scene}.svg`}
      width={1200}
      height={675}
      alt={alt}
      decoding="async"
      {...(priorite ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
    />
  );
}

/** Fil d'Ariane de la maquette (+ BreadcrumbList). `href` sans préfixe de langue. */
export function FilB({
  items,
  sansJsonLd = false,
}: {
  items: ReadonlyArray<{ nom: string; href: string }>;
  /** Aperçu de la console : le fil s'affiche, aucun BreadcrumbList n'est émis. */
  sansJsonLd?: boolean;
}) {
  const dernier = items.length - 1;
  return (
    <>
      <nav className="m-clip" aria-label="Fil d’Ariane">
        <ol className="b-fil">
          {items.map((it, i) => (
            <li key={it.href}>
              {i === dernier ? (
                <span aria-current="page">{it.nom}</span>
              ) : (
                <Link href={`/fr${it.href === "/" ? "" : it.href}`} prefetch={false}>
                  {it.nom}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
      {sansJsonLd ? null : (
        <JsonLd
          graphe={[
            buildBreadcrumbJsonLd({
              locale: "fr",
              items: items.map((i) => ({ name: i.nom, href: i.href })),
            }),
          ]}
        />
      )}
    </>
  );
}

export function MetaB({ lecture, publieLe }: { lecture: string; publieLe: string }) {
  const j = jourIso(publieLe);
  return (
    <span className="b-meta">
      {lecture ? <span>{lecture}</span> : null}
      {lecture && j ? (
        <span className="b-pt" aria-hidden="true">
          ·
        </span>
      ) : null}
      {j ? <time dateTime={j}>{dateCourte(j)}</time> : null}
    </span>
  );
}

export function VisuelB({
  a,
  priorite = false,
  scene,
}: {
  a: CarteArticle2027;
  priorite?: boolean;
  scene?: Scene | null;
}) {
  if (a.photo) return <ImagePhoto photo={a.photo} priorite={priorite} classe="b-ph" />;
  return <ImgScene scene={scene ?? sceneDe(a.slug, a.categorySlug)} priorite={priorite} />;
}

export function CarteB({ a, scene }: { a: CarteArticle2027; scene?: Scene | null }) {
  const href = hrefArticle(a);
  return (
    <article className="b-card">
      <Link className="b-img" href={href} prefetch={false} tabIndex={-1} aria-hidden="true">
        <VisuelB a={a} scene={scene ?? null} />
      </Link>
      <div className="b-txt">
        <p className={`b-kick tt-${teinteDe(a.categorySlug)}`}>{libelleRubrique(a.categorySlug)}</p>
        <h3 className="b-ct">
          <Link href={href} prefetch={false}>
            {a.titre}
          </Link>
        </h3>
        {a.chapo ? <p className="b-chapo m-clip">{a.chapo}</p> : null}
        <MetaB lecture={a.lecture} publieLe={a.publieLe} />
        <CreditCarte a={a} />
      </div>
    </article>
  );
}

export function GrilleB({ articles }: { articles: ReadonlyArray<CarteArticle2027> }) {
  const scenes = dessinsSansVoisins(articles, SCENE_PAR_ARTICLE);
  return (
    <ul className="b-grille m-car">
      {articles.map((a, i) => (
        <li
          key={`${a.route ?? "blog"}/${a.slug}`}
          data-t={a.titre}
          data-d={jourIso(a.publieLe) ?? ""}
        >
          <CarteB a={a} scene={scenes[i] ?? null} />
        </li>
      ))}
    </ul>
  );
}

export function TitreB({
  avant,
  accent,
  apres = "",
  id,
}: {
  avant: string;
  accent: string;
  apres?: string;
  id: string;
}) {
  return (
    <h2 className="h2" id={id}>
      {avant}
      <em className="acc">{accent}</em>
      {apres}
    </h2>
  );
}

/** Dernier écran : fond encre, titre safran, bouton, scène de nuit (maquette), puis barre collante du téléphone. */
export function NuitB({ depuis, titre }: { depuis: string; titre: TexteAccent }) {
  return (
    <>
      <BandeauNuit
        titre={titre}
        appui="Un échange, en visio ou par téléphone, gratuit et sans engagement."
      >
        <BoutonAppel depuis={depuis} />
        <Link href="/fr/journee-ia" prefetch={false}>
          Voir la Journée IA
        </Link>
      </BandeauNuit>
      <div className="b-barre" id="b-barre">
        <BoutonAppel depuis={`${depuis}-barre`} classe="btn-p" fleche={<Ico id="i-arrow" />} />
      </div>
    </>
  );
}

export function QuestionsB({
  items,
  ancres = false,
}: {
  items: ReadonlyArray<{ q: string; r: string }>;
  /** Pose `id="faq-q-N"` sur chaque question (grille du gabarit Questions-réponses). */
  ancres?: boolean | undefined;
}) {
  return (
    <div className="b-faq">
      {items.map((x, i) => (
        <details
          key={x.q}
          {...(ancres ? { id: `faq-q-${i + 1}` } : {})}
          data-m
          className="b-q"
          open={i === 0 || undefined}
          data-first={i === 0 ? "" : undefined}
        >
          <summary data-faq-q>
            <span>{inversionInsecable(x.q)}</span>
          </summary>
          <div className="b-rep" data-faq-a>
            <p>{x.r}</p>
          </div>
        </details>
      ))}
    </div>
  );
}
