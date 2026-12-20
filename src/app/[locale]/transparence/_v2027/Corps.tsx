/**
 * La Transparence IA, corps v2027 : composant SERVEUR, aucun JavaScript client nouveau.
 * Rendu seulement si `pageNouvelle("transparence", locale)` (aperçu admin, ou clé à « nouvelle »).
 * CSS : `public/refonte/pages/methodo-transparence.css` (fichier statique, sous `.p27`), lié par `FeuillePage2027`.
 * Aucun formulaire : « Signaler une erreur » reste sur la page Corrections ; les droits passent par « Mes données ».
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { buildFaqJsonLd } from "@/lib/seo";

import {
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  DONNEES,
  EN_BREF,
  ETIQUETTE,
  FAQ,
  FIL,
  FIN,
  H1,
  MICRO_FIN,
  NE_FAISONS_PAS,
  QUI,
  TRIO,
} from "./contenu-2027";
import { jsonLdTransparence2027 } from "./jsonld-2027";
import { Fleche, Icone, PiedProduction, type NomIcone } from "./visuels";

const FEUILLE = "methodo-transparence";
const ICONES_TRIO: Record<string, NomIcone> = {
  "/fr/charte-editoriale": "pen",
  "/fr/transparence": "eye",
  "/fr/corrections": "flag",
};
const COURT_TRIO: Record<string, string> = {
  "/fr/charte-editoriale": "Charte",
  "/fr/transparence": "Transparence",
  "/fr/corrections": "Corrections",
};
const ICONES_ETIQUETTE: NomIcone[] = ["ia", "shield", "chart", "eye"];
const ICONES_ENGAGEMENT: NomIcone[] = ["users", "ia"];

/** Réponse de la FAQ : « Mes données » est un lien dans la 3e réponse (maquette). */
function Reponse({ texte, lien }: { texte: string; lien: boolean }) {
  const mot = "Mes données";
  const i = lien ? texte.indexOf(mot) : -1;
  if (i < 0) return <>{texte}</>;
  return (
    <>
      {texte.slice(0, i)}
      <Link href="/fr/mes-donnees" prefetch={false}>
        {mot}
      </Link>
      {texte.slice(i + mot.length)}
    </>
  );
}

