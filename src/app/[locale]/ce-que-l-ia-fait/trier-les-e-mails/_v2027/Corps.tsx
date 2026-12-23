/**
 * Cas « Vos e-mails triés par l’IA, vos réponses préparées », corps v2027 : composant SERVEUR, aucun JavaScript client.
 * Rendu seulement si `pageNouvelle("cas-usage", locale)` (aperçu admin, ou clé à « nouvelle »).
 * Le balisage reprend la maquette (`44-cas-usage/maquette-cas-tri-emails.html`, ce qui est dans `<main>`) ; la feuille est
 * `public/refonte/pages/cas-usage-emails.css` (fichier statique, sous `.p27`). Prix, règle et micro-ligne viennent de `commun.tsx`.
 * Les contrôles que la maquette confie au script sont faits sans JavaScript : pause = case à cocher, repliables = CSS.
 */
import type { CSSProperties } from "react";
import Link from "next/link";
import { classeEvenementAppel } from "@/lib/appel/evenement-appel";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";

import {
  CONDITION,
  MICRO_APPEL,
  MentionProduction,
  PRIX_HT,
  PRIX_HT_AFFICHE,
  REGLE_COURTE,
} from "../../_v2027/commun";
import { SpriteEmails } from "./sprite";
import { jsonLdTriEmails2027 } from "./jsonld-2027";

