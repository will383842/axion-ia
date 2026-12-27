import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  estVideo,
  passagesVisibles,
  type Passage,
  type PassageVideo,
} from "@/content/ils-parlent-de-nous";
import {
  AppelFinal2027,
  Feuille2027,
  dateLisible,
  dureeLisible,
  horodatage,
  relSource,
  titreAccentue,
  typo,
  vignetteLocale,
} from "./commun";
import { Affiche, Icone } from "./icones";
import { jsonLdFiche2027, lienHorodate } from "./jsonld-2027";

/** Prise de parole « [Nom] texte » : le nom entre crochets passe en gras (maquette). */
function Replique({ ligne }: { ligne: string }) {
  const m = /^(\[[^\]]+\])\s*(.*)$/.exec(ligne);
  return <p>{m ? [<b key="nom">{m[1]}</b>, ` ${m[2]}`] : ligne}</p>;
}

/**
 * Fiche d'un passage riche (vidéo ou podcast). Aucun lecteur intégré : `frame-src` de la CSP (`src/lib/csp.ts`)
 * n'autorise aucune plateforme vidéo, et le socle interdit le JavaScript client dans `_v2027/`. L'affiche et les moments
 * clés sont donc des liens vers la source, à la bonne seconde quand la plateforme le permet.
 */
export function CorpsFiche2027({
  p,
  autres = passagesVisibles().filter((x) => x.id !== p.id),
}: {
  p: PassageVideo;
  /** Passages réels à proposer en « À lire aussi » (les deux premiers). Jamais d'exemple : liste vide = bloc absent. */
  autres?: readonly Passage[];
}) {
  const slug = p.slug ?? p.id;
  const aLire = autres.slice(0, 2);
  const moments = p.momentsCles ?? [];
  // Un podcast s'écoute : mêmes libellés que la carte du hub (« Écouter »), jamais « la vidéo ».
  const podcast = p.type === "podcasts";
  const verbe = podcast ? "Écouter" : "Voir la vidéo";
  const nomType = podcast ? "Podcast" : "Vidéo";
  const genre = p.genre ?? (podcast ? "épisode" : null);
  const duree = dureeLisible(p.duree);
  return (
    <CadrePage2027 cle="ils-parlent-de-nous">
      <Feuille2027 />
      <JsonLd graphe={jsonLdFiche2027(p)} />
      <Section etiquette="t-fiche">
        <FilAriane
          items={[
            { nom: "Accueil", href: "/" },
            { nom: "Ils parlent de nous", href: "/ils-parlent-de-nous" },
            { nom: p.titre, nomVisible: nomType, href: `/ils-parlent-de-nous/${slug}` },
          ]}
        />
        <div className="ip-heros">
          <p className="ip-pastille">
            {nomType}
            {genre ? (
              <>
                {" "}
                <i>·</i> {genre}
              </>
            ) : null}
          </p>
          <Titre niveau={1} texte={titreAccentue(p.titre)} id="t-fiche" large />
        </div>
      </Section>
      <Section>
        <div className="ip-lecteur">
          <div>
            <a
              className="ip-affiche ip-facade"
              href={p.url}
              target="_blank"
              rel={relSource(p)}
              aria-label={`${verbe} chez ${p.media}${duree ? `, ${duree}` : ""} (nouvel onglet)`}
            >
              <Affiche podcast={podcast} duree={duree} vignette={vignetteLocale(p.vignette)} />
            </a>
            <div className="ip-bref">
              <b>Notre résumé</b>
              <p data-en-bref>
                {p.media}, {dateLisible(p.date)}. {p.resume}
              </p>
            </div>
          </div>
          <aside
            className="ip-fiche"
            aria-label={podcast ? "Fiche du podcast" : "Fiche de la vidéo"}
          >
            <dl className="ip-fiche-dl">
              <dt>Média</dt>
              <dd>{p.media}</dd>
              <dt>Date</dt>
              <dd>
                <time dateTime={p.date}>{dateLisible(p.date)}</time>
              </dd>
              {duree ? (
                <>
                  <dt>Durée</dt>
                  <dd>{duree}</dd>
                </>
              ) : null}
              {p.auteur ? (
                <>
                  <dt>Intervenant</dt>
                  <dd>{p.auteur}</dd>
                </>
              ) : null}
              <dt className="ip-large">Langue</dt>
              <dd className="ip-large">Français</dd>
              <dt>Vérifié le</dt>
              <dd>
                <time dateTime={p.verifieLe}>{dateLisible(p.verifieLe)}</time>
              </dd>
            </dl>
            {p.sponsorise ? <p className="ip-spons">Contenu sponsorisé</p> : null}
            <a
              className="p27-btn btn-p ip-btn"
              href={p.url}
              target="_blank"
              rel={relSource(p)}
              aria-label={`${podcast ? "Écouter" : "Voir"} sur la chaîne ${p.media} (nouvel onglet)`}
            >
              {podcast ? "Écouter" : "Voir"} sur la chaîne
              <Icone nom="sortie" />
            </a>
            <p className="ip-note ip-large">
              {podcast ? "Podcast à nous ou publié" : "Vidéo à nous ou publiée"} avec l’accord du
              média&nbsp;; sinon la fiche garde le résumé, sans transcription.
            </p>
          </aside>
        </div>
        {moments.length ? (
          <>
            <Titre niveau={2} texte={{ avant: "Les moments ", accent: "clés" }} id="t-moments" />
            <ol className="ip-moments">
              {moments.map((m) => {
                const lien = lienHorodate(p, m.debut);
                const contenu = (
                  <>
                    <time dateTime={`PT${m.debut}S`}>{horodatage(m.debut)}</time>
                    <span>{typo(m.titre)}</span>
                  </>
                );
                return (
                  <li key={m.debut}>
                    {lien ? (
                      <a href={lien} target="_blank" rel={relSource(p)}>
                        {contenu}
                        <span className="ip-sr">(nouvel onglet)</span>
                      </a>
                    ) : (
                      <div>{contenu}</div>
                    )}
                  </li>
                );
              })}
            </ol>
          </>
        ) : null}
        {p.transcription && p.transcriptionAutorisee ? (
          <>
            <Titre niveau={2} texte="Transcription" id="t-transcription" />
            {/* Repliée au téléphone, toujours ouverte dès 1000 px (feuille de la page), sans JavaScript. */}
            <details className="ip-trans">
              <summary>Lire la transcription</summary>
              {p.transcription
                .split(/\n+/)
                .filter((l) => l.trim())
                .map((l, i) => (
                  <Replique key={i} ligne={l.trim()} />
                ))}
            </details>
          </>
        ) : null}
        {aLire.length ? (
          <>
            <Titre niveau={2} texte={{ avant: "À lire ", accent: "aussi" }} id="t-lire" />
            <ul className="ip-lire">
              {aLire.map((x) => (
                <li key={x.id}>
                  <Link
                    className="p27-btn btn-p ip-btn ip-btn--sec"
                    href={
                      estVideo(x) && x.slug
                        ? `/fr/ils-parlent-de-nous/${x.slug}`
                        : `/fr/ils-parlent-de-nous#carte-${x.id}`
                    }
                    prefetch={false}
                  >
                    {typo(x.titre)}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <p className="ip-liens ip-retour">
          <Link href="/fr/ils-parlent-de-nous" prefetch={false}>
            ← Retour à « Ils parlent de nous »
          </Link>
        </p>
      </Section>
      <AppelFinal2027 depuis="ils-parlent-de-nous-fiche" />
    </CadrePage2027>
  );
}
