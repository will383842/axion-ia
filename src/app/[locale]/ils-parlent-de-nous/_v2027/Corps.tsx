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
import {
  AppelFinal2027,
  Feuille2027,
  dateCourte,
  dateLisible,
  dureeLisible,
  relSource,
  typo,
  vignetteLocale,
} from "./commun";
import { Affiche, Icone } from "./icones";
import { jsonLdHub2027 } from "./jsonld-2027";

const FAQ = [
  {
    q: "Qui parle d’Axion-IA.com ?",
    // Un contenu payé n'est pas « quelqu'un qui parle de nous » : il reste sur sa carte, signalé.
    r: (tous: readonly Passage[]) => {
      const passages = tous.filter((p) => !p.sponsorise);
      if (!passages.length)
        return "Aucun passage à ce jour : la page se remplit avec les vrais passages, datés et reliés à leur source.";
      const parMedia = new Map<string, string[]>();
      for (const p of passages)
        parMedia.set(p.media, [...(parMedia.get(p.media) ?? []), dateLisible(p.date)]);
      const medias = [...parMedia].map(([media, dates]) => `${media} (${dates.join(", ")})`);
      return `${medias.join(", ")}. Chaque passage est daté et mène à sa source.`;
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
      "Écrivez-nous depuis la page Corrections : nous corrigeons ou retirons la carte rapidement.",
  },
] as const;

/** « Sans contrepartie » ne s'écrit pas au-dessus d'une carte qui dit « contenu sponsorisé ». */
const introDe = (t: TypePassage, liste: readonly Passage[]): string =>
  t === "sites" && liste.some((p) => p.sponsorise)
    ? "Mentions sur des sites et des blogs. Un contenu sponsorisé est signalé."
    : LIBELLES_TYPES[t].intro;

function Carte({ p }: { p: Passage }) {
  const fiche = estVideo(p) && p.slug ? p.slug : null;
  const podcast = p.type === "podcasts";
  const verbe = podcast ? "Écouter" : p.type === "videos" ? "Voir la vidéo" : "Lire l’article";
  return (
    <article className="ip-card" aria-labelledby={p.id} id={`carte-${p.id}`}>
      {estVideo(p) ? (
        <figure className="ip-affiche" aria-hidden="true">
          <Affiche
            podcast={podcast}
            duree={dureeLisible(p.duree)}
            vignette={vignetteLocale(p.vignette)}
          />
        </figure>
      ) : p.capture ? (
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
      ) : null}
      <p className="ip-meta">
        <b>{p.media}</b> · <time dateTime={p.date}>{dateCourte(p.date)}</time>
        {!estVideo(p) && p.auteur ? <span className="ip-aut"> · par {p.auteur}</span> : null}
        {p.sponsorise ? <span className="ip-spons"> · contenu sponsorisé</span> : null}
      </p>
      <Titre niveau={3} texte={typo(p.titre)} id={p.id} />
      {/* Replié au téléphone, toujours ouvert dès 768 px (feuille de la page), sans JavaScript. */}
      <details className="ip-more">
        <summary>Notre résumé</summary>
        {estVideo(p) ? null : (
          <blockquote className="ip-cit">«&nbsp;{p.citation}&nbsp;»</blockquote>
        )}
        <p className="ip-res">
          <b>Notre résumé&nbsp;:</b> {p.resume}
        </p>
        <p className="ip-ver">
          Vérifié le <time dateTime={p.verifieLe}>{dateCourte(p.verifieLe)}</time>
        </p>
      </details>
      {fiche ? (
        <Link
          className="p27-btn btn-p ip-btn"
          href={`/fr/ils-parlent-de-nous/${fiche}`}
          prefetch={false}
          aria-label={`Voir la fiche : ${p.titre}`}
        >
          Voir la fiche
          <Icone nom={podcast ? "podcasts" : "lecture"} />
        </Link>
      ) : (
        <a
          className={estVideo(p) ? "p27-btn btn-p ip-btn ip-btn--sec" : "p27-btn btn-p ip-btn"}
          href={p.url}
          target="_blank"
          rel={relSource(p)}
          aria-label={`${verbe} chez ${p.media} (nouvel onglet)`}
        >
          {verbe}
          <Icone nom="sortie" />
        </a>
      )}
    </article>
  );
}

/** « Sites et blogs » : une ligne compacte par mention (maquette), le nom du site porte le lien. */
function Ligne({ p }: { p: Passage }) {
  return (
    <li className="ip-lig" id={`carte-${p.id}`}>
      <span className="ip-ico">
        <Icone nom="sites" />
      </span>
      <div>
        <h3 className="p27-h p27-h--3" id={p.id}>
          <a href={p.url} target="_blank" rel={relSource(p)}>
            {p.media}
            <span className="ip-sr"> (nouvel onglet)</span>
          </a>
        </h3>
        <p>
          {typo(p.titre)} · <time dateTime={p.date}>{dateCourte(p.date)}</time>
          {p.sponsorise ? <span className="ip-spons"> · contenu sponsorisé</span> : null}
        </p>
        <p>{p.resume}</p>
        <p className="ip-ver">
          Vérifié le <time dateTime={p.verifieLe}>{dateCourte(p.verifieLe)}</time>
        </p>
      </div>
    </li>
  );
}

const REGLES = [
  {
    icone: "bouclier",
    titre: "Des preuves réelles",
    texte: "Chaque passage existe, est daté et mène à sa source.",
  },
  {
    icone: "citation",
    titre: "Jamais d’article recopié",
    texte: "Une courte citation, notre résumé, et le lien vers le média.",
  },
  {
    icone: "lien",
    titre: "Liens vérifiés",
    texte:
      "La date du dernier contrôle est écrite sur chaque carte. Un contenu sponsorisé est signalé comme tel.",
  },
] as const;

/**
 * Hub v2027 : corps serveur, aucun JavaScript client. Tout est dans le HTML ; les filtres sont des ancres, et la feuille
 * de la page ne montre que la rubrique visée (`:target`). Sans `:has()`, l'ancre mène simplement à la rubrique.
 */
export function CorpsIlsParlentDeNous2027({ passages }: { passages: readonly Passage[] }) {
  const groupes = ORDRE_TYPES.map((t: TypePassage) => ({
    t,
    liste: passages.filter((p) => p.type === t),
  })).filter((g) => g.liste.length > 0);
  return (
    <CadrePage2027 cle="ils-parlent-de-nous">
      <Feuille2027 />
      <JsonLd graphe={jsonLdHub2027(passages)} />
      <Section etiquette="t-hero">
        <FilAriane
          items={[
            { nom: "Accueil", href: "/" },
            { nom: "Ils parlent de nous", href: "/ils-parlent-de-nous" },
          ]}
        />
        <div className="ip-heros">
          <p className="ip-pastille">
            Presse <i>·</i> vidéos <i>·</i> podcasts <i>·</i> sites et blogs
          </p>
          <Titre
            niveau={1}
            texte={{ avant: "Ils ", accent: "parlent", apres: " de nous." }}
            id="t-hero"
            large
          />
          <p className="ip-chapeau" data-en-bref>
            <span className="ip-long">
              Articles, vidéos et podcasts qui parlent d’Axion-IA.com. Chaque passage est daté et
              relié à sa source ; nous le résumons avec nos mots et ne recopions jamais un article
              en entier.
            </span>{" "}
            <span className="ip-court">Ce qui se dit d’Axion-IA.com, avec la source.</span>
          </p>
        </div>
      </Section>
      {groupes.length ? (
        <nav className="ip-filtres" aria-label="Filtrer par type de passage">
          <ul>
            <li>
              <a href="#liste">
                <Icone nom="tout" />
                Tout <b>{passages.length}</b>
              </a>
            </li>
            {groupes.map((g) => (
              <li key={g.t}>
                <a href={`#${LIBELLES_TYPES[g.t].ancre}`}>
                  <Icone nom={g.t} />
                  {LIBELLES_TYPES[g.t].pluriel} <b>{g.liste.length}</b>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {groupes.length ? (
        <div className="ip-types" id="liste">
          {groupes.map((g) => (
            <Section key={g.t} id={LIBELLES_TYPES[g.t].ancre} etiquette={`h-${g.t}`}>
              <div className="ip-tete">
                <Icone nom={g.t} />
                <div>
                  <Titre niveau={2} texte={LIBELLES_TYPES[g.t].pluriel} id={`h-${g.t}`} />
                  <p>{introDe(g.t, g.liste)}</p>
                </div>
              </div>
              {g.t === "sites" ? (
                <ul className="ip-liste">
                  {g.liste.map((p) => (
                    <Ligne key={p.id} p={p} />
                  ))}
                </ul>
              ) : (
                <ul className="ip-rail">
                  {g.liste.map((p, i) => (
                    <li key={p.id}>
                      <Carte p={p} />
                      {g.liste.length > 1 ? (
                        <p className="ip-pos" aria-hidden="true">
                          {i + 1} / {g.liste.length}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          ))}
        </div>
      ) : (
        <Section etiquette="t-vide">
          <Titre niveau={2} texte="Aucun passage pour le moment" id="t-vide" />
          <p>La page s’ouvre avec les premiers passages réels.</p>
        </Section>
      )}
      <Section fond="sable" etiquette="t-choix">
        <Titre niveau={2} texte={{ avant: "Comment nous ", accent: "choisissons" }} id="t-choix" />
        <ul className="ip-choix">
          {REGLES.map((r) => (
            <li key={r.titre}>
              <Icone nom={r.icone} />
              <div>
                <h3 className="p27-h p27-h--3">{r.titre}</h3>
                <p>{r.texte}</p>
              </div>
            </li>
          ))}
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
