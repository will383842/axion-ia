import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { passagesVisibles, type Passage, type PassageVideo } from "@/content/ils-parlent-de-nous";
import { AppelFinal2027, Feuille2027, dateLisible, horodatage } from "./commun";
import { jsonLdFiche2027 } from "./jsonld-2027";

const relSource = (p: PassageVideo) =>
  p.sponsorise ? "sponsored noopener noreferrer external" : "noopener noreferrer external";

/**
 * Fiche d'un passage riche (vidéo ou podcast). Aucun lecteur intégré : le socle interdit tout JavaScript client dans
 * `_v2027/` (la façade `youtube-nocookie` avec consentement est à décider, cf. PR) ; `embedUrl` reste dans le VideoObject.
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
  return (
    <CadrePage2027 cle="ils-parlent-de-nous">
      <Feuille2027 />
      <JsonLd graphe={jsonLdFiche2027(p)} />
      <Section fond="brique" etiquette="t-fiche">
        <FilAriane
          items={[
            { nom: "Accueil", href: "/" },
            { nom: "Ils parlent de nous", href: "/ils-parlent-de-nous" },
            { nom: p.titre, href: `/ils-parlent-de-nous/${slug}` },
          ]}
        />
        <Titre niveau={1} texte={p.titre} id="t-fiche" large />
        <p data-en-bref>
          {p.media}, {dateLisible(p.date)}. {p.resume}
        </p>
      </Section>
      <Section etiquette="t-lecteur">
        <Titre niveau={2} texte="La vidéo" id="t-lecteur" />
        {p.vignette ? (
          <a
            className="ip-facade"
            href={p.url}
            target="_blank"
            rel={relSource(p)}
            aria-label={`Voir la vidéo chez ${p.media} (nouvel onglet)`}
            style={{ backgroundImage: `url(${p.vignette})` }}
          >
            <span className="p27-btn">Voir la vidéo</span>
          </a>
        ) : null}
        <p>
          <a
            href={p.url}
            target="_blank"
            rel={
              p.sponsorise
                ? "sponsored noopener noreferrer external"
                : "noopener noreferrer external"
            }
          >
            Voir chez {p.media} (nouvel onglet)
          </a>
        </p>
        <dl className="ip-fiche-dl">
          <dt>Média</dt>
          <dd>{p.media}</dd>
          <dt>Date</dt>
          <dd>
            <time dateTime={p.date}>{dateLisible(p.date)}</time>
          </dd>
          {p.auteur ? (
            <>
              <dt>Intervenant</dt>
              <dd>{p.auteur}</dd>
            </>
          ) : null}
          <dt>Vérifié le</dt>
          <dd>
            <time dateTime={p.verifieLe}>{dateLisible(p.verifieLe)}</time>
          </dd>
        </dl>
      </Section>
      {moments.length ? (
        <Section fond="sable" etiquette="t-moments">
          <Titre niveau={2} texte={{ avant: "Les moments ", accent: "clés" }} id="t-moments" />
          <ol className="ip-moments">
            {moments.map((m) => (
              <li key={m.debut}>
                <Link href={`/fr/ils-parlent-de-nous/${slug}?t=${m.debut}`} prefetch={false}>
                  <b>{horodatage(m.debut)}</b> {m.titre}
                </Link>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}
      {p.transcription && p.transcriptionAutorisee ? (
        <Section etiquette="t-transcription">
          <Titre niveau={2} texte="Transcription" id="t-transcription" />
          <details className="ip-faq">
            <summary>Lire la transcription</summary>
            <p className="ip-transcription">{p.transcription}</p>
          </details>
        </Section>
      ) : null}
      {aLire.length ? (
        <Section fond="sable" etiquette="t-lire">
          <Titre niveau={2} texte={{ avant: "À lire ", accent: "aussi" }} id="t-lire" />
          <ul className="ip-lire">
            {aLire.map((x) => (
              <li key={x.id}>
                <Link
                  className="p27-btn"
                  href={
                    (x.type === "videos" || x.type === "podcasts") && x.slug
                      ? `/fr/ils-parlent-de-nous/${x.slug}`
                      : `/fr/ils-parlent-de-nous#carte-${x.id}`
                  }
                  prefetch={false}
                >
                  {x.titre}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      <Section etiquette="t-retour">
        <p>
          <Link href="/fr/ils-parlent-de-nous" prefetch={false}>
            ← Retour à « Ils parlent de nous »
          </Link>
        </p>
      </Section>
      <AppelFinal2027 depuis="ils-parlent-de-nous-fiche" />
    </CadrePage2027>
  );
}