export function CorpsTransparence2027() {
  return (
    <CadrePage2027 cle="transparence">
      <FeuillePage2027 cle={FEUILLE} />
      <JsonLd graphe={jsonLdTransparence2027()} />
      <JsonLd
        graphe={[buildFaqJsonLd({ items: FAQ.map((x) => ({ question: x.q, answer: x.r })) })]}
      />

      {/* 1. Héros : titre, phrase citable, barre des trois pages de confiance, étiquette */}
      <section className="hero pg-hero duo" aria-labelledby="hero-heading">
        <div className="in">
          <div className="pg-tx">
            <FilAriane items={FIL} classe="pg-ariane" />
            <h1 className="pg-h1" id="hero-heading">
              {H1.avant}
              <em className="acc">{H1.accent}</em>
            </h1>
            <div className="pg-intro" data-en-bref>
              <p>{EN_BREF}</p>
            </div>
            <nav className="pg-trio" aria-label="Confiance : charte, transparence, corrections">
              {TRIO.map((t) => {
                const contenu = (
                  <>
                    <Icone nom={ICONES_TRIO[t.href] ?? "pen"} classe="pg-i" />
                    <span className="lg">{t.nom}</span>
                    <span className="ct" aria-hidden="true">
                      {COURT_TRIO[t.href]}
                    </span>
                  </>
                );
                return t.courant ? (
                  <Link
                    key={t.href}
                    href={t.href}
                    aria-current="page"
                    aria-label={t.nom}
                    prefetch={false}
                  >
                    {contenu}
                  </Link>
                ) : (
                  <Link key={t.href} href={t.href} aria-label={t.nom} prefetch={false}>
                    {contenu}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="pg-etiq" role="group" aria-labelledby="etq">
            <p className="pg-cachet" aria-hidden="true">
              <span>Transparence</span>
              <small>IA</small>
            </p>
            <div className="pg-hd">
              <h2 id="etq">{ETIQUETTE.titre}</h2>
              <p className="pg-sub-e">{ETIQUETTE.sous}</p>
            </div>
            <ul>
              {ETIQUETTE.lignes.map((l, i) => (
                <li key={l.texte}>
                  <Icone nom={ICONES_ETIQUETTE[i] ?? "ia"} />
                  <span>{l.texte}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <span id="hero-fin" />

      {/* 2. Qui fait quoi */}
      <section className="band" id="qui" aria-labelledby="t-qui">
        <div className="in">
          <div className="pg-tete">
            <h2 className="h2" id="t-qui">
              Qui fait quoi : l’IA ou l’<em className="acc">équipe</em>
            </h2>
          </div>
          <div className="pg-duo">
            {[
              { c: QUI.ia, classe: "pg-col ia", icone: "ia" as const },
              { c: QUI.equipe, classe: "pg-col", icone: "users" as const },
            ].map(({ c, classe, icone }) => (
              <div key={c.titre} className={classe}>
                <h3>
                  <Icone nom={icone} />
                  {c.titre}
                </h3>
                <ul>
                  {c.lignes.map((l) => (
                    <li key={l}>
                      <Icone nom="check" />
                      <span>{l}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Vos données et vos droits */}
      <section className="band sable" id="donnees" aria-labelledby="t-don">
        <div className="in pg-dr">
          <div className="pg-dr-tx">
            <div className="pg-tete">
              <h2 className="h2 large" id="t-don">
                Vos données et vos <em className="acc">droits</em>
              </h2>
            </div>
            <div className="pg-btns">
              <Link className="btn-p" href={DONNEES.bouton.href} prefetch={false}>
                {DONNEES.bouton.libelle} <Fleche />
              </Link>
            </div>
            <p className="pg-liens">
              {DONNEES.liens.map((l) => (
                <Link key={l.href} className="pg-lien" href={l.href} prefetch={false}>
                  {l.libelle}
                </Link>
              ))}
            </p>
          </div>
          <p className="pg-six">
            {DONNEES.six}
            {DONNEES.annonce ? ` ${DONNEES.annonce}` : ""}
          </p>
        </div>
      </section>

      {/* 4. Nos engagements */}
      <section className="band encre" id="cadre" aria-labelledby="t-cadre">
        <div className="in">
          <div className="pg-tete">
            <h2 className="h2 large" id="t-cadre">
              Nos engagements sur <em className="acc">l’IA</em>
            </h2>
          </div>
          <ul className="pg-eng">
            {NE_FAISONS_PAS.map((n, i) => (
              <li key={n}>
                <Icone nom={ICONES_ENGAGEMENT[i] ?? "ia"} />
                <b>{n}</b>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 5. Questions (texte visible = FAQPage) */}
      <section className="band pg-faq" aria-labelledby="t-faq">
        <div className="in pg-faq-g">
          <h2 className="h2" id="t-faq">
            Questions sur l’IA
          </h2>
          <div className="pg-faq-l">
            {FAQ.map((x, i) => (
              <details key={x.q} name="faq" open={i === 0 ? true : undefined}>
                <summary data-faq-q>{x.q}</summary>
                <p data-faq-a>
                  <Reponse texte={x.r} lien={i === 2} />
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Dernier écran */}
      <section className="band encre" aria-labelledby="t-fin">
        <div className="in pg-fin">
          <h2 id="t-fin">
            {FIN.titre.avant}
            <em className="acc">{FIN.titre.accent}</em>
            {FIN.titre.apres}
          </h2>
          <p>{FIN.appui}</p>
          <BoutonAppel depuis="transparence" classe="btn-p" fleche={<Fleche />} />
          <p className="micro pg-fin-m">{MICRO_FIN}</p>
          <p className="pg-fin-q">
            Une question ?{" "}
            <Link className="pg-lien" href={FIN.contact.href} prefetch={false}>
              {FIN.contact.libelle}
            </Link>
            .
          </p>
        </div>
      </section>
      <PiedProduction iso={DATE_MAJ_ISO} lisible={DATE_MAJ_LISIBLE} />
    </CadrePage2027>
  );
}
