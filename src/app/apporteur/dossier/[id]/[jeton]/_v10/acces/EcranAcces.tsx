import type { ReactNode } from "react";

import { MAILTO_CONTACT } from "../../_communs/LienDiscret";
import { TEXTES_ACCES } from "../../_communs/textes-acces";
import { BoutonPrincipal } from "../blocs/BoutonPrincipal";
import { Porte } from "../blocs/dessins";
import { Bandeau } from "../dernieres/Bandeau";
import { CadreSeul } from "../dernieres/CadreSeul";

/** Un écran d'accès au dessin des maquettes : la marque, un bandeau foncé (titre, phrase, actions) et une porte. */
export function EcranAcces({
  titre,
  phrase,
  children,
}: {
  titre: string;
  phrase?: string;
  children?: ReactNode;
}) {
  return (
    <CadreSeul>
      <Bandeau titre={titre} dessin={<Porte />}>
        {phrase ? <p>{phrase}</p> : null}
        <div className="sb-actions">{children}</div>
      </Bandeau>
    </CadreSeul>
  );
}

/** Action secondaire, sur le bandeau foncé. Un lien. */
export function BoutonSecondaire({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="sb-bouton" data-ton="bord">
      {children}
    </a>
  );
}

/** « Ce lien ne fonctionne pas. » : lien mal formé ou inconnu, la même page neutre. */
export function LienMalForme() {
  const t = TEXTES_ACCES.malForme;
  return (
    <EcranAcces titre={t.titre} phrase={t.phrase}>
      <BoutonPrincipal href="/apporteur/dossier/retrouver" variante="safran">
        {t.retrouver}
      </BoutonPrincipal>
      <BoutonSecondaire href={MAILTO_CONTACT}>{TEXTES_ACCES.nousEcrire}</BoutonSecondaire>
    </EcranAcces>
  );
}
