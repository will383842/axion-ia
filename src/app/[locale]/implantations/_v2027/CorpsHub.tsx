/**
 * Hub « La Journée IA partout en France » v2027 (`/fr/implantations`) : composant SERVEUR, aucun JavaScript client.
 * Source : maquette 37-implantations/maquette-implantations-hub.html. Une seule carte de France (`CarteHub` : fond
 * unique et treize repères-liens, cadre sombre de la maquette), treize régions numérotées,
 * villes en pastilles, bande du prix, FAQ en deux colonnes, bandeau de nuit. Régions d'outre-mer : pages inchangées,
 * non citées sur le hub (décision proposée au pilote, voir PR). Grenoble (siège) n'est plus cachée (lot S4) : citable
 * comme siège, jamais comme seule zone (mention d'adresse légale en bas de page).
 */
import Link from "next/link";

import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { REGIONS } from "@/content/regions";
import { getIndexableVillesCore } from "@/content/villes/core";
import { estCitableDansLeMaillage } from "@/content/villes/villes-indexees";
import { aVille, estOutreMer } from "@/content/villes/journee-ia-locale";
import { REGLE_REMBOURSEMENT, remplacerJetons } from "@/content/journee-ia-commun";

import { CarteHub } from "./CarteHub";
import { Feuille, Fil, adresse } from "./commun";
import { ENSUITE, FAQ_HUB, HUB, MOMENTS, ORDRE_REGIONS_HUB, VILLES_HUB } from "./contenu-2027";
import { FlecheIm, PicMoment } from "./icones-im";
import { jsonLdHub } from "./jsonld-2027";

const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Implantations", href: "/implantations" },
] as const;

const PICTOS = ["recherche", "equipe", "drapeau"] as const;

/** « 1 490 € HT » (jeton) coupé en montant et unité, pour la grande bande du prix. */
function montantEtUnite(prix: string): { montant: string; unite: string } {
  const m = /^(.*?)\s*(€\s*HT)$/.exec(prix.replace(/\u00a0|\u202f/g, " ").trim());
  return m ? { montant: m[1]!, unite: m[2]! } : { montant: prix, unite: "" };
}

