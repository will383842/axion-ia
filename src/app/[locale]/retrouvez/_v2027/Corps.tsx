/**
 * « Retrouvez Axion-IA.com », corps v2027 : composant SERVEUR, aucun JavaScript client. Fiches, technologies et code de
 * réciprocité viennent de `donnees.ts`. Une carte « Bientôt » n'a AUCUN lien. Liens externes : `noopener`, jamais
 * `nofollow`. CSS : `public/refonte/pages/retrouvez.css`, fichier statique sous `.p27`.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import {
  APPUI,
  BOUTON_HERO,
  CLE,
  CODES_TXT,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  EN_BREF,
  ETIQUETTES_VISUEL,
  FAQ,
  FIL,
  FIN,
  H1,
  LIBELLE_LIEN,
  OU,
  PASTILLE,
  STATUT,
  TECH,
  TITRE_EN_BREF,
  TITRE_FAQ,
} from "./contenu-2027";
import { CODES, FICHES, TECHNOLOGIES, extraitCode, type GroupeFiche } from "./donnees";
import { jsonLdRetrouvez2027 } from "./jsonld-2027";
import { Pic, VisuelReseau } from "./visuels";

const GROUPES: ReadonlyArray<{ id: GroupeFiche; icone: "build" | "news" | "globe" }> = [
  { id: "annuaires", icone: "build" },
  { id: "parutions", icone: "news" },
  { id: "reseaux", icone: "globe" },
];

export function CorpsRetrouvez2027() {
  return (
    <CadrePage2027 cle={CLE}>
      <FeuillePage2027 cle="retrouvez" />
      <JsonLd graphe={jsonLdRetrouvez2027()} />

      {/* 1. Héros */}
      <section className="rt-hero" aria-labelledby="hero-heading">
        <div className="p27-in rt-hero-in">
          <div className="rt-tx">
            <FilAriane items={FIL} />
            <p className="rt-chip">{PASTILLE}</p>
            <Titre niveau={1} id="hero-heading" texte={H1} />
          </div>
          <figure className="rt-vis">
            <VisuelReseau etiquettes={ETIQUETTES_VISUEL} />
          </figure>
          <div className="rt-act">
            <p className="rt-appui">{APPUI}</p>
            <a className="p27-btn" href="#ou-nous-trouver">
              {BOUTON_HERO}
            </a>
          </div>
        </div>
      </section>

      {/* 2. Où nous trouver */}
      <Section fond="sable" id="ou-nous-trouver" etiquette="t-ou">
        <div className="rt-tete">
          <Titre niveau={2} id="t-ou" texte={OU.titre} />
          <div className="rt-bref">
            <p className="rt-bref-t">{TITRE_EN_BREF}</p>
            <p data-en-bref>{EN_BREF}</p>
          </div>
        </div>
        {GROUPES.map((g) => (
          <div className="rt-groupe" key={g.id}>
            <h3>
              <Pic nom={g.icone} />
              {OU.groupes[g.id]}
            </h3>
            <ul className="rt-cartes">
              {FICHES.filter((f) => f.groupe === g.id).map((f) => {
                const enLigne = f.statut === "en-ligne" && f.url !== null;
                return (
                  <li key={f.id} className={enLigne ? "rt-carte rt-on" : "rt-carte"}>
                    <span className="rt-pastille" aria-hidden="true">
                      {f.nom.replace(/^Les\s+/, "").charAt(0)}
                    </span>
                    <h4>
                      {f.nom}{" "}
                      <span className={enLigne ? "rt-statut rt-on" : "rt-statut"}>
                        {STATUT[f.statut]}
                      </span>
                    </h4>
                    <p>{f.texte}</p>
                    {enLigne ? (
                      <a
                        className="rt-lien"
                        href={f.url as string}
                        target="_blank"
                        rel="noopener external"
                      >
                        {LIBELLE_LIEN[g.id]}
                        <span className="rt-sr"> {f.nom} (nouvel onglet)</span>
                        <Pic nom="ext" />
                      </a>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </Section>

      {/* 3. Technologies */}
      <Section id="technologies" etiquette="t-tech">
        <Titre niveau={2} id="t-tech" texte={TECH.titre} />
        <ul className="rt-techs">
          {TECHNOLOGIES.map((t) => (
            <li key={t.nom} className="rt-tech">
              <b>{t.nom}</b>
              <span>{t.role}</span>
              <small>{t.editeur}</small>
            </li>
          ))}
        </ul>
        <p className="rt-mention">{TECH.mention}</p>
      </Section>

      {/* 4. Codes demandés par les annuaires */}
      <Section fond="sable" id="codes" etiquette="t-codes">
        <div className="rt-split">
          <Titre niveau={2} id="t-codes" texte={CODES_TXT.titre} />
          <div>
            <p className="rt-note">{CODES_TXT.intro}</p>
            {CODES.map((c) => (
              <div className="rt-codebloc" key={c.id}>
                <h3>{c.annuaire}</h3>
                <p className="rt-code">
                  <code>{extraitCode(c)}</code>
                </p>
                {c.actif ? (
                  <p className="rt-note">
                    <a className="rt-lien-sec" href={c.url} target="_blank" rel="noopener">
                      {c.texteLien}
                    </a>
                  </p>
                ) : (
                  <p className="rt-note">{CODES_TXT.apres}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </Section>

      {/* 5. Questions */}
      <Section id="faq" etiquette="t-faq">
        <div className="rt-faq-g">
          <Titre niveau={2} id="t-faq" texte={TITRE_FAQ} />
          <div className="rt-faq">
            <Faq id="faq-retrouvez" questions={FAQ} premiereOuverte />
          </div>
        </div>
      </Section>

      {/* 6. Dernier écran */}
      <Section fond="mocha" id="appel-final" etiquette="t-fin">
        <div className="rt-fin">
          <Titre niveau={2} id="t-fin" large texte={FIN.titre} />
          <p>{FIN.texte}</p>
          <a className="p27-btn" href={FIN.href}>
            {FIN.bouton}
          </a>
          <p className="p27-micro">{FIN.micro}</p>
          <p className="rt-fin-q">
            Une question{"\u202f"}?{" "}
            <Link className="rt-lien-sec" href={FIN.contact.href} prefetch={false}>
              {FIN.contact.libelle}
            </Link>
            .
          </p>
        </div>
      </Section>

      <section className="rt-prod" aria-label="Production de la page">
        <div className="p27-in">
          <p>
            Rédigé par l’équipe Axion-IA.com avec l’aide d’une IA, sous la responsabilité de
            Williams Jullin,{" "}
            <Link className="rt-lien-sec" href="/fr/equipe/williams" prefetch={false}>
              fondateur
            </Link>
            . Mis à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.
          </p>
        </div>
      </section>
    </CadrePage2027>
  );
}
