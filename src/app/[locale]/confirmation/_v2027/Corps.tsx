import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { PREMIER_CONTACT } from "@/content/offre";

import * as c from "./contenu-2027";
import { Icone, Pastille } from "../../contact/_v2027/icones";

const MAJ = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;

/** « Confirmation » v2027 : serveur seulement. Aucune donnée saisie n'est relue ni affichée (pas de JSON-LD `Order`). */
export function CorpsConfirmation2027({ type }: { type?: string | undefined }) {
  const v = c.VARIANTES[c.typeSur(type)];
  const etapes = v.reponse ? [...c.ETAPES, v.reponse] : [];
  return (
    <CadrePage2027 cle="confirmation">
      <FeuillePage2027 cle="contact-recherche" />
      <Section fond="peche" etiquette="hero-heading">
        <FilAriane items={c.FIL} />
        <div className="cr-conf">
          <span className="cr-coche" aria-hidden="true">
            <Icone nom="coche" />
          </span>
          <Titre
            niveau={1}
            texte={{ avant: `${v.a} `, accent: v.b, apres: "." }}
            id="hero-heading"
          />
          <p className="cr-appui" role="status">
            {v.appui}
          </p>
          {etapes.length > 0 ? (
            <ol className="cr-frise" aria-label="La suite de votre demande">
              {etapes.map((e, i) => (
                <li key={e} className={i === 0 ? "cr-fait" : undefined}>
                  <Pastille nom={c.ICONES_ETAPES[i] ?? "courrier"} />
                  <b>{e}</b>
                  <span className="cr-sr">{i === 0 ? "Fait" : "À venir"}</span>
                </li>
              ))}
            </ol>
          ) : null}
          <div className="cr-presse">
            <Link className="p27-btn" href={c.PRESSE.href} prefetch={false}>
              {c.PRESSE.bouton}
              <Icone nom="fleche" className="cr-go" />
            </Link>
            <p className="p27-micro">Pressé ? {MAJ(PREMIER_CONTACT)}</p>
          </div>
        </div>
      </Section>
      <Section etiquette="t-att">
        <Titre niveau={2} texte={c.TITRE_ATTENDANT} id="t-att" large />
        <ul className="cr-tuiles">
          {c.ENTREES.map((e) => (
            <li key={e.href}>
              <Link className="cr-tuile" href={e.href} prefetch={false}>
                <Pastille nom={e.icone} />
                <span className="cr-autre-t">
                  <b>{e.titre}</b>
                  <span>{e.appui}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="cr-retour">
          <Link href={c.RETOUR.href} prefetch={false}>
            {c.RETOUR.nom}
          </Link>
        </p>
      </Section>
    </CadrePage2027>
  );
}
