// Gabarits d'e-mail — les 44, groupés, avec leur déclencheur.
//
// ## Le défaut que cette page ferme
//
// Les 44 gabarits vivaient déjà au même endroit dans le code. Ce qui manquait
// n'était pas la centralisation, c'était la VISIBILITÉ : pour savoir à quoi
// ressemblait un e-mail il fallait se l'envoyer, et pour savoir quand il
// partait il fallait chercher son appelant. Personne ne le faisait — d'où cinq
// gabarits qui ont cessé d'être envoyés sans que ça se voie, et une refonte de
// charte qui a mis des semaines à être constatée.
//
// ## 🔑 CETTE PAGE NE PORTE AUCUNE LISTE
//
// Elle dérive de `CATALOGUE`, dont l'exhaustivité est garantie par le type
// (`Record<EmailJobName, …>`). Un gabarit ajouté à l'union sans fiche ne
// compile pas ; un gabarit ajouté avec sa fiche apparaît ici sans qu'on touche
// à ce fichier. Une page qui porterait sa propre liste serait fausse au premier
// ajout, et personne ne le verrait.
//
// ## Zéro JavaScript
//
// La barre de catégories est faite d'ancres, pas d'état : elle fonctionne sans
// hydratation, et ne coûte rien au budget de la console. Même doctrine que le
// sélecteur de créneaux (ADR 0038).
//
// ## Textes des formateurs indépendants (M1, lot A)
//
// Un encart dit combien de textes formateurs (gabarits et variantes) sont validés,
// les liste, et donne au super-admin « valider tous les textes formateurs d'un
// coup », avec case de confirmation. C'est le seul composant client de la page.
//
// FR uniquement (admin FR).

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { AdminPageShell, AdminPageHeader, AdminBadge } from "@/components/admin/ui";
import {
  CATALOGUE,
  DORMANTS,
  LIBELLE_CATEGORIE,
  NOMS_GABARITS,
  etatGabarit,
  type CategorieEmail,
} from "@/server/email/apercu/catalogue";
import type { EmailJobName } from "@/server/queue/types";
import { estSuperAdmin } from "@/server/auth/habilitations";
import {
  cleDuTexte,
  estTexteFormateurAValider,
  listeDesTextesAffichee,
  TEXTES_FORMATEURS_A_VALIDER,
} from "@/server/email/textes-formateurs-a-valider";
import { estTexteValide } from "@/server/email/textes-valides";
import { lireEtatsTextes } from "@/server/email/textes-valides-lecture";
import { ESSAIS_APPORTEUR } from "@/server/email/essai-apporteur";
import {
  COMPTEURS_VIDES,
  FENETRE_COMPTEURS_JOURS,
  lireCompteursGabarits,
} from "@/server/email/compteurs-gabarits";

import { BoutonEssaiApporteur } from "./BoutonEssaiApporteur";
import { ValiderTousTextesFormateurs } from "./ValiderTousTextesFormateurs";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Gabarits d'e-mail",
  robots: { index: false, follow: false },
};

/** L'ordre d'affichage des catégories — du plus fréquent au plus rare. */
const ORDRE: ReadonlyArray<CategorieEmail> = [
  "rendez-vous",
  "formation",
  "commerce",
  "recrutement",
  "rgpd",
  "divers",
];

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
}

