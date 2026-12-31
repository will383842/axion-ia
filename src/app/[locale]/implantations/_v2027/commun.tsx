/**
 * Éléments communs des trois corps Implantations v2027 : composants SERVEUR, aucun JavaScript client.
 * Les adresses sont écrites SANS préfixe ; `adresse()` pose `/fr`. Le prix est LU de `journee-ia-commun` (jeton).
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import {
  CHEMIN_JOURNEE_IA,
  REGLE_REMBOURSEMENT,
  remplacerJetons,
} from "@/content/journee-ia-commun";
import { ancresJourneeIa, FORMULE_TARIF_OUTRE_MER } from "@/content/villes/journee-ia-locale";
import { avecEspacesInsecables } from "@/lib/cas-concrets/typographie";

export const CLE_FEUILLE = "implantations";
export const adresse = (href: string): string => `/fr${href === "/" ? "" : href}`;

export function Feuille() {
  // `titres-repli` : repli calibré lettre à lettre (`@font-face` seuls), utilisé par le premier écran.
  return (
    <>
      <FeuillePage2027 cle="titres-repli" />
      <FeuillePage2027 cle={CLE_FEUILLE} />
    </>
  );
}

/** Fil d'Ariane visible. Le BreadcrumbList est émis avec le reste du JSON-LD de la page (un seul exemplaire). */
export function Fil({
  items,
  classe = "p27-fil",
}: {
  items: ReadonlyArray<{ nom: string; href: string }>;
  classe?: string;
}) {
  const dernier = items.length - 1;
  return (
    <nav className={classe} aria-label="Fil d'Ariane">
      <ol>
        {items.map((it, i) => (
          <li key={it.href} aria-current={i === dernier ? "page" : undefined}>
            {i === dernier ? (
              it.nom
            ) : (
              <Link href={adresse(it.href)} prefetch={false}>
                {it.nom}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Lien fléché (texte souligné, cible ≥ 44 px). */
export function LienFleche({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={adresse(href)} prefetch={false} className="im-lien">
      {children}
    </Link>
  );
}

/**
 * Lien vers la page de la Journée IA, avec l'une des deux ancres propres à la page (`ancresJourneeIa`, comme l'ancienne
 * page) : deux pages voisines ne portent pas le même texte de lien.
 */
export function LienJourneeIa({ slug, rang }: { slug: string; rang: 0 | 1 }) {
  const ancre = ancresJourneeIa(slug)[rang];
  return (
    <LienFleche href={CHEMIN_JOURNEE_IA}>
      {ancre.charAt(0).toUpperCase() + ancre.slice(1)}
    </LienFleche>
  );
}

/** Les moments de la journée : liste ordonnée, une carte par moment. */
export function Moments({
  moments,
}: {
  moments: ReadonlyArray<{ quand: string; titre: string; texte?: string }>;
}) {
  return (
    <ol className="im-moments">
      {moments.map((m) => (
        <li key={m.quand}>
          <span className="im-quand">{m.quand}</span>
          <strong>{m.titre}</strong>
          {m.texte ? <span className="im-texte">{m.texte}</span> : null}
        </li>
      ))}
    </ol>
  );
}

/**
 * Bandeau prix et remboursement. Région d'outre-mer : aucun prix, la formule « sur demande » (décision du
 * 17/12/2026) ; la règle de remboursement reste celle du registre, mot pour mot.
 */
export function BandeauPrix({ outreMer }: { outreMer: boolean }) {
  return (
    <div className="im-prix">
      <div>
        <p className="im-prix-v" {...(outreMer ? { "data-formule": "" } : {})}>
          {outreMer ? FORMULE_TARIF_OUTRE_MER : remplacerJetons("{{PRIX}}")}
        </p>
        <p className="im-prix-l">
          {outreMer
            ? "La Journée IA, dans vos locaux, partout en France."
            : "La journée, dans vos locaux, partout en France."}
        </p>
      </div>
      <div>
        <h2 className="im-prix-h">
          Au moins {REGLE_REMBOURSEMENT.seuilGainsEur.toLocaleString("fr-FR")} € HT de gains{" "}
          <em className="p27-acc">identifiés</em> par an
        </h2>
        <p>
          Sinon, la journée est remboursée intégralement. {REGLE_REMBOURSEMENT.condition}{" "}
          <Link href={adresse("/conditions-generales")} prefetch={false} className="im-lien">
            CGV art. 47
          </Link>
          .
        </p>
      </div>
    </div>
  );
}

/** Appel final : le bandeau de nuit commun, un seul bouton « Réserver un appel » + lien d'écriture. */
export function AppelFinal({
  titre,
  depuis,
  titreId,
}: {
  titre: TexteAccent;
  depuis: string;
  titreId: string;
}) {
  return (
    <BandeauNuit
      etiquette={titreId}
      titre={avecEspacesInsecables(titre)}
      appui="Un échange, en visio ou par téléphone, gratuit et sans engagement."
    >
      <BoutonAppel depuis={depuis} />
      <Link href={adresse("/contact")} prefetch={false}>
        Une question ? Nous écrire
      </Link>
    </BandeauNuit>
  );
}

export const LIEN_JOURNEE_IA = adresse(CHEMIN_JOURNEE_IA);
