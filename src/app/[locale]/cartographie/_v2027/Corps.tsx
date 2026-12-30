import type { CSSProperties } from "react";
import Link from "next/link";
import { CONTENU as JOURNEE } from "../../journee-ia/contenu";
import { Heros2027, dateLongue } from "@/app/[locale]/actualites/_v2027/commun";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  Feuilles2027,
  FinNuit2027,
  Icone2027,
  Scene2027,
} from "@/components/pages-2027/ressources/commun";
import {
  BREF_2027,
  DATE_MAJ_2027,
  FAQ_2027,
  JALONS_2027,
  LIGNE_FINALE_2027,
  NOTE_EXEMPLE_2027,
  NOTE_FICTIF_2027,
  RECU_2027,
  SERVICES_2027,
  SUITE_2027,
} from "./contenu-2027";
import { jsonLdCartographie2027 } from "./jsonld-2027";

/** Cartographie v2027 : corps serveur, texte fixe, aucun JavaScript client. */
export function CorpsCartographie2027() {
  const gains = JOURNEE.accroche.carteDesGains.lignes.slice(0, 3);
  return (
    <CadrePage2027 cle="cartographie">
      <Feuilles2027 />
      <JsonLd graphe={jsonLdCartographie2027()} />
      <Heros2027
        fond="peche"
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Cartographie", href: "/cartographie" },
        ]}
        retour={{ nom: "Accueil", href: "" }}
        titre={{ avant: "Cartographie IA de l’entreprise : ", accent: "où gagner temps et marge" }}
        bref={BREF_2027}
        bas={<p className="ac-pastille">Par vos tâches, pas par un outil</p>}
        maj={
          <>
            Mis à jour le <time dateTime={DATE_MAJ_2027}>{dateLongue(DATE_MAJ_2027)}</time>
          </>
        }
        droite={
          <Scene2027
            nom="audit"
            alt="Illustration : des documents classés sur un bureau, avec un classeur validé par une coche"
            prioritaire
          />
        }
      />

      <Section fond="sable" id="services" etiquette="t-services">
        <Titre niveau={2} texte={{ avant: "Service par ", accent: "service" }} id="t-services" />
        <ul className="gg-svc">
          {SERVICES_2027.map((s) => (
            <li key={s.nom}>
              <Icone2027 nom={s.picto} />
              <b>{s.nom}</b>
              <span>{s.exemple}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="deroule" etiquette="t-deroule">
        <Titre niveau={2} texte={{ avant: "Le ", accent: "déroulé" }} id="t-deroule" />
        <ol className="gg-jalons">
          {JALONS_2027.map((j) => (
            <li key={j.moment}>
              <b>{j.moment}</b>
              <span>{j.texte}</span>
            </li>
          ))}
        </ol>
      </Section>

      <Section fond="sable" id="recu" etiquette="t-recu">
        <Titre niveau={2} texte={{ avant: "Ce que vous ", accent: "recevez" }} id="t-recu" />
        <ul className="ac-pict">
          {RECU_2027.map((r) => (
            <li key={r.titre}>
              <Icone2027 nom={r.picto} />
              <div>
                <b>{r.titre}</b>
                <span>{r.texte}</span>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="exemple" etiquette="t-exemple">
        <Titre niveau={2} texte={{ avant: "Un exemple ", accent: "fictif" }} id="t-exemple" />
        <p className="gg-note">{NOTE_EXEMPLE_2027}</p>
        <ul className="gg-barres">
          {gains.map((g) => (
            <li key={g.libelle}>
              <span>
                {g.libelle} : {g.heures} par semaine
              </span>
              <i style={{ "--l": `${g.largeur}%` } as CSSProperties} aria-hidden="true" />
            </li>
          ))}
        </ul>
        <p className="gg-note">{NOTE_FICTIF_2027}</p>
      </Section>

      <Section fond="sable" id="faq" etiquette="t-faq">
        <Titre
          niveau={2}
          texte={{ avant: "Questions sur la ", accent: "cartographie" }}
          id="t-faq"
        />
        <Faq id="faq-cartographie" questions={FAQ_2027} jsonLd={false} premiereOuverte />
      </Section>

      <Section id="loin" etiquette="t-loin">
        <Titre niveau={2} texte={{ avant: "Pour aller plus ", accent: "loin" }} id="t-loin" />
        <ul className="gg-chips">
          {SUITE_2027.map((l) => (
            <li key={l.href}>
              <Link className="gg-chip" href={l.href} prefetch={false}>
                {l.nom}
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <FinNuit2027
        titre={{ avant: "Une cartographie, ", accent: "dans votre entreprise" }}
        depuis="cartographie"
        ligne={LIGNE_FINALE_2027}
      />
    </CadrePage2027>
  );
}
