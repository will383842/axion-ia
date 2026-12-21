import Link from "next/link";
import { preload } from "react-dom";

import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { RetraitBloc } from "@/components/score-ia-pme/RetraitBloc";
import { ScoreFlow, type SnapshotComparaison } from "@/components/score-ia-pme/ScoreFlow";
import { construireQuestions } from "@/content/score-ia-pme/questions";
import {
  CRITERES_LIBELLES,
  FAQ,
  METHODE,
  OBSERVATOIRE,
  RETRAIT,
  encadreInformation,
} from "@/content/score-ia-pme/textes";
import { prixJourneeIa } from "@/content/offre";
import { SITE_EDITORIAL_DATE } from "@/lib/seo";
import { LEGAL_IDENTITY_DEFAULTS, resolveLegalIdentity } from "@/lib/legal-identity";
import { POIDS, type CritereId } from "@/lib/score-ia-pme/formule";
import { LIBELLES_SCORE } from "@/lib/score-ia-pme/libelles";
import { lireSnapshotScore } from "@/server/observatoire/score-snapshot";

import type { PageRefonte } from "@/lib/refonte/pages";

import { Icone, Pastille } from "../../contact/_v2027/icones";
import * as c from "./contenu-2027";
import { plagesNiveaux, reponsesDuBareme } from "./formule-2027";
import { jsonLdDiagnostic2027 } from "./jsonld-2027";

/** Clé absente de `pages.ts` tant que la page est éteinte (à y ajouter à l'allumage). */
const CLE = "diagnostic" as PageRefonte;

