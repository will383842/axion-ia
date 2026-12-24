import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  LIBELLES_TYPES,
  ORDRE_TYPES,
  estVideo,
  type Passage,
  type TypePassage,
} from "@/content/ils-parlent-de-nous";
import { AppelFinal2027, Feuille2027, dateLisible, typo } from "./commun";
import { jsonLdHub2027 } from "./jsonld-2027";

const FAQ = [
  {
    q: "Qui parle d’Axion-IA.com ?",
    r: (passages: readonly Passage[]) => {
      if (!passages.length)
        return "Aucun passage à ce jour : la page se remplit avec les vrais passages, datés et reliés à leur source.";
      const noms = [...new Set(passages.map((p) => p.media))];
      return `${noms.join(", ")}. Chaque passage est daté et mène à sa source.`;
    },
  },
  {
    q: "Pouvez-vous reprendre un article en entier ?",
    r: () =>
      "Non. Nous citons quelques mots, résumons avec nos mots et renvoyons vers le média, qui reste propriétaire de son article.",
  },
  {
    q: "Une information est fausse ou un lien est cassé : que faire ?",
    r: () =>
      "Signalez-le depuis la page Corrections : nous corrigeons ou retirons la carte rapidement.",
  },
] as const;

const relLien = (p: Passage) =>
  p.sponsorise ? "sponsored noopener noreferrer external" : "noopener noreferrer external";

/** « Sans contrepartie » ne s'écrit pas au-dessus d'une carte qui dit « contenu sponsorisé ». */
const introDe = (t: TypePassage, liste: readonly Passage[]): string =>
  t === "sites" && liste.some((p) => p.sponsorise)
    ? "Mentions sur des sites et des blogs. Un contenu sponsorisé est signalé sur sa carte."
    : LIBELLES_TYPES[t].intro;

function Carte({ p }: { p: Passage }) {
  const fiche = (p.type === "videos" || p.type === "podcasts") && p.slug ? p.slug : null;
  const verbe =
    p.type === "videos" ? "Voir la vidéo" : p.type === "podcasts" ? "Écouter" : "Lire l’article";
  return (
    <article className="ip-card" aria-labelledby={p.id} id={`carte-${p.id}`}>
      {p.type === "presse" || p.type === "sites" ? (
        p.capture ? (
          <figure className="ip-cap">
            {/* eslint-disable-next-line @next/next/no-img-element -- capture validée à la main, dimensions réelles fournies */}
            <img
              src={p.capture.src}
              alt={p.capture.alt}
              width={p.capture.largeur}
              height={p.capture.hauteur}
              loading="lazy"
              decoding="async"
            />
          </figure>
        ) : null
      ) : estVideo(p) && p.vignette ? (
        <figure className="ip-cap ip-cap--vid">
          {/* eslint-disable-next-line @next/next/no-img-element -- vignette de la plateforme */}
          <img src={p.vignette} alt="" width={480} height={270} loading="lazy" decoding="async" />
        </figure>
      ) : null}
      <p className="ip-meta">
        <b>{p.media}</b> · <time dateTime={p.date}>{dateLisible(p.date)}</time>
        {p.auteur ? <span> · par {p.auteur}</span> : null}
        {p.sponsorise ? <span className="ip-spons"> · contenu sponsorisé</span> : null}
      </p>
      <Titre niveau={3} texte={typo(p.titre)} id={p.id} />
      {p.type === "presse" || p.type === "sites" ? (
        <blockquote className="ip-cit">«&nbsp;{p.citation}&nbsp;»</blockquote>
      ) : null}
      <p className="ip-res">{p.resume}</p>
      <p className="ip-ver">
        Vérifié le <time dateTime={p.verifieLe}>{dateLisible(p.verifieLe)}</time>
      </p>
      {fiche ? (
        <Link className="p27-btn" href={`/fr/ils-parlent-de-nous/${fiche}`} prefetch={false}>
          {estVideo(p) && p.momentsCles?.length ? "Voir la fiche : moments clés" : "Voir la fiche"}
        </Link>
      ) : (
        <a
          className="p27-btn"
          href={p.url}
          target="_blank"
          rel={relLien(p)}
          aria-label={`${verbe} chez ${p.media} (nouvel onglet)`}
        >
          {verbe}
        </a>
      )}
    </article>
  );
}