export function CorpsTriEmails2027() {
  return (
    <CadrePage2027 cle="cas-usage">
      <FeuillePage2027 cle="cas-usage-emails" />
      <JsonLd graphe={jsonLdTriEmails2027()} />
      <SpriteEmails />
      <nav className="cu-bc" aria-label="Fil d’Ariane">
        <div className="cu-in">
          <ol>
            <li>
              <Link href="/fr" prefetch={false}>
                Accueil
              </Link>
            </li>
            <li>
              <Link href="/fr/ce-que-l-ia-fait" prefetch={false}>
                Ce que l’IA fait pour vous
              </Link>
            </li>
            <li>
              <span aria-current="page">Trier vos e-mails</span>
            </li>
          </ol>
        </div>
      </nav>
      <section className="cu-hero" aria-labelledby="hero-heading">
        <div className="cu-in cu-hero__g">
          <div className="cu-hero__tx">
            <p className="cu-chip cu-d cu-em-chip">
              <Link href="/fr/ce-que-l-ia-fait#par-fonction" prefetch={false}>
                Gestion administrative
              </Link>{" "}
              <i>·</i>
              {" Tous secteurs"}
            </p>
            <h1 className="cu-h1" id="hero-heading">
              {"Vos e-mails triés par l’IA, "}
              <span className="cu-acc">vos réponses préparées</span>
            </h1>
            <div className="cu-bref">
              <p data-en-bref>
                {
                  "Pour les entreprises, partout en France, Axion-IA.com classe vos e-mails par sujet et par urgence, puis prépare des brouillons de réponse. Vous relisez chaque brouillon et vous validez avant tout envoi\u00a0: rien ne part sans vous."
                }
              </p>
            </div>
            <div className="cu-act">
              <Link
                className={`cu-btn ${classeEvenementAppel("cas-tri-emails")}`}
                href="/fr/appel"
                prefetch={false}
              >
                {"Réserver un appel "}
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-arrow" />
                </svg>
              </Link>
              <p className="cu-micro">{MICRO_APPEL}</p>
            </div>
          </div>
          <figure className="cu-hero__vis">
            <picture>
              <source
                media="(max-width:767px)"
                srcSet="/refonte/pages/cas-usage/hero-tri-emails-mobile.svg"
                width="780"
                height="720"
              />
              <img
                src="/refonte/pages/cas-usage/hero-tri-emails-1200.svg"
                width="1200"
                height="630"
                alt={
                  "Schéma\u00a0: des e-mails en désordre passent par l’IA et ressortent classés en trois groupes, dont un groupe de brouillons à relire."
                }
                fetchPriority="high"
              />
            </picture>
          </figure>
        </div>
      </section>
      <section className="cu-sec cu-sec--sable" aria-labelledby="h-sit">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-sit">
              {"Votre boîte "}
              <span className="cu-acc">déborde-t-elle</span>
              {"\u00a0?"}
            </h2>
          </div>
          <ul className="cu-em-tu">
            <li>
              <span className="cu-card__pic" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-inbox" />
                </svg>
              </span>
              Clients, factures et publicités arrivent mêlés.
            </li>
            <li>
              <span className="cu-card__pic" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-bell" />
                </svg>
              </span>
              Une relance se noie sous les lettres d’information.
            </li>
            <li>
              <span className="cu-card__pic" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-pen" />
                </svg>
              </span>
              {"Horaires, pièces à fournir\u00a0: mêmes phrases, sans fin."}
            </li>
            <li>
              <span className="cu-card__pic" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-people" />
                </svg>
              </span>
              Chacun suppose qu’un autre a répondu.
            </li>
          </ul>
        </div>
      </section>
      <section className="cu-sec cu-mocha" aria-labelledby="h-ia">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-ia">
              {"Que fait l’IA dans votre "}
              <span className="cu-acc">boîte</span>
              {"\u00a0?"}
            </h2>
          </div>
          <ul className="cu-em-flux" aria-label="Le principe en trois temps">
            <li>
              <span className="cu-action__n" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-mail" />
                </svg>
              </span>
              Classe chaque message par sujet et par urgence.
            </li>
            <li className="cu-em-fl" aria-hidden="true">
              <svg aria-hidden="true" focusable="false">
                <use href="#ic-arrow" />
              </svg>
            </li>
            <li>
              <span className="cu-action__n" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-pen" />
                </svg>
              </span>
              Prépare un brouillon de réponse à relire.
            </li>
            <li className="cu-em-fl" aria-hidden="true">
              <svg aria-hidden="true" focusable="false">
                <use href="#ic-arrow" />
              </svg>
            </li>
            <li className="cu-em-ok">
              <span className="cu-action__n" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-check" />
                </svg>
              </span>
              Vous validez chaque brouillon avant tout envoi.
            </li>
          </ul>
          <details className="cu-plus cu-em-mocha-det">
            <summary>Les actions</summary>
            <div className="cu-plus__c">
              <ul className="cu-actions cu-rail">
                <li className="cu-action">
                  <span className="cu-action__n" aria-hidden="true">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-mail" />
                    </svg>
                  </span>
                  <p className="cu-action__t">Classe chaque message par sujet et par urgence</p>
                  <p className="cu-valid">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-check" />
                    </svg>
                    <span>
                      <b>{"Vous validez\u00a0:"}</b>
                      {" les catégories, choisies au départ\u00a0; rien n’est supprimé."}
                    </span>
                  </p>
                </li>
                <li className="cu-action">
                  <span className="cu-action__n" aria-hidden="true">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-pen" />
                    </svg>
                  </span>
                  <p className="cu-action__t">Prépare un brouillon de réponse</p>
                  <p className="cu-valid">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-check" />
                    </svg>
                    <span>
                      <b>{"Vous validez\u00a0:"}</b>
                      {" chaque brouillon, avant tout envoi."}
                    </span>
                  </p>
                </li>
                <li className="cu-action">
                  <span className="cu-action__n" aria-hidden="true">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-list" />
                    </svg>
                  </span>
                  <p className="cu-action__t">Écrit la synthèse du matin</p>
                  <p className="cu-valid">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-check" />
                    </svg>
                    <span>
                      <b>{"Vous validez\u00a0:"}</b>
                      {" ce qui passe en premier."}
                    </span>
                  </p>
                </li>
                <li className="cu-action">
                  <span className="cu-action__n" aria-hidden="true">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-people" />
                    </svg>
                  </span>
                  <p className="cu-action__t">Oriente vers la bonne personne</p>
                  <p className="cu-valid">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-check" />
                    </svg>
                    <span>
                      <b>{"Vous validez\u00a0:"}</b>
                      {" la règle d’orientation."}
                    </span>
                  </p>
                </li>
                <li className="cu-action">
                  <span className="cu-action__n" aria-hidden="true">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-shield" />
                    </svg>
                  </span>
                  <p className="cu-action__t">Met à part ce qui est délicat</p>
                  <p className="cu-valid">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-check" />
                    </svg>
                    <span>
                      <b>{"Vous validez\u00a0:"}</b>
                      {" la liste des sujets réservés à une personne."}
                    </span>
                  </p>
                </li>
              </ul>
            </div>
          </details>
        </div>
      </section>
      <section className="cu-sec cu-verif" aria-labelledby="h-ver">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-ver">
              {"Comment l’IA "}
              <span className="cu-ins">trie-t-elle</span>
              {" vos "}
              <span className="cu-acc">e-mails</span>
              {"\u00a0?"}
            </h2>
          </div>
          <div className="cu-em-vg">
            <figure
              className="cu-em-demo"
              data-demo
              role="group"
              aria-label={
                "Démonstration animée sur des données fictives\u00a0: quatre e-mails classés par urgence, la synthèse du matin et un brouillon de réponse que vous validez"
              }
            >
              <div className="cu-em-demo__rub">
                <span>Données fictives, démonstration</span>
                <label className="cu-em-pause cu-pause">
                  <input className="cu-pause-in" type="checkbox" />
                  <span className="cu-pause-off">Pause</span>
                  <span className="cu-pause-reprise">Reprendre</span>
                </label>
              </div>
              <div className="cu-em-demo__zone">
                <div className="cu-em-dz">
                  <p className="cu-em-syn">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#ic-list" />
                    </svg>
                    <span>{"Synthèse du matin\u00a0: 1 urgent, 1 réponse"}</span>
                  </p>
                  <div
                    className="cu-em-r cu-em-r--m"
                    style={{ top: "72px", "--c": "var(--cu-brique)" } as CSSProperties}
                  >
                    <span>Livraison en retard</span>
                    <em className="cu-em-t">Urgent</em>
                  </div>
                  <div
                    className="cu-em-r cu-em-r--m"
                    style={{ top: "126px", "--c": "var(--color-pep-vert)" } as CSSProperties}
                  >
                    <span>{"Rendez-vous jeudi\u00a0?"}</span>
                    <em className="cu-em-t">À répondre</em>
                  </div>
                  <div className="cu-em-r" style={{ top: "180px" }}>
                    <span>Facture du mois</span>
                    <em className="cu-em-t">Compta</em>
                  </div>
                  <div className="cu-em-r" style={{ top: "234px" }}>
                    <span>Lettre d’information</span>
                    <em className="cu-em-t">Info</em>
                  </div>
                  <div className="cu-em-bro">
                    <b>Brouillon prêt</b>
                    <p>{"Jeudi 14\u00a0h, ça vous va\u00a0?"}</p>
                    <span className="cu-em-ok">
                      <svg aria-hidden="true" focusable="false">
                        <use href="#ic-check" />
                      </svg>
                      Vous validez
                    </span>
                  </div>
                </div>
              </div>
            </figure>
            <details className="cu-plus">
              <summary>Limites</summary>
              <div className="cu-plus__c">
                <dl className="cu-meta">
                  <div>
                    <dt>Données</dt>
                    <dd>{"Fictives\u00a0: boîte et messages inventés"}</dd>
                  </div>
                </dl>
                <div className="cu-bilan">
                  <div className="cu-bilan__c cu-bilan__c--ok">
                    <h3 className="cu-h3">
                      <svg aria-hidden="true" focusable="false">
                        <use href="#ic-check" />
                      </svg>
                      Ce que la démonstration illustre
                    </h3>
                    <p>
                      Un classement par urgence, une synthèse lisible d’un coup d’œil et un
                      brouillon à relire, rangé à part.
                    </p>
                  </div>
                  <div className="cu-bilan__c cu-bilan__c--rep">
                    <h3 className="cu-h3">
                      <svg aria-hidden="true" focusable="false">
                        <use href="#ic-pen" />
                      </svg>
                      Ce qui peut demander une reprise
                    </h3>
                    <p>
                      {
                        "Une date promise sans confirmation\u00a0: à corriger par une règle. Un message à deux sujets classé sous un seul\u00a0: à signaler."
                      }
                    </p>
                  </div>
                </div>
              </div>
            </details>
          </div>
        </div>
      </section>
      <section className="cu-sec" aria-labelledby="h-ex">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-ex">
              {"À quoi ressemble un cas "}
              <span className="cu-acc">type</span>
              {"\u00a0?"}
            </h2>
            <p className="cu-pasclient">
              <svg aria-hidden="true" focusable="false">
                <use href="#ic-flag" />
              </svg>
              Exemple type, pas un client
            </p>
          </div>
          <ol className="cu-etapes">
            <li className="cu-etape">
              <span className="cu-etape__n" aria-hidden="true"></span>
              <div className="cu-etape__c">
                <p className="cu-etape__t">Vous donnez l’accès</p>
              </div>
            </li>
            <li className="cu-etape">
              <span className="cu-etape__n" aria-hidden="true"></span>
              <div className="cu-etape__c">
                <p className="cu-etape__t">L’IA classe</p>
              </div>
            </li>
            <li className="cu-etape">
              <span className="cu-etape__n" aria-hidden="true"></span>
              <div className="cu-etape__c">
                <p className="cu-etape__t">Elle prépare</p>
              </div>
            </li>
            <li className="cu-etape">
              <span className="cu-etape__n" aria-hidden="true"></span>
              <div className="cu-etape__c">
                <p className="cu-etape__t">Vous relisez, envoyez</p>
              </div>
            </li>
          </ol>
          <div className="cu-em-cas">
            <div>
              <table className="cu-em-apt" aria-label="Avant et après, ligne par ligne">
                <thead>
                  <tr>
                    <th scope="col">Avant</th>
                    <th scope="col">Après</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Messages un par un</td>
                    <td>Synthèse d’abord</td>
                  </tr>
                  <tr>
                    <td>Relance noyée</td>
                    <td>Relances en tête</td>
                  </tr>
                  <tr>
                    <td>Mêmes phrases</td>
                    <td>Brouillon à relire</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="cu-em-cas__d">
              <details data-ouvert-ordi className="cu-plus">
                <summary>Ce que vous gagnez</summary>
                <div className="cu-plus__c">
                  <p className="cu-txt">
                    <b>Boîte lisible.</b>
                    {" Vous voyez ce qui compte avant d’ouvrir un message."}
                  </p>
                  <p className="cu-txt">
                    <b>Réponses prêtes.</b>
                    {" Le brouillon existe déjà\u00a0: il reste à le relire."}
                  </p>
                  <p className="cu-txt">
                    <b>Moins d’oublis.</b>
                    {" Chaque message a une personne désignée, même pendant une absence."}
                  </p>
                  <p className="cu-txt">
                    <b>Ton régulier.</b>
                    {" Des formulations que vous avez validées."}
                  </p>
                </div>
              </details>
              <details className="cu-plus cu-em-out">
                <summary>{"Quels outils faut-il\u00a0?"}</summary>
                <div className="cu-plus__c">
                  <p className="cu-txt">
                    <b>Votre messagerie.</b>
                    {" Outlook, Gmail ou une autre\u00a0: l’IA s’y branche."}
                  </p>
                  <p className="cu-txt">
                    <b>Un assistant.</b>
                    {" Un modèle de langage qui rédige, par exemple ChatGPT, Claude ou Mistral."}
                  </p>
                  <p className="cu-txt">
                    <b>Vos règles écrites.</b>
                    {" Un document partagé que vous relisez et modifiez."}
                  </p>
                </div>
              </details>
            </div>
          </div>
        </div>
      </section>
      <section className="cu-sec cu-mocha" aria-labelledby="h-lim">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-lim">
              {"Le tri des e-mails est-il "}
              <span className="cu-acc">fiable</span>
              {"\u00a0?"}
            </h2>
          </div>
          <ul className="cu-em-lim">
            <li>
              <svg aria-hidden="true" focusable="false">
                <use href="#ic-alert" />
              </svg>
              <span>{"L’IA se trompe parfois\u00a0: vous relisez chaque brouillon."}</span>
            </li>
            <li>
              <svg aria-hidden="true" focusable="false">
                <use href="#ic-lock" />
              </svg>
              <span>
                {"Données personnelles\u00a0: nous précisons par écrit quelles boîtes sont lues."}
              </span>
            </li>
          </ul>
          <details className="cu-plus cu-em-mocha-det">
            <summary>Détails</summary>
            <div className="cu-plus__c cu-em-det cu-em-det--m">
              <p>
                <b>L’IA se trompe parfois.</b>
                {
                  " Un message ambigu peut être mal classé\u00a0: vous relisez. L’IA se trompe avec assurance."
                }
              </p>
              <p>
                <b>Elle ignore l’oral.</b>
                {" Un accord pris au téléphone n’est dans aucun message."}
              </p>
              <p>
                <b>Données personnelles.</b>
                {
                  " Les e-mails en contiennent\u00a0: nous précisons par écrit quelles boîtes sont lues et ce qui est conservé. "
                }
                <Link
                  className="cu-lien cu-lien--sf cu-lien--in"
                  href="/fr/sous-processeurs"
                  prefetch={false}
                >
                  Voir les sous-traitants
                </Link>
                .
              </p>
              <p>
                <b>AI Act.</b>
                {
                  " Former les personnes qui utilisent une IA au travail\u00a0: c’est l’objet de l’après-midi de la Journée IA. "
                }
                <Link
                  className="cu-lien cu-lien--sf cu-lien--in"
                  href="/fr/faq/ai-act-2026"
                  prefetch={false}
                >
                  Voir la FAQ AI Act
                </Link>
                .
              </p>
            </div>
          </details>
        </div>
      </section>
      <section className="cu-sec" aria-labelledby="h-sect">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-sect">
              {"Le tri des e-mails dans votre "}
              <span className="cu-acc">secteur</span>
            </h2>
          </div>
          <div className="cu-em-sc">
            <article>
              <h3 className="cu-h3">
                <Link className="cu-em-hl" href="/fr/secteurs/artisanat_services" prefetch={false}>
                  Artisans et services
                </Link>
              </h3>
              <p className="cu-txt">
                Demandes de devis et de rendez-vous à toute heure, souvent depuis un téléphone.
              </p>
              <details className="cu-plus">
                <summary>Détails</summary>
                <div className="cu-plus__c">
                  <p className="cu-txt">
                    {
                      "Le tri sépare les demandes nouvelles des suivis en cours, et le brouillon reprend vos disponibilités, que vous confirmez. Vigilance\u00a0: une demande de devis reste à vous tant que le prix n’est pas validé par vous."
                    }
                  </p>
                </div>
              </details>
            </article>
            <article>
              <h3 className="cu-h3">
                <Link
                  className="cu-em-hl"
                  href="/fr/secteurs/collectivites_public"
                  prefetch={false}
                >
                  Collectivités publiques
                </Link>
              </h3>
              <p className="cu-txt">
                {
                  "Courriers d’habitants, demandes de pièces, signalements\u00a0: chaque message concerne un service."
                }
              </p>
              <details className="cu-plus">
                <summary>Détails</summary>
                <div className="cu-plus__c">
                  <p className="cu-txt">
                    {
                      "Le tri oriente vers le bon service et prépare un accusé de réception que l’agent relit. Vigilance\u00a0: ces messages contiennent des données personnelles d’administrés, ce qui appelle des accès restreints et un examen préalable."
                    }
                  </p>
                </div>
              </details>
            </article>
          </div>
        </div>
      </section>
      <section className="cu-sec cu-sec--soft" aria-labelledby="h-mep">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-mep">
              {"Combien coûte le tri des "}
              <span className="cu-acc">e-mails</span>
              {"\u00a0?"}
            </h2>
          </div>
          <div className="cu-em-px">
            <div className="cu-em-px__c cu-em-px__c--p">
              <span className="cu-card__pic" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-cal" />
                </svg>
              </span>
              <p className="cu-em-px__t">
                <Link href="/fr/journee-ia" prefetch={false}>
                  Journée IA
                </Link>
              </p>
              <p className="cu-em-px__prix">
                <b>{PRIX_HT_AFFICHE}</b>
              </p>
            </div>
            <div className="cu-em-px__c">
              <span className="cu-card__pic" aria-hidden="true">
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-plug" />
                </svg>
              </span>
              <p className="cu-em-px__t">Mise en place</p>
              <p className="cu-em-px__dv">Sur devis écrit, après la Journée IA</p>
            </div>
          </div>
          <p className="cu-em-gar">
            <svg aria-hidden="true" focusable="false">
              <use href="#ic-shield" />
            </svg>
            <span>{REGLE_COURTE}</span>
          </p>
          <p className="cu-txt cu-em-cond">
            {CONDITION}{" "}
            <Link href="/fr/conditions-generales" prefetch={false}>
              {"Conditions\u00a0: CGV art. 47"}
            </Link>
            .
          </p>
          <details className="cu-voir">
            <summary>{"Comment se fait le devis\u00a0?"}</summary>
            <div className="cu-voir__c">
              <p className="cu-txt">
                {
                  "La mise en place de ce cas se fait sur devis écrit, remis après la Journée IA, avant de commencer. Le devis varie selon le nombre de boîtes lues, la messagerie utilisée et le nombre de règles à écrire avec vous. Délai précisé au devis. "
                }
                <Link
                  className="cu-lien"
                  href="/fr/implementation/par-fonction/administratif"
                  prefetch={false}
                >
                  Voir la mise en place, gestion administrative
                </Link>
                .
              </p>
            </div>
          </details>
        </div>
      </section>
      <section className="cu-sec" aria-labelledby="h-aut">
        <div className="cu-in">
          <nav aria-labelledby="h-aut">
            <div className="cu-tete">
              <h2 className="cu-h2" id="h-aut">
                Autres tâches confiées à l’<span className="cu-acc">IA</span>
              </h2>
            </div>
            <div className="cu-em-au">
              <Link
                className="cu-autre"
                href="/fr/ce-que-l-ia-fait/veille-appels-d-offres"
                prefetch={false}
              >
                <span className="cu-card__pic" aria-hidden="true">
                  <svg aria-hidden="true" focusable="false">
                    <use href="#ic-search" />
                  </svg>
                </span>
                <h3 className="cu-h3">Veille d’appels d’offres</h3>
                <span className="cu-lien" aria-hidden="true">
                  <svg aria-hidden="true" focusable="false">
                    <use href="#ic-arrow" />
                  </svg>
                </span>
              </Link>
              <Link
                className="cu-autre"
                href="/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel"
                prefetch={false}
              >
                <span className="cu-card__pic" aria-hidden="true">
                  <svg aria-hidden="true" focusable="false">
                    <use href="#ic-chart" />
                  </svg>
                </span>
                <h3 className="cu-h3">Chiffres sans Excel</h3>
                <span className="cu-lien" aria-hidden="true">
                  <svg aria-hidden="true" focusable="false">
                    <use href="#ic-arrow" />
                  </svg>
                </span>
              </Link>
            </div>
            <details className="cu-plus">
              <summary>Bientôt</summary>
              <div className="cu-plus__c">
                <p className="cu-txt">
                  {
                    "Exemples en préparation, pas encore en ligne\u00a0: prise de rendez-vous\u00a0; assistant sur votre site, jour et nuit\u00a0; dossiers de subventions."
                  }
                </p>
              </div>
            </details>
            <p className="cu-nous">
              <Link className="cu-lien" href="/fr/ce-que-l-ia-fait" prefetch={false}>
                {"Voir tous les exemples "}
                <svg aria-hidden="true" focusable="false">
                  <use href="#ic-arrow" />
                </svg>
              </Link>
            </p>
          </nav>
        </div>
      </section>
      <section className="cu-sec cu-sec--sable" aria-labelledby="h-faq">
        <div className="cu-in">
          <div className="cu-tete">
            <h2 className="cu-h2" id="h-faq">
              {"Vos questions sur le tri des "}
              <span className="cu-acc">e-mails</span>
            </h2>
          </div>
          <div className="cu-faq">
            <details className="cu-q" name="faq" open>
              <summary>{"L’IA envoie-t-elle un e-mail sans mon accord\u00a0?"}</summary>
              <p className="cu-q__r">
                {
                  "Non, l’IA n’envoie aucun e-mail sans votre accord. Elle prépare des brouillons de réponse, rangés à part, et vous relisez chaque brouillon avant tout envoi. Seul votre envoi fait partir un message\u00a0: rien n’est envoyé, et rien n’est supprimé, sans que vous l’ayez validé dans votre messagerie, Outlook ou Gmail."
                }
              </p>
            </details>
            <details className="cu-q" name="faq">
              <summary>{"Où vont mes e-mails quand l’IA les trie\u00a0?"}</summary>
              <p className="cu-q__r">
                {
                  "Vos e-mails sont des données personnelles\u00a0: avant tout branchement, nous précisons par écrit quelles boîtes sont lues, quels services traitent les messages et ce qui est conservé. La liste des sous-traitants est publique. Les dossiers ou adresses à ne pas lire se décident avec vous avant la mise en place, et vous gardez la main sur ce qui est lu."
                }
              </p>
            </details>
            <details className="cu-q" name="faq">
              <summary>{"Comment l’IA traite-t-elle un message délicat\u00a0?"}</summary>
              <p className="cu-q__r">
                {
                  "Un message délicat est signalé «\u00a0à voir par vous\u00a0» plutôt que classé au hasard. Réclamations, litiges et sujets sensibles restent sans brouillon si vous le demandez. Vous fixez avec nous la liste des sujets réservés, écrite dans un document de règles partagé. Elle reste modifiable à tout moment, et vous restez juge de la réponse à donner."
                }
              </p>
            </details>
            <details className="cu-q" name="faq">
              <summary>
                <span>
                  {"Combien coûte le tri des "}
                  <span className="cu-ins">e-mails</span>
                  {" par l’IA\u00a0?"}
                </span>
              </summary>
              <p className="cu-q__r">
                {"La Journée IA coûte "}
                {PRIX_HT}
                {
                  " et sert à repérer vos gains\u00a0; sa règle de remboursement et sa condition figurent dans le bloc des prix de cette page. La mise en place du tri se fait ensuite sur devis écrit, remis avant de commencer\u00a0: le seul prix public est celui de la Journée IA."
                }
              </p>
            </details>
          </div>
        </div>
      </section>
      <section className="cu-sec cu-brique-sec cu-fin" aria-label="Réserver un appel">
        <div className="cu-in">
          <p className="cu-h2">Une boîte triée, des réponses prêtes à relire.</p>
          <Link
            className={`cu-btn cu-btn--clair ${classeEvenementAppel("cas-tri-emails")}`}
            href="/fr/appel"
            prefetch={false}
          >
            {"Réserver un appel "}
            <svg aria-hidden="true" focusable="false">
              <use href="#ic-arrow" />
            </svg>
          </Link>
          <p className="cu-micro">{MICRO_APPEL}</p>
          <p className="cu-micro">
            {"Une question\u00a0? "}
            <Link href="/fr/contact" prefetch={false}>
              Nous écrire
            </Link>
            .
          </p>
        </div>
      </section>
      <MentionProduction v="cu" />
    </CadrePage2027>
  );
}
