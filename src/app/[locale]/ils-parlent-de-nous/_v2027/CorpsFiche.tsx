import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { passagesVisibles, type Passage, type PassageVideo } from "@/content/ils-parlent-de-nous";
import { AppelFinal2027, Feuille2027, dateLisible, horodatage, typo } from "./commun";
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
  // Un podcast s'écoute : mêmes libellés que la carte du hub (« Écouter »), jamais « la vidéo ».
  const podcast = p.type === "podcasts";
  const verbe = podcast ? "Écouter" : "Voir la vidéo";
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
        <Titre niveau={1} texte={typo(p.titre)} id="t-fiche" large />
        <p data-en-bref>
          {p.media}, {dateLisible(p.date)}. {p.resume}
        </p>
      </Section>
      <Section etiquette="t-lecteur">
        <Titre niveau={2} texte={podcast ? "Le podcast" : "La vidéo"} id="t-lecteur" />
        <div className="ip-lecteur">
          <a
            className="ip-facade"
            data-vignette={p.vignette ? "oui" : "non"}
            href={p.url}
            target="_blank"
            rel={relSource(p)}
            aria-label={`${verbe} chez ${p.media} (nouvel onglet)`}
            style={p.vignette ? { backgroundImage: `url(${p.vignette})` } : undefined}
          >
            <span className="p27-btn">{verbe}</span>
          </a>
          <div className="ip-fiche">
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
            <p className="ip-liens">
              <a href={p.url} target="_blank" rel={relSource(p)}>
                {podcast ? "Écouter" : "Voir"} chez {p.media} (nouvel onglet)
              </a>
            </p>
          </div>
        </div>
      </Section>
      {moments.length ? (
        <Section fond="sable" etiquette="t-moments">
          <Titre niveau={2} texte={{ avant: "Les moments ", accent: "clés" }} id="t-moments" />
          <ol className="ip-moments">
            {moments.map((m) => (
              <li key={m.debut}>
                <Link href={`/fr/ils-parlent-de-nous/${slug}?t=${m.debut}`} prefetch={false}>
                  <b>{horodatage(m.debut)}</b> {typo(m.titre)}
                </Link>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}
      {p.transcription && p.transcriptionAutorisee ? (
        <Section etiquette="t-transcription">
          <Titre niveau={2} texte="Transcription" id="t-transcription" />
          <div className="p27-faq ip-faq">
            <details>
              <summary>Lire la transcription</summary>
              <p className="p27-rep ip-transcription">{p.transcription}</p>
            </details>
          </div>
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
                  {typo(x.titre)}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      <Section etiquette="t-retour">
        <p className="ip-liens">
          <Link href="/fr/ils-parlent-de-nous" prefetch={false}>
            ← Retour à « Ils parlent de nous »
          </Link>
        </p>
      </Section>
      <AppelFinal2027 depuis="ils-parlent-de-nous-fiche" />
    </CadrePage2027>
  );
}
