import Link from "next/link";
import type { ReactNode } from "react";

import { Icone } from "@/app/[locale]/contact/_v2027/icones";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { GUIDE_IA_CHEMIN, GUIDE_IA_PAGES } from "@/content/guide-ia";

import * as c from "./contenu-2027";
import { EnveloppeVisuel, type EtatEnveloppe } from "./visuels";

/**
 * « Confirmation de la lettre » v2027. Serveur seulement, aucun JavaScript client.
 * Idée visuelle : l'enveloppe de la lettre (ouverte, cachetée d'une coche, cachetée d'une croix), `visuels.tsx`.
 * Feuille propre à la page : `public/refonte/pages/confirmation-newsletter.css`.
 * 🔑 L'état « à confirmer » reste un FORMULAIRE (POST vers `/api/newsletter/confirmer`), jamais un lien : seul un POST
 * confirme, ce qui distingue la personne du scanneur de liens qui a ouvert l'e-mail (lot L2, inchangé).
 */
function Heros({
  etat,
  titre,
  children,
}: {
  etat: EtatEnveloppe;
  titre: { a: string; b: string };
  children: ReactNode;
}) {
  return (
    <section className={`cnl-hero cnl-hero--${etat}`} aria-labelledby="hero-heading">
      <div className="p27-in">
        <nav className="p27-fil" aria-label="Fil d’Ariane">
          <ol>
            <li>
              <Link href="/fr" prefetch={false}>
                {c.FIL[0].nom}
              </Link>
            </li>
            <li aria-current="page">{c.FIL[1].nom}</li>
          </ol>
        </nav>
        <div className="cnl-g">
          <figure className="cnl-fig">
            <EnveloppeVisuel etat={etat} />
          </figure>
          <div className="cnl-t">
            <p className="cnl-kick">{c.SURTITRE}</p>
            <Titre
              niveau={1}
              texte={{ avant: `${titre.a} `, accent: titre.b, apres: "." }}
              id="hero-heading"
            />
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Sous le héros (inscription faite, ou lien en erreur) : l'échange, puis trois pages à parcourir. */
function Suite() {
  return (
    <>
      <section className="cnl-parler" aria-labelledby="t-parler">
        <div className="p27-in cnl-parler-in">
          <div>
            <Titre niveau={2} texte={c.PRESSE.titre} id="t-parler" />
            <p className="cnl-parler-l">{c.PRESSE.micro}</p>
          </div>
          <Link className="p27-btn cnl-btn-clair" href={c.PRESSE.href} prefetch={false}>
            {c.PRESSE.bouton}
          </Link>
        </div>
      </section>
      <section className="cnl-att" aria-labelledby="t-att">
        <div className="p27-in">
          <Titre niveau={2} texte={c.TITRE_ATTENDANT} id="t-att" large />
          <ul className="cnl-tuiles">
            {c.TUILES.map((t) => (
              <li key={t.href}>
                <Link className="cnl-tuile" href={t.href} prefetch={false}>
                  <span className="cnl-pic">
                    <Icone nom={t.icone} />
                  </span>
                  <span className="cnl-tuile-t">
                    <b>{t.titre}</b>
                    <span>{t.appui}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

function Retour() {
  return (
    <p className="cnl-retour">
      <Link href={c.RETOUR.href} prefetch={false}>
        {c.RETOUR.nom}
      </Link>
    </p>
  );
}

export function CorpsConfirmationNewsletter2027({
  token,
  statut,
}: {
  token?: string | undefined;
  statut?: string | undefined;
}) {
  const aConfirmer = typeof token === "string" && token.length > 0 && !statut;
  const reussi = statut === "ok" || statut === "deja";
  const erreur: c.CodeErreur =
    statut && statut in c.ERREURS ? (statut as c.CodeErreur) : "missing_token";

  return (
    <CadrePage2027 cle="confirmation-newsletter">
      <FeuillePage2027 cle="formulaires" />
      <FeuillePage2027 cle="confirmation-newsletter" />
      {aConfirmer ? (
        <>
          <Heros etat="a-confirmer" titre={c.A_CONFIRMER.titre}>
            <p className="cnl-appui">{c.A_CONFIRMER.appui}</p>
            <form action="/api/newsletter/confirmer" method="POST">
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="locale" value="fr" />
              <button type="submit" className="p27-btn cnl-btn">
                {c.A_CONFIRMER.bouton}
              </button>
            </form>
            <ul className="cnl-reperes">
              <li>
                <Icone nom="courrier" />
                {c.A_CONFIRMER.reperes[0]}
              </li>
              <li>
                <Icone nom="coche" />
                {c.A_CONFIRMER.reperes[1]}
              </li>
            </ul>
            <p className="p27-micro">{c.A_CONFIRMER.micro}</p>
          </Heros>
          <Retour />
        </>
      ) : reussi ? (
        <>
          <Heros etat="reussi" titre={statut === "deja" ? c.REUSSI.deja : c.REUSSI.ok}>
            <p className="cnl-appui">{c.REUSSI.appui}</p>
            {/* Le bouton d'abord (premier écran du téléphone), le détail du guide ensuite. */}
            <a
              className="p27-btn cnl-btn"
              href={`/${GUIDE_IA_CHEMIN}`}
              download
              aria-describedby="guide-ia-titre"
            >
              {c.GUIDE.bouton}
            </a>
            <section aria-labelledby="guide-ia-titre" className="cnl-guide">
              <p className="cnl-guide-f">
                <b>{GUIDE_IA_PAGES}</b> {c.GUIDE.format}
              </p>
              <h2 id="guide-ia-titre">{c.GUIDE.titre}</h2>
              <ul className="cnl-sujets" aria-label="Dans le guide">
                {c.GUIDE.sujets.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
              <p className="p27-micro">{c.GUIDE.conseil}</p>
            </section>
          </Heros>
          <Suite />
          <Retour />
        </>
      ) : (
        <>
          <Heros etat="erreur" titre={c.ERREUR.titre}>
            <p className="cnl-appui cnl-alerte" role="alert">
              {c.ERREURS[erreur]}
            </p>
            <p className="cnl-l">{c.ERREUR.guide}</p>
            <Link className="p27-btn cnl-btn" href={c.ERREUR.href} prefetch={false}>
              {c.ERREUR.bouton}
            </Link>
          </Heros>
          <Suite />
          <Retour />
        </>
      )}
    </CadrePage2027>
  );
}