export function CorpsHub2027() {
  const regions = REGIONS.filter((r) => !estOutreMer(r.slug));
  const regionsAffichees = ORDRE_REGIONS_HUB.flatMap((slug) => {
    const r = regions.find((x) => x.slug === slug);
    return r ? [r] : [];
  });
  const citables = getIndexableVillesCore().filter((v) => estCitableDansLeMaillage(v.slug));
  const villes = VILLES_HUB.flatMap((slug) => {
    const v = citables.find((x) => x.slug === slug);
    return v ? [v] : [];
  });
  const prix = montantEtUnite(remplacerJetons("{{PRIX}}"));
  return (
    <CadrePage2027 cle="implantations">
      <Feuille />
      <JsonLd graphe={jsonLdHub(regions)} />
      <div className="im-pg im-hub">
        <section className="imh-hero" aria-labelledby="hero-heading">
          <div className="p27-in">
            <Fil items={FIL} classe="p27-fil imh-fil" />
            <div className="imh-hero-g">
              <div className="imh-hero-tx">
                <p className="imh-chip">{HUB.entree}</p>
                <Titre
                  niveau={1}
                  id="hero-heading"
                  texte={{
                    avant: "La Journée IA ",
                    accent: "partout",
                    apres: " en France, dans vos locaux",
                  }}
                />
                <p className="imh-st">
                  {HUB.appuiAccroche} <span className="imh-pc">{HUB.appui}</span>
                </p>
                <div className="imh-act">
                  <BoutonAppel
                    depuis="implantations-haut"
                    classe="p27-btn btn-p"
                    fleche={<FlecheIm />}
                  />
                  <a className="imh-lien" href="#regions">
                    Choisir ma région
                  </a>
                  <p className="p27-micro">
                    Un échange, en visio ou par téléphone, gratuit et sans engagement.
                  </p>
                </div>
              </div>
              <div className="imh-hero-carte">
                <CarteHub />
              </div>
            </div>
          </div>
        </section>

        <section className="imh-band" aria-labelledby="journee-titre">
          <div className="p27-in">
            <Titre
              niveau={2}
              id="journee-titre"
              texte={{ avant: "Une journée, ", accent: "chez vous" }}
            />
            <ol className="imh-jour">
              {MOMENTS.map((m, i) => (
                <li key={m.quand}>
                  <span className="imh-jour-i">
                    <PicMoment nom={PICTOS[i] ?? "drapeau"} />
                  </span>
                  <span className="imh-jour-t">
                    <b>{m.quand}</b>
                    <span>{m.titre}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="imh-apres">
              <span>
                <b>Ensuite</b>&nbsp;: {ENSUITE}
              </span>{" "}
              <Link href={adresse("/journee-ia")} prefetch={false} className="imh-lien">
                Voir le déroulé complet <FlecheIm />
              </Link>
            </p>
          </div>
        </section>

        <section className="imh-band imh-sable" id="regions" aria-labelledby="regions-titre">
          <div className="p27-in">
            <Titre niveau={2} id="regions-titre" texte={{ avant: "Votre ", accent: "région" }} />
            <p className="imh-st imh-pc">{HUB.appuiRegion}</p>
            <ul className="imh-regs">
              {regionsAffichees.map((r, i) => (
                <li key={r.slug}>
                  <Link
                    className="imh-reg"
                    href={adresse(`/implantations/${r.slug}`)}
                    prefetch={false}
                  >
                    <span className="imh-reg-n">{i + 1}</span>
                    <span className="imh-reg-t">
                      <b>{r.nameFr}</b>
                      <small>
                        {r.departements.length} département{r.departements.length > 1 ? "s" : ""}
                      </small>
                    </span>
                    <FlecheIm />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {villes.length > 0 ? (
          <section className="imh-band" aria-labelledby="villes-titre">
            <div className="p27-in">
              <Titre niveau={2} id="villes-titre" texte={{ avant: "Votre ", accent: "ville" }} />
              <ul className="imh-villes">
                {villes.map((v) => (
                  <li key={v.slug}>
                    <Link
                      href={adresse(`/implantations/${v.region}/${v.slug}`)}
                      prefetch={false}
                      aria-label={`La Journée IA ${aVille(v.nameFr)}`}
                    >
                      {v.nameFr}
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="imh-apres imh-pc">
                {HUB.communeAbsente}{" "}
                <a className="imh-lien" href="#regions">
                  {HUB.lienRegions}
                </a>
              </p>
            </div>
          </section>
        ) : null}

        <section className="imh-band imh-prix" aria-labelledby="prix-titre">
          <div className="p27-in imh-prix-g">
            <div>
              <p className="imh-gros">
                {prix.montant}
                {prix.unite ? <small> {prix.unite}</small> : null}
              </p>
              <p className="imh-st">La journée, dans vos locaux, partout en France.</p>
            </div>
            <div>
              <Titre
                niveau={2}
                id="prix-titre"
                texte={{
                  avant: `Au moins ${REGLE_REMBOURSEMENT.seuilGainsEur.toLocaleString("fr-FR")} € HT de gains `,
                  accent: "identifiés",
                  apres: " par an",
                }}
              />
              <p className="imh-st">Sinon, la journée est remboursée intégralement.</p>
              <p className="imh-cond">
                {REGLE_REMBOURSEMENT.condition}{" "}
                <Link href={adresse("/conditions-generales#article-47")} prefetch={false}>
                  CGV art. 47
                </Link>
                .
              </p>
            </div>
          </div>
        </section>

        <section className="imh-band imh-faq" aria-labelledby="faq-titre">
          <div className="p27-in imh-faq-g">
            <div className="imh-faq-t">
              <Titre
                niveau={2}
                id="faq-titre"
                texte={{ avant: "Questions sur la Journée IA ", accent: "chez vous" }}
              />
              <div data-en-bref className="imh-bref imh-pc">
                <b>En bref.</b> {HUB.enBref}
              </div>
            </div>
            <Faq id="faq-hub" questions={FAQ_HUB} />
          </div>
        </section>

        <BandeauNuit
          titre={{ avant: "Votre région, votre date : ", accent: "parlons-en", apres: " ?" }}
          appui="Un échange, en visio ou par téléphone, gratuit et sans engagement."
        >
          <BoutonAppel depuis="implantations-bas" classe="p27-btn btn-p" fleche={<FlecheIm />} />
          <Link href={adresse("/contact")} prefetch={false}>
            Une question ? Nous écrire
          </Link>
        </BandeauNuit>
        <p className="imh-legal">{HUB.mentionsLegales}</p>
      </div>
    </CadrePage2027>
  );
}