export default async function GabaritsEmailPage({
  params,
}: PageProps): Promise<React.ReactElement> {
  const { adminPrefix } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);

  // Lot 8A — « à revalider » : validé sur un autre texte que l'actuel, la validation est tombée.
  const registre = await lireEtatsTextes();
  const textesFormateurs = TEXTES_FORMATEURS_A_VALIDER.map((t) => ({
    ...t,
    valide: registre.valides.has(cleDuTexte(t)),
    aRevalider: registre.aRevalider.has(cleDuTexte(t)),
  }));
  const nbARevalider = textesFormateurs.filter((t) => t.aRevalider).length;
  const nbValides = textesFormateurs.filter((t) => t.valide).length;
  const peutValider = estSuperAdmin((session.user as { role?: string }).role);

  // L6b — UNE requête pour tous les gabarits ; `null` = lecture impossible (« — »).
  const compteurs = await lireCompteursGabarits();

  const etatDe = (n: EmailJobName) =>
    etatGabarit(n, estTexteFormateurAValider(n) ? estTexteValide(registre.valides, n) : null);
  const nbActifs = NOMS_GABARITS.filter((n) => etatDe(n) === "actif").length;
  const nbEnAttente = NOMS_GABARITS.filter((n) => etatDe(n) === "en-attente-de-validation").length;
  const groupes = ORDRE.map((cat) => ({
    cat,
    items: NOMS_GABARITS.filter((n) => CATALOGUE[n].categorie === cat),
  })).filter((g) => g.items.length > 0);

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Gabarits d'e-mail"
        description={`Les ${NOMS_GABARITS.length} e-mails que le site peut envoyer, leur rendu réel, et ce qui déclenche chacun.`}
        meta={
          <>
            <AdminBadge tone="neutral">{NOMS_GABARITS.length} gabarits</AdminBadge>
            <AdminBadge tone="success" dot>
              {nbActifs} actifs
            </AdminBadge>
            {DORMANTS.length > 0 ? (
              <AdminBadge tone="warning" dot>
                {DORMANTS.length} en sommeil
              </AdminBadge>
            ) : null}
            {nbEnAttente > 0 ? (
              <AdminBadge tone="warning" dot>
                {nbEnAttente} en attente de validation
              </AdminBadge>
            ) : null}
          </>
        }
      />

      {/* Barre de catégories — ancres pures, aucune hydratation. */}
      <nav
        aria-label="Catégories"
        className="border-border bg-bg/90 sticky top-0 z-10 -mx-1 mb-8 flex flex-wrap gap-1.5 border-b px-1 py-3 backdrop-blur"
      >
        {groupes.map(({ cat, items }) => (
          <a
            key={cat}
            href={`#cat-${cat}`}
            className="border-border text-fg-soft hover:border-border-strong hover:text-fg rounded-lg border px-3 py-1.5 text-xs font-medium transition"
          >
            {LIBELLE_CATEGORIE[cat]}
            <span className="text-fg-muted ml-1.5">{items.length}</span>
          </a>
        ))}
      </nav>

      {DORMANTS.length > 0 ? (
        <div className="border-border bg-sand/40 mb-8 rounded-lg border p-4">
          <p className="text-fg-soft text-sm leading-relaxed">
            <strong className="text-fg font-semibold">
              {DORMANTS.length} gabarits ne partent pas.
            </strong>{" "}
            Ils existent et se maintiennent, mais aucun code ne les envoie, ou leur envoi est coupé
            pour le moment. Ce n&apos;est pas une anomalie en soi — trois d&apos;entre eux attendent
            que Stripe soit rallumé — mais c&apos;est une information que rien n&apos;affichait
            jusqu&apos;ici.
          </p>
        </div>
      ) : null}

      <section
        aria-labelledby="textes-formateurs"
        className="border-border bg-paper mb-8 rounded-lg border p-4"
      >
        <h2 id="textes-formateurs" className="text-fg text-base font-semibold tracking-tight">
          Textes des e-mails aux formateurs indépendants
        </h2>
        <p className="text-fg-soft mt-1 text-sm">
          {nbValides} validé{nbValides > 1 ? "s" : ""} sur {textesFormateurs.length}. Un texte non
          validé ne part jamais. Ouvrez un texte pour le lire, puis le valider (ou retirer sa
          validation) sous son aperçu.
          {nbARevalider > 0
            ? ` ${nbARevalider} texte${nbARevalider > 1 ? "s ont" : " a"} changé depuis sa validation : à revalider, rien n'en part d'ici là.`
            : ""}
        </p>
        <details className="mt-3">
          <summary className="text-primary cursor-pointer text-sm">Voir la liste</summary>
          <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
            {textesFormateurs.map((t) => (
              <li key={cleDuTexte(t)} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={[
                    "size-1.5 shrink-0 rounded-lg",
                    t.valide ? "bg-sage" : "bg-terracotta",
                  ].join(" ")}
                />
                <Link
                  href={`/fr/${adminPrefix}/emails/gabarits/${t.gabarit}${
                    t.variante !== undefined ? `?variante=${t.variante}` : ""
                  }`}
                  className="text-primary hover:underline"
                >
                  <code className="text-[13px]">
                    {t.gabarit}
                    {t.variante !== undefined ? ` · ${t.variante}` : ""}
                  </code>
                </Link>
                <span className="text-fg-muted text-xs">
                  {t.valide ? "validé" : t.aRevalider ? "à revalider (texte changé)" : "non validé"}
                </span>
              </li>
            ))}
          </ul>
        </details>
        {peutValider && nbValides < textesFormateurs.length ? (
          <div className="border-border mt-4 border-t pt-4">
            <ValiderTousTextesFormateurs
              nombre={textesFormateurs.length}
              liste={listeDesTextesAffichee()}
            />
          </div>
        ) : null}
      </section>

      {peutValider ? (
        <section
          aria-labelledby="essai-apporteur"
          className="border-border bg-paper mb-8 rounded-lg border p-4"
        >
          <h2 id="essai-apporteur" className="text-fg text-base font-semibold tracking-tight">
            Essai des e-mails aux apporteurs
          </h2>
          <p className="text-fg-soft mt-1 mb-3 text-sm">
            {ESSAIS_APPORTEUR.map((e) => e.libelle).join(", ")}. Personnes et sommes inventées,
            objet « [ESSAI] ». Les liens vers les pages publiques (réservation, avis, mentions
            légales, réseaux sociaux) restent ; les boutons qui ouvrent un espace personnel mènent à
            la page d&apos;accueil. Aucune pièce jointe. Ils partent à la seule adresse d&apos;essai
            réglée sur le serveur, au plus un lot toutes les dix minutes.
          </p>
          <BoutonEssaiApporteur />
        </section>
      ) : null}

      <div className="space-y-12">
        {groupes.map(({ cat, items }) => (
          <section key={cat} id={`cat-${cat}`} className="scroll-mt-20">
            <div className="mb-4 flex items-baseline gap-3">
              <h2 className="text-fg text-base font-semibold tracking-tight">
                {LIBELLE_CATEGORIE[cat]}
              </h2>
              <span className="text-fg-muted text-xs">{items.length}</span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((nom) => {
                const fiche = CATALOGUE[nom];
                const etat = etatDe(nom);
                const dormant = etat === "en-sommeil";
                const nePartPas = etat !== "actif";
                return (
                  <Link
                    key={nom}
                    href={`/fr/${adminPrefix}/emails/gabarits/${nom}`}
                    className={[
                      "group bg-paper relative flex flex-col rounded-lg border p-4",
                      "hover:border-border-strong transition hover:shadow-sm",
                      nePartPas ? "border-border bg-sand/30" : "border-border",
                    ].join(" ")}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <code className="text-fg text-[13px] leading-tight font-medium">{nom}</code>
                      <span
                        aria-hidden="true"
                        className={[
                          "mt-1 size-1.5 shrink-0 rounded-lg",
                          nePartPas ? "bg-terracotta" : "bg-sage",
                        ].join(" ")}
                      />
                    </div>

                    <p className="text-fg-soft mt-2.5 flex-1 text-[13px] leading-relaxed">
                      {fiche.quand}
                    </p>

                    <p className="text-fg-muted mt-2 text-xs tabular-nums">
                      {compteurs === null
                        ? `${FENETRE_COMPTEURS_JOURS} j : —`
                        : (() => {
                            const c = compteurs.get(nom) ?? COMPTEURS_VIDES;
                            return `${FENETRE_COMPTEURS_JOURS} j : ${c.envoyes} envoyé${c.envoyes > 1 ? "s" : ""} · ${c.echecs} échec${c.echecs > 1 ? "s" : ""} · ${c.rebonds} rebond${c.rebonds > 1 ? "s" : ""}`;
                          })()}
                    </p>

                    <p className="border-border text-fg-muted mt-3 border-t pt-2.5 text-xs">
                      {dormant ? (
                        <span className="text-terracotta-deep font-medium">
                          Rien ne l&apos;envoie
                        </span>
                      ) : nePartPas ? (
                        <span className="text-terracotta-deep font-medium">
                          En attente de validation — rien ne part
                        </span>
                      ) : (
                        <>Pour {fiche.destinataire}</>
                      )}
                    </p>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </AdminPageShell>
  );
}