function dateLisible(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * « Score IA TPE-PME » v2027. Composant serveur ; le questionnaire (`ScoreFlow`), le retrait et l'ajout à l'Observatoire
 * sont les composants EXISTANTS, inchangés : même calcul dans le navigateur, même case de consentement, aucun envoi
 * sans case cochée ET bouton pressé. Seuls les textes des sorties du résultat viennent de `contenu-2027`.
 */
export async function CorpsDiagnostic2027() {
  preload("/refonte/polices/manrope-latin-var.woff2", {
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  });
  const [brut, identite] = await Promise.all([
    lireSnapshotScore().catch(() => null),
    resolveLegalIdentity().catch(() => LEGAL_IDENTITY_DEFAULTS),
  ]);
  const snapshot: SnapshotComparaison | null = brut
    ? {
        genereLe: brut.genereLe,
        global: brut.global,
        parTaille: brut.parTaille,
        parSecteur: brut.parSecteur,
      }
    : null;
  const encadre = encadreInformation(identite.legalName, identite.contactEmail);
  const dateMaj = dateLisible(SITE_EDITORIAL_DATE);

  return (
    <CadrePage2027 cle={CLE}>
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="diagnostic" />
      <JsonLd graphe={jsonLdDiagnostic2027()} />
      <Section fond="peche" etiquette="hero-heading">
        <FilAriane items={c.FIL} />
        <div className="dg-hero">
          <h1 className="p27-h p27-h--1" id="hero-heading">
            <span className="cr-chip">{c.NOM_PUBLIC}</span>
            <span className="cr-sr"> : </span>
            {c.H1.avant}
            <em className="p27-acc">{c.H1.accent}</em>
            {c.H1.apres}
          </h1>
          <p className="cr-appui">{c.APPUI}</p>
          <details className="cr-bref-pl" data-ouvert-ordi="">
            <summary>En bref</summary>
            <p className="cr-bref" data-en-bref>
              {c.EN_BREF}
            </p>
          </details>
          <ul className="dg-chiffres">
            {c.CHIFFRES.map((x) => (
              <li key={x}>
                <Icone nom="coche" />
                {x}
              </li>
            ))}
          </ul>
          <div className="dg-act">
            <a className="p27-btn" href="#questionnaire">
              {c.BOUTON_COMMENCER}
              <Icone nom="fleche" className="cr-go" />
            </a>
            <p className="p27-micro">{c.MICRO_COMMENCER}</p>
          </div>
          <noscript>
            <p className="p27-micro">{c.SANS_SCRIPT}</p>
          </noscript>
        </div>
      </Section>

      <Section fond="sable" id="questionnaire" etiquette="t-questionnaire">
        <h2 className="cr-sr" id="t-questionnaire">
          {c.TITRE_QUESTIONNAIRE}
        </h2>
        <div className="dg-carte">
          <ScoreFlow
            questions={construireQuestions()}
            libellesTaille={LIBELLES_SCORE["companySize"]?.options ?? {}}
            snapshot={snapshot}
            encadre={encadre}
            hrefConfidentialite="/fr/politique-confidentialite#observatoire-ia"
            prixJournee={prixJourneeIa("fr")}
            sorties={c.SORTIES}
          />
        </div>
      </Section>

      <Section etiquette="t-comment">
        <Titre niveau={2} texte={c.TITRE_COMMENT} id="t-comment" />
        <ol className="cr-frise" aria-label="Les trois temps du Score IA TPE-PME">
          {c.ETAPES.map((e, i) => (
            <li key={e}>
              <Pastille nom={(["stylo", "etincelle", "loupe"] as const)[i] ?? "stylo"} />
              <b>{e}</b>
            </li>
          ))}
        </ol>
        <details className="dg-plus" id="methode">
          <summary>{c.RESUME_METHODE}</summary>
          <div className="dg-plus-in">
            <p>{METHODE.mesure}</p>
            <p>{METHODE.conventions}</p>
            <p>{METHODE.taille}</p>
            <p>{METHODE.echantillon}</p>
            <p>{METHODE.officielles}</p>
            <ul>
              {METHODE.liens.map((l) => (
                <li key={l.href}>
                  <a href={l.href} rel="noopener">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
            <h3 id="formule">{METHODE.formuleTitre}</h3>
            <p>{METHODE.formuleIntro}</p>
            <div className="dg-table">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{METHODE.colonnes.critere}</th>
                    <th scope="col">{METHODE.colonnes.poids}</th>
                    <th scope="col">{METHODE.colonnes.reponses}</th>
                  </tr>
                </thead>
                <tbody>
                  {(Object.keys(POIDS) as CritereId[]).map((k) => (
                    <tr key={k}>
                      <th scope="row">{CRITERES_LIBELLES[k]}</th>
                      <td>{POIDS[k]}</td>
                      <td>{reponsesDuBareme(k)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3>{METHODE.niveauxTitre}</h3>
            <ul>
              {plagesNiveaux().map((n) => (
                <li key={n.niveau}>
                  {n.niveau} : de {n.de} à {n.a}
                </li>
              ))}
            </ul>
            <p className="p27-micro">{METHODE.versionLibelle(dateMaj)}</p>
          </div>
        </details>
      </Section>

      <Section fond="sable" etiquette="t-obs" id="observatoire">
        <Titre niveau={2} texte={c.TITRE_OBSERVATOIRE} id="t-obs" />
        <p className="cr-appui">{c.APPUI_OBSERVATOIRE}</p>
        <p>{OBSERVATOIRE.texte}</p>
        <details className="dg-plus" id="retrait">
          <summary>{c.RESUME_RETRAIT}</summary>
          <div className="dg-plus-in">
            <p>{RETRAIT.intro}</p>
            <RetraitBloc />
            <p>
              <Link href="/fr/politique-confidentialite#observatoire-ia" prefetch={false}>
                Politique de confidentialité
              </Link>
            </p>
          </div>
        </details>
      </Section>

      <Section etiquette="t-faq">
        <div className="cr-faq-g">
          <div>
            <Titre niveau={2} texte={c.TITRE_FAQ} id="t-faq" large />
            <p className="p27-micro">
              Mis à jour le <time dateTime={c.DATE_MAJ_ISO}>{c.DATE_MAJ_LISIBLE}</time>
            </p>
          </div>
          <div>
            <Faq id={c.FAQ_ID} questions={FAQ} autresApres={2} />
          </div>
        </div>
      </Section>

      <BandeauNuit titre={c.FINAL.titre} appui={c.FINAL.appui}>
        <Link className="p27-btn" href="/fr/appel" prefetch={false}>
          {c.FINAL.bouton}
          <Icone nom="fleche" className="cr-go" />
        </Link>
        <Link href="/fr/contact" prefetch={false}>
          {c.FINAL.lien}
        </Link>
      </BandeauNuit>
    </CadrePage2027>
  );
}
