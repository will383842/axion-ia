/**
 * Corps de la page « QR code inactif » v2027, SERVEUR, sans JavaScript client. La route `/qr/<slug>` est un gestionnaire
 * de route (pas de layout) : `html-qr.tsx` en fait un document complet.
 */
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import {
  AUTRES,
  BOUTONS,
  CLE_PAGE,
  EMAIL,
  H1,
  KICK,
  LOGO,
  PHRASE,
  PIED,
  TITRE_AUTRES,
} from "./contenu-2027";

export function PageQrInactif() {
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle="landings-portes" />
      <header className="lp-tete">
        <div className="p27-in">
          <a className="lp-logo" href={LOGO.href}>
            {/* eslint-disable-next-line @next/next/no-img-element -- document autonome : même balisage que `html-qr.tsx` */}
            <img src={LOGO.src} alt={LOGO.alt} width={LOGO.largeur} height={LOGO.hauteur} />
          </a>
        </div>
      </header>
      <main>
        <section className="lp-hero" aria-labelledby="lp-h1">
          <div className="p27-in">
            <p className="lp-kick">{KICK}</p>
            <Titre niveau={1} id="lp-h1" texte={H1} large />
            <p className="lp-lead">{PHRASE}</p>
            <a className="p27-btn lp-cta" href={BOUTONS.principal.href}>
              {BOUTONS.principal.libelle}
            </a>
            <p className="lp-aide">
              <a href={BOUTONS.secondaire.href}>{BOUTONS.secondaire.libelle}</a>
            </p>
          </div>
        </section>
        <Section fond="sable" id="autres" etiquette="lp-t-autres">
          <Titre niveau={2} id="lp-t-autres" texte={TITRE_AUTRES} />
          <ul className="lp-liens">
            {AUTRES.map((l) => (
              <li key={l.href}>
                <a href={l.href}>{l.libelle}</a>
              </li>
            ))}
          </ul>
        </Section>
      </main>
      <footer className="lp-pied">
        <div className="p27-in">
          <ul className="lp-liens">
            {PIED.map((l) => (
              <li key={l.href}>
                <a href={l.href}>{l.libelle}</a>
              </li>
            ))}
            <li>
              <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
            </li>
          </ul>
        </div>
      </footer>
    </CadrePage2027>
  );
}
