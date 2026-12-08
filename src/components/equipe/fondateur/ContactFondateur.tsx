import Link from "next/link";
import { T_CORPS } from "@/components/recrutement/rejoindre/echelle";
import { FOUNDER } from "@/lib/brand";
import { FONDATEUR_V8 } from "@/content/equipe/fondateur-v8";
import {
  CLASSE_BOUTON_PRINCIPAL,
  CLASSE_BOUTON_SECONDAIRE,
  CLASSE_H2,
  SectionFondateur,
} from "./briques";

const LIBELLES_PROFILS: Record<string, string> = {
  [FOUNDER.linkedin]: "LinkedIn",
  [FOUNDER.instagram]: "Instagram",
  [FOUNDER.tiktok]: "TikTok",
};

/** Appel final : mêmes boutons que le héros, profils réels, lien discret « Rejoindre l'équipe ». */
export function ContactFondateur() {
  const b = FONDATEUR_V8.contact;
  return (
    <SectionFondateur titreId="t-contact" fond="nuit" bloc="contact">
      <h2 id="t-contact" className={CLASSE_H2}>
        {b.titre}
      </h2>
      <div className="flex flex-wrap gap-2">
        <Link href={FONDATEUR_V8.cta.principal.href} className={CLASSE_BOUTON_PRINCIPAL}>
          {FONDATEUR_V8.cta.principal.libelle}
        </Link>
        <Link href={FONDATEUR_V8.cta.secondaire.href} className={CLASSE_BOUTON_SECONDAIRE}>
          {FONDATEUR_V8.cta.secondaire.libelle}
        </Link>
      </div>
      <p className={`mt-3 ${T_CORPS}`}>
        {FOUNDER.profilsSociaux.map((url, i) => (
          <span key={url}>
            {i > 0 ? " · " : ""}
            <a href={url} rel="noopener me" className="text-pep-fondateur-or">
              {LIBELLES_PROFILS[url] ?? url}
            </a>
          </span>
        ))}
      </p>
      <p className={`mt-3 mb-0 ${T_CORPS} text-white/80`}>
        <Link href={b.rejoindre.href} className="text-white/80">
          {b.rejoindre.libelle}
        </Link>
      </p>
    </SectionFondateur>
  );
}
