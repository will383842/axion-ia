import type { ReactNode } from "react";

import { Coquille } from "../../Coquille";
import { ADRESSE_CONTACT } from "../../textes";
import { BoutonPrincipal } from "../blocs/BoutonPrincipal";
import { Carte } from "../blocs/Carte";
import { TEXTES_ACCES } from "../textes-v10/acces";

/** Coquille d'un écran d'accès : un titre, une phrase de 18 px, puis les actions. Serveur. */
export function EcranAcces({
  titre,
  phrase,
  children,
  integre = false,
}: {
  titre: string;
  phrase?: string;
  children?: ReactNode;
  /** Vrai : l'écran est posé dans une page qui a déjà sa coquille (pas de second bandeau). */
  integre?: boolean;
}) {
  const carte = (
    <Carte className="mt-4 p-6 sm:p-8">
      <h1 className="text-fg text-[28px] leading-tight font-extrabold sm:text-[36px]">{titre}</h1>
      {phrase ? <p className="text-fg-soft mt-3 text-[18px] leading-relaxed">{phrase}</p> : null}
      <div className="mt-6 flex flex-col gap-3">{children}</div>
    </Carte>
  );
  return integre ? carte : <Coquille>{carte}</Coquille>;
}

/** Action secondaire : bord brique, 56 px de haut. Un lien. */
export function BoutonSecondaire({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="border-terracotta text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[56px] items-center justify-center rounded-xl border-2 px-6 text-[17px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
    >
      {children}
    </a>
  );
}

/** Lien discret « Besoin d'aide ? » ou « Nous écrire » : 48 px de haut. */
export function LienDiscret({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="text-terracotta-deep inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4"
    >
      {children}
    </a>
  );
}

export const MAILTO_CONTACT = `mailto:${ADRESSE_CONTACT}`;

/** « Ce lien ne fonctionne pas. » : lien mal formé ou inconnu, la même page neutre. */
export function LienMalForme() {
  const t = TEXTES_ACCES.malForme;
  return (
    <EcranAcces titre={t.titre} phrase={t.phrase}>
      <BoutonPrincipal href="/apporteur/dossier/retrouver">{t.retrouver}</BoutonPrincipal>
      <LienDiscret href={MAILTO_CONTACT}>{TEXTES_ACCES.nousEcrire}</LienDiscret>
    </EcranAcces>
  );
}