/** Visuel du premier écran : deux bulles de parole. Décoratif, chaque forme prend un jeton. */
function Bulles() {
  return (
    <svg className="ip-bulles" viewBox="0 0 320 220" aria-hidden="true" focusable="false">
      <path
        className="ip-b1"
        d="M34 10h168a26 26 0 0 1 26 26v70a26 26 0 0 1-26 26H92l-36 32v-32H34A26 26 0 0 1 8 106V36a26 26 0 0 1 26-26Z"
      />
      <path className="ip-b1t" d="M44 48h148M44 72h148M44 96h92" />
      <path
        className="ip-b2"
        d="M174 92h112a26 26 0 0 1 26 26v44a26 26 0 0 1-26 26h-10v26l-32-26h-70a26 26 0 0 1-26-26v-44a26 26 0 0 1 26-26Z"
      />
      <path
        className="ip-b2t"
        d="M204 122l-16 18 16 18M228 122l-16 18 16 18M242 122l16 18-16 18M266 122l16 18-16 18"
      />
    </svg>
  );
}

/** Hub v2027 : corps serveur, aucun JavaScript client. Tout est dans le HTML ; les filtres sont des ancres. */
export function CorpsIlsParlentDeNous2027({ passages }: { passages: readonly Passage[] }) {
  const groupes = ORDRE_TYPES.map((t: TypePassage) => ({
    t,
    liste: passages.filter((p) => p.type === t),
  })).filter((g) => g.liste.length > 0);
  return (
    <CadrePage2027 cle="ils-parlent-de-nous">
      <Feuille2027 />
      <JsonLd graphe={jsonLdHub2027(passages)} />
      <Section fond="brique" etiquette="t-hero">
        <FilAriane
          items={[
            { nom: "Accueil", href: "/" },
            { nom: "Ils parlent de nous", href: "/ils-parlent-de-nous" },
          ]}
        />
        <Titre
          niveau={1}
          texte={{ avant: "Ils ", accent: "parlent", apres: " de nous." }}
          id="t-hero"
          large
        />
        <p data-en-bref>
          Articles, vidéos et podcasts qui parlent d’Axion-IA.com. Chaque passage est daté et relié
          à sa source ; nous le résumons avec nos mots et ne recopions jamais un article.
        </p>
        <Bulles />
      </Section>
      {groupes.length ? (
        <nav className="ip-filtres p27-in" aria-label="Aller à un type de passage">
          <ul>
            {groupes.map((g) => (
              <li key={g.t}>
                <a href={`#${LIBELLES_TYPES[g.t].ancre}`}>
                  {LIBELLES_TYPES[g.t].pluriel} <b>{g.liste.length}</b>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {groupes.length ? (
        groupes.map((g) => (
          <Section key={g.t} id={LIBELLES_TYPES[g.t].ancre} etiquette={`h-${g.t}`}>
            <Titre niveau={2} texte={LIBELLES_TYPES[g.t].pluriel} id={`h-${g.t}`} />
            <p className="ip-intro">{introDe(g.t, g.liste)}</p>
            <div className="ip-grille">
              {g.liste.map((p) => (
                <Carte key={p.id} p={p} />
              ))}
            </div>
          </Section>
        ))
      ) : (
        <Section etiquette="t-vide">
          <Titre niveau={2} texte="Aucun passage pour le moment" id="t-vide" />
          <p>La page s’ouvre avec les premiers passages réels.</p>
        </Section>
      )}
      <Section fond="sable" etiquette="t-choix">
        <Titre niveau={2} texte={{ avant: "Comment nous ", accent: "choisissons" }} id="t-choix" />
        <ul className="ip-choix">
          <li>
            <b>Des preuves réelles.</b> Chaque passage existe, est daté et mène à sa source.
          </li>
          <li>
            <b>Jamais d’article recopié.</b> Une courte citation, notre résumé, et le lien vers le
            média.
          </li>
          <li>
            <b>Liens vérifiés.</b> Nous contrôlons les liens chaque mois et indiquons la date de
            vérification. Un contenu sponsorisé est signalé comme tel.
          </li>
        </ul>
        <p className="ip-liens">
          Vous êtes journaliste&nbsp;?{" "}
          <Link href="/fr/presse" prefetch={false}>
            Salle de presse et kit média
          </Link>
          . Une erreur&nbsp;?{" "}
          <Link href="/fr/corrections" prefetch={false}>
            Corrections
          </Link>
          .
        </p>
      </Section>
      <Section etiquette="t-faq">
        <Titre niveau={2} texte={{ avant: "Questions ", accent: "fréquentes" }} id="t-faq" />
        <div className="p27-faq ip-faq">
          {FAQ.map((f) => (
            <details key={f.q} name="faq-ils-parlent">
              <summary>{typo(f.q)}</summary>
              <p className="p27-rep">{f.r(passages)}</p>
            </details>
          ))}
        </div>
      </Section>
      <AppelFinal2027 depuis="ils-parlent-de-nous" />
    </CadrePage2027>
  );
}
