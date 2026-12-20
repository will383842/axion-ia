/**
 * « Combien coûte un audit IA ? » v2027 : composant SERVEUR, aucun JavaScript client. Rendu seulement si
 * `pageNouvelle("prix-audit-ia", locale)`. Le seul prix affiché est celui de la Journée IA, lu dans `pricing.ts`.
 * CSS : `public/refonte/pages/audit.css` (partagée avec les autres pages de l'audit, sous `.p27`).
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FaqPliee } from "@/components/pages-2027/offres/PliTel";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { AppelHero, FinIllustree, VisuelHero } from "../../audit/_v2027/niveau-2027";
import { EchellePrix, Pic } from "../../audit/_v2027/visuels";
import {
  APPUI,
  CHEMIN,
  CLE_PAGE,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  DEVIS,
  DISQUE,
  EN_BREF,
  FAQ,
  FAQ_TITRE,
  FIL,
  FIN,
  H1,
  LIEN_DETAIL,
  NOTE_TVA,
  PRIX_HT,
  PRIX_SEUL,
} from "./contenu-2027";
import { jsonLdPrixAuditIa2027 } from "./jsonld-2027";

const ICONES = ["audit", "echange", "plan"] as const;

export function CorpsPrixAuditIa2027() {
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle="audit" />
      <section className="au-hero" aria-labelledby="hero-heading" data-chemin={CHEMIN}>
        <div className="p27-in au-hero-in">
          <div className="au-hero-t">
            <FilAriane items={FIL} />
            <Titre niveau={1} texte={H1} id="hero-heading" />
            <p className="au-appui">{APPUI}</p>
            <AppelHero depuis="prix-audit-ia-hero" />
            <div className="au-bref">
              <p className="au-bref-t">En bref</p>
              <p data-en-bref>{EN_BREF}</p>
            </div>
          </div>
          <VisuelHero
            fichier="carte-journee-ia.svg"
            sur={
              <div className="au-prix au-vis-sur" role="img" aria-label={DISQUE.legende}>
                <span className="au-fiche-k">{DISQUE.k}</span>
                <span className="au-prix-big">{PRIX_SEUL}</span>
                <span className="au-prix-ht">{DISQUE.ht}</span>
                <span className="au-prix-s">{DISQUE.s}</span>
              </div>
            }
          />
        </div>
      </section>

      <Section fond="sable" id="devis" etiquette="t-dev">
        <div className="au-split">
          <div>
            <Titre niveau={2} texte={DEVIS.titre} id="t-dev" />
            <p className="au-lead">{DEVIS.lead}</p>
            <nav className="au-voisines" aria-label="Les prestations sur devis">
              {DEVIS.liens.map((l, i) => (
                <Link key={l.href} href={l.href} prefetch={false}>
                  <Pic nom={ICONES[i] ?? "plan"} />
                  {l.nom}
                </Link>
              ))}
            </nav>
          </div>
          <EchellePrix
            legende={DEVIS.echelle.legende}
            prix={PRIX_HT}
            nomFixe={DEVIS.echelle.fixe}
            lignes={DEVIS.echelle.lignes}
          />
        </div>
      </Section>

      <Section id="questions" etiquette="t-faq">
        <Titre niveau={2} large texte={FAQ_TITRE} id="t-faq" />
        <FaqPliee id="faq-prix-audit-ia" questions={FAQ} />
        <p className="au-note">
          {NOTE_TVA}{" "}
          <Link href={LIEN_DETAIL.href} prefetch={false}>
            {LIEN_DETAIL.nom}
          </Link>
        </p>
        <p className="au-maj">
          Page mise à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time> ·{" "}
          <Link href="/fr/equipe/williams" prefetch={false}>
            Williams Jullin
          </Link>
          , fondateur d’Axion-IA.com
        </p>
      </Section>

      <FinIllustree titre={FIN.titre} liens={FIN.liens} depuis="prix-audit-ia-fin" />
      <JsonLd graphe={[...jsonLdPrixAuditIa2027()]} />
    </CadrePage2027>
  );
}
