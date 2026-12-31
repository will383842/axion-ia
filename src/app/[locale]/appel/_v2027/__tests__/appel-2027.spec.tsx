/**
 * Parcours de rendez-vous v2027 : un H1 par écran, question « Vous êtes… » (CSS `:target`), créneaux = liens vers NOTRE
 * formulaire (aucune donnée saisie dans l'URL), formulaire = contrat serveur (champs, leurre, porte fermée), FAQ visible =
 * FAQPage, valeurs interdites, liens sur disque, aucun `"use client"`, interrupteur dans les pages.
 * Aucun appel à Calendly : les créneaux sont fournis par le test (faux Calendly, jamais de réservation réelle).
 */
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { lienResolu, pageSurDisque } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import {
  CHAMPS,
  CHAMP_LEURRE,
  UN_MOT_MAX,
  validerFormulaire,
} from "@/server/calendly/formulaire-reservation";
import type { CalendlyAvailabilityDay } from "@/server/calendly/availability";

import * as contenu from "../contenu-2027";
import { CorpsAppel2027 } from "../Corps";
import { CorpsConfirme2027, CorpsReserver2027, CorpsReserverPrive2027 } from "../Ecrans";
import { TYPES_RESERVABLES } from "@/server/calendly/types-reservables";
import { creneauLisible2027, heureLisible } from "../composants";
import { jsonLdAppel2027 } from "../jsonld-2027";
import { metaAppel2027, metaConfirme2027, metaReserver2027 } from "../meta-2027";
import { parametresDeLaPorte, porteDemandee } from "../rendre";
import { adresseDeLaPorte, porteDuFormulaire } from "../rendre-reserver";

const DOSSIER = resolve(__dirname, "..");
const ROUTE = resolve(DOSSIER, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");

const JOURS: CalendlyAvailabilityDay[] = Array.from({ length: 6 }, (_, i) => ({
  dateKey: `2026-12-${String(18 + i).padStart(2, "0")}`,
  slots: [
    { startIso: `2026-12-${18 + i}T08:30:00.000Z`, schedulingUrl: "https://calendly.test/x" },
    { startIso: `2026-12-${18 + i}T13:00:00.000Z`, schedulingUrl: "https://calendly.test/x" },
  ],
}));

const SUIVI = {} as Parameters<typeof parametresDeLaPorte>[2];
// La feuille de la page est écrite dans le HTML (`<style>`) : ses sélecteurs ne sont pas du balisage.
const corps = (porte: contenu.Porte, jours: CalendlyAvailabilityDay[] | null = JOURS) =>
  renderToStaticMarkup(
    <>
      {CorpsAppel2027({
        porte,
        jours,
        parametresCreneau: parametresDeLaPorte(porte, "accueil", SUIVI),
        locale: "fr",
      })}
    </>,
  );
const sansFeuille = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, "");
const texteDe = (html: string) =>
  sansFeuille(html)
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");

const action = async (): Promise<void> => {};
const formulaire = (porte: contenu.Porte, extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    <>
      {CorpsReserver2027({
        porte,
        debutIso: "2026-12-18T09:30:00.000Z",
        creneau: creneauLisible2027(new Date("2026-12-18T09:30:00.000Z")),
        questions: [],
        formats: ["visio", "telephone"],
        action,
        locale: "fr",
        champLocale: "locale",
        champLeurre: CHAMP_LEURRE,
        retourAuCalendrier: "/fr/appel",
        champsCaches: { rdv: "diagnostic" },
        ...extra,
      })}
    </>,
  );

describe("écran 1 : « Vous êtes… », créneaux, panneaux", () => {
  it("un seul H1 par porte, marqueurs, pas de balise main, feuille de la famille", () => {
    for (const [porte, h1] of [
      ["rendez-vous", "Réserver un appel"],
      ["demande-diagnostic", "Décrivez d’abord votre besoin"],
    ] as const) {
      const html = corps(porte);
      expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
      expect(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]).trim()).toBe(h1);
      expect(html).toContain('data-page="appel"');
      expect(html).toContain('data-refonte="2027"');
      expect(html).not.toContain("<main");
      expect(html).toContain("/refonte/pages/appel.css");
    }
  });

  it("cinq choix en liens, le client en premier ; « apporteur d'affaires » n'est jamais écrit", () => {
    const html = corps("rendez-vous");
    const nav = html.match(/<nav class="profils"[\s\S]*?<\/nav>/)![0];
    expect([...nav.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1])).toEqual([
      "#creneaux",
      "/fr/presse#presse-form",
      "#candidat",
      "#partenaire",
      "#autre",
    ]);
    const t = texteDe(nav);
    expect(t).toContain("Vous êtes…");
    expect(t).toContain("Une entreprise, une association ou une collectivité");
    expect(t).toContain("Voir les créneaux");
    // Aucune classe de statistiques sur les choix, aucun script.
    expect(nav).not.toMatch(/plausible|<script/);
    expect(texteDe(html)).not.toMatch(/apporteur d.affaires/i);
    expect(html).not.toContain('class="portes"');
    expect(html).not.toContain('class="aig"');
  });

  it("panneaux : bonnes destinations, phrase commune, retour ; ni créneau ni rappel dedans", () => {
    const html = corps("rendez-vous");
    const attendus = {
      candidat: ["/fr/carrieres"],
      partenaire: ["/apporteur/dossier/retrouver", "/fr/devenir-commercial-ia"],
      autre: ["/fr/contact?type=autre"],
    };
    for (const [id, liens] of Object.entries(attendus)) {
      const p = html.match(
        new RegExp(`<section class="carte panneau" id="${id}"[\\s\\S]*?</section>`),
      )![0];
      expect(p).toContain('tabindex="-1"');
      expect(p).toContain(`aria-labelledby="t-${id}"`);
      expect([...p.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1])).toEqual([
        ...liens,
        "#profils",
      ]);
      expect(texteDe(p)).toContain(contenu.AIGUILLE.reserve);
      expect(texteDe(p)).toContain("Changer de réponse");
      expect(p).not.toMatch(/class="hre"|<form/);
    }
  });

  it("« Journaliste » mène droit au formulaire presse : aucun panneau `#presse`", () => {
    for (const porte of ["rendez-vous", "demande-diagnostic"] as const) {
      const html = corps(porte);
      expect(html).toMatch(/<a class="profil" href="\/fr\/presse#presse-form">Journaliste<\/a>/);
      expect(html).not.toMatch(/id="presse"|href="#presse"/);
    }
    // L'ancre visée existe sur la page presse, dans la version actuelle comme dans la v2027.
    for (const f of ["presse/page.tsx", "presse/_v2027/SectionsPlus.tsx"]) {
      expect(readFileSync(resolve(ROUTE, "..", f), "utf8")).toContain('id="presse-form"');
    }
  });

  it("calendrier fermé par défaut (CSS), ouvert par `:target` ou par le serveur si le créneau est périmé", () => {
    const ferme = corps("rendez-vous");
    expect(ferme).toContain(
      'class="carte panneau-creneaux" aria-labelledby="t-creneaux" id="creneaux"',
    );
    expect(ferme).not.toContain(contenu.AIGUILLE.indisponible);
    expect(texteDe(ferme)).toContain(
      "Heure de Paris. Vous pourrez ajouter un mot à l’étape suivante.",
    );
    const ouvert = renderToStaticMarkup(
      <>
        {CorpsAppel2027({
          porte: "rendez-vous",
          jours: JOURS,
          parametresCreneau: "rdv=diagnostic",
          creneauIndisponible: true,
          locale: "fr",
        })}
      </>,
    );
    expect(ouvert).toContain('class="carte panneau-creneaux ouvert"');
    expect(ouvert).toMatch(/<p class="bandeau e" role="status">Ce créneau n’est plus disponible\./);
    const css = readFileSync(
      resolve(__dirname, "../../../../../../public/refonte/pages/appel.css"),
      "utf8",
    );
    expect(css).toContain(".p27 .rdm .panneau,.p27 .rdm .panneau-creneaux{display:none");
    expect(css).toContain(".p27 .rdm .panneau-creneaux:target");
  });

  it("`:has()` reste hors des listes qui ouvrent un panneau (sans lui, toute la règle est rejetée)", () => {
    const css = readFileSync(
      resolve(__dirname, "../../../../../../public/refonte/pages/appel.css"),
      "utf8",
    ).replace(/\/\*[\s\S]*?\*\//g, "");
    const listes = [...css.matchAll(/([^{}]+)\{/g)]
      .map((m) => m[1]!.split(",").map((s) => s.trim()))
      .filter((l) => l.some((s) => /\.panneau(-creneaux)?:target$/.test(s)));
    expect(listes.length).toBeGreaterThan(0);
    for (const l of listes) expect(l.join(",")).not.toContain(":has(");
    expect(css).toContain(".p27 .rdm .panneau-creneaux:has(:target){display:block}");
  });

  it("chaque créneau est un lien vers NOTRE formulaire, avec choix et porte ; aucune iframe, aucun script, aucun Calendly", () => {
    const html = corps("demande-diagnostic");
    const liens = [...html.matchAll(/class="hre" href="([^"]+)"/g)].map((m) =>
      m[1]!.replace(/&amp;/g, "&"),
    );
    expect(liens).toHaveLength(12);
    for (const l of liens) {
      expect(l).toMatch(/^\/fr\/appel\/reserver\?debut=2026-12-\d\d/);
      expect(l).toContain("rdv=diagnostic");
      expect(l).toContain("profil=client");
      expect(l).toContain("porte=demande-diagnostic");
      expect(l).not.toMatch(/@|nom=|email|telephone/);
    }
    expect(html.replace(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g, "")).not.toMatch(
      /<iframe|calendly\.|<script|<form/i,
    );
    expect(corps("rendez-vous")).not.toMatch(/(?:\?|&amp;|&)porte=/);
  });

  it("heure de Paris (jamais celle du serveur) ; quatre jours puis « Jours suivants » natif", () => {
    expect(heureLisible("2026-12-18T08:30:00.000Z")).toBe("09 h 30");
    expect(heureLisible("2026-07-10T08:30:00.000Z")).toBe("10 h 30");
    expect(creneauLisible2027(new Date("2026-12-18T09:00:00.000Z"))).toBe(
      "Vendredi 18 décembre, 10\u00a0h",
    );
    const html = corps("rendez-vous");
    expect(html).toContain("<details");
    expect(html).toContain("Jours suivants");
    expect(html.match(/class="jour"/g)).toHaveLength(6);
  });

  it("sans créneau : « Écrivez-nous », jamais une iframe seule ni un calendrier vide", () => {
    for (const j of [null, []] as const) {
      const html = corps("rendez-vous", j as never);
      expect(texteDe(html)).toContain(contenu.INDISPONIBLE.titre);
      expect(html).toContain(`href="${contenu.INDISPONIBLE.href}"`);
      expect(html).not.toContain('class="hre"');
      expect(html).not.toContain("<iframe");
    }
  });

  it("les paramètres de suivi restent dans chaque lien de créneau", () => {
    const p = parametresDeLaPorte("rendez-vous", "accueil", { utm_source: "linkedin" } as never);
    expect(p).toContain("utm_source=linkedin");
    expect(p).toContain("depuis=accueil");
    expect(p).toContain("profil=client");
  });

  it("quatre questions, toutes repliées", () => {
    expect(contenu.FAQ.map((x) => x.q)).toEqual([
      "L’échange est-il gratuit ?",
      "Faut-il choisir la visio ou le téléphone ?",
      "Que se passe-t-il pendant l’échange ?",
      "Puis-je déplacer ou annuler l’échange ?",
    ]);
    expect(corps("rendez-vous")).not.toMatch(/<details[^>]*name="faq-appel"[^>]*open/);
  });

  it("FAQ visible = FAQPage au caractère près ; WebPage + BreadcrumbList ; aucune durée, note ni avis", () => {
    const html = corps("rendez-vous");
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).trim(),
    );
    expect(visibles).toHaveLength(contenu.FAQ.length);
    const noeuds = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => JSON.parse(m[1]!))
      .flatMap(
        (j) =>
          (j["@graph"] ?? [j]) as {
            "@type": string;
            mainEntity?: { name: string; acceptedAnswer: { text: string } }[];
          }[],
      );
    const faq = noeuds.find((n) => n["@type"] === "FAQPage");
    expect(faq?.mainEntity?.map((q) => q.name)).toEqual(contenu.FAQ.map((q) => q.q));
    expect(faq?.mainEntity?.map((q) => q.acceptedAnswer.text)).toEqual(contenu.FAQ.map((q) => q.r));
    const types = noeuds.map((n) => n["@type"]);
    expect(types).toContain("WebPage");
    expect(types).toContain("BreadcrumbList");
    expect(JSON.stringify(noeuds)).not.toMatch(/AggregateRating|ratingValue|review/i);
    // WebPage + Service (rebranché) : l'ancienne page émettait un Service, la version 2027 l'avait perdu.
    expect(jsonLdAppel2027().map((n) => n["@type"])).toEqual(["WebPage", "Service"]);
    expect(types).toContain("Service");
  });

  it("aucune valeur interdite, aucune durée, aucun prix", () => {
    for (const html of [
      corps("rendez-vous"),
      corps("demande-diagnostic"),
      corps("rendez-vous", null),
    ]) {
      const t = texteDe(html);
      expect(trouverInterdits(t)).toEqual([]);
      expect(t).not.toMatch(/\d\s?min\b|minutes|€|\bPME\b/i);
    }
    expect(trouverInterdits(textesDe(contenu).join(" . "))).toEqual([]);
  });

  it("tous les liens sortants existent (page sur disque ou redirection) et sont relatifs", () => {
    const hrefs = new Set(
      [corps("rendez-vous"), corps("demande-diagnostic")].flatMap((h) =>
        [...h.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!.replace(/&amp;/g, "&")),
      ),
    );
    for (const h of hrefs) {
      if (h.startsWith("#")) continue;
      expect(h.startsWith("/"), h).toBe(true);
      const chemin = h.split(/[?#]/)[0]!;
      if (chemin.startsWith("/apporteur/")) {
        expect(pageSurDisque("src/app", chemin), h).toBe(true);
      } else if (chemin === "/fr/appel/demande-diagnostic") {
        expect(pageSurDisque("src/app/[locale]", "/appel/demande-diagnostic"), h).toBe(true); // segment [type]
      } else {
        expect(lienResolu(chemin.replace(/^\/fr(?=\/|$)/, "") || "/"), h).toBe(true);
      }
    }
  });
});

describe("conformité à la maquette du 19/12 : héros, pictos, textes", () => {
  it("héros : introduction, illustration, pictos de la question", () => {
    const html = corps("rendez-vous");
    expect(texteDe(html)).toContain(
      "Un échange gratuit et sans engagement, en visio ou par téléphone.",
    );
    expect(html).toContain('href="#scene-rdv"');
  });
  it("écran 1 allégé : ni étapes, ni carte équipe, ni liens annexes ; mise à jour au 31 décembre", () => {
    const html = corps("rendez-vous");
    expect(html).not.toContain('class="how"');
    expect(html).not.toContain('class="equipe"');
    expect(html).not.toMatch(/href="\/fr\/(journee-ia|equipe)"/);
    expect(texteDe(html).replace(/\s+\./g, ".")).toContain("Page mise à jour le 31 décembre 2026.");
    expect(html).toContain('<time dateTime="2026-12-31">31 décembre 2026</time>');
  });
  it("coordonnées : ticket de créneau, pictos de champs, titre de la porte 2", () => {
    const html = formulaire("demande-diagnostic");
    expect(html).toContain('class="recap ticket"');
    for (const p of [
      "i-pers",
      "i-entreprise",
      "i-mail",
      "i-tel",
      "i-note",
      "i-cadenas",
      "scene-form",
    ])
      expect(html).toContain(`href="#${p}"`);
    expect(texteDe(html)).toContain("Votre besoin et vos coordonnées");
    expect(texteDe(html)).toContain("Un échange gratuit et sans engagement");
    expect(texteDe(html)).toContain(
      "Vos coordonnées servent à organiser cet échange et à vous recontacter.",
    );
  });
});

describe("écran 2 : le formulaire respecte le contrat serveur", () => {
  it("public : ni carte équipe ni repères ; les étapes restent", () => {
    const html = formulaire("rendez-vous");
    expect(html).not.toContain('class="equipe"');
    expect(html).not.toContain('class="gratuit"');
    expect(html).toContain('class="how"');
  });

  it("sans profil : la question en boutons radio obligatoires, le client en premier ; avec `client` : champ caché", () => {
    const sans = formulaire("rendez-vous");
    const radios = [...sans.matchAll(/<input[^>]*name="profil"[^>]*>/g)].map((m) => m[0]);
    expect(radios.map((r) => r.match(/value="([^"]+)"/)![1])).toEqual([
      "client",
      "presse",
      "candidat",
      "partenaire",
      "autre",
    ]);
    for (const r of radios) expect(r).toContain("required");
    expect(texteDe(sans)).toContain("Vous êtes…");
    const avec = formulaire("rendez-vous", { profil: "client" });
    expect(avec).toMatch(/<input type="hidden" name="profil" value="client"/);
    expect([...avec.matchAll(/<input[^>]*name="profil"/g)]).toHaveLength(1);
  });

  it("refus : le message et le lien de la bonne page, la saisie conservée", () => {
    const html = formulaire("rendez-vous", {
      profil: "candidat",
      erreurs: { [CHAMPS.profil]: contenu.AIGUILLE.reserve },
      valeurs: { [CHAMPS.nom]: "Jeanne Martin" },
    });
    expect(texteDe(html)).toContain(contenu.AIGUILLE.reserve);
    expect(html).toContain('href="/fr/carrieres"');
    expect(html).toContain('value="Jeanne Martin"');
    const absent = formulaire("rendez-vous", { erreurs: { [CHAMPS.profil]: "x" } });
    expect(absent).toContain('href="/fr/appel"');
  });

  it("un H1, un seul <form>, champs aux noms du serveur, entreprise et téléphone obligatoires, mot facultatif à 500", () => {
    const html = formulaire("rendez-vous");
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html.match(/<form[\s>]/g)).toHaveLength(1);
    const champ = (nom: string) =>
      html.match(new RegExp(`<(?:input|textarea|select)[^>]*name="${nom}"[^>]*>`))?.[0] ?? "";
    for (const n of [CHAMPS.nom, CHAMPS.entreprise, CHAMPS.email, CHAMPS.telephone])
      expect(champ(n), n).toContain("required");
    expect(champ(CHAMPS.entreprise)).toContain('autoComplete="organization"');
    expect(champ(CHAMPS.telephone)).toContain('type="tel"');
    expect(champ(CHAMPS.unMot)).not.toContain("required");
    expect(champ(CHAMPS.unMot)).toContain(`maxLength="${UN_MOT_MAX}"`);
    expect(UN_MOT_MAX).toBe(500);
    expect(html.match(/name="format"/g)).toHaveLength(2);
    expect(texteDe(html)).toContain("Un mot sur votre demande (facultatif)");
  });

  it("porte fermée dans un champ caché, créneau caché, leurre présent et hors vue", () => {
    const html = formulaire("demande-diagnostic");
    expect(html).toMatch(/<input type="hidden" name="porte" value="demande-diagnostic"/);
    expect(html).toMatch(/<input type="hidden" name="debut" value="2026-12-18T09:30:00.000Z"/);
    expect(html).toContain(`name="${CHAMP_LEURRE}"`);
    expect(html).toMatch(/aria-hidden="true" class="rd-leurre"/);
    expect(html).toContain('tabindex="-1"');
    // Pas de noValidate : `entreprise` n'est obligatoire que par l'attribut `required` (le serveur la tient pour facultative).
    expect(html).not.toMatch(/<form[^>]*novalidate/i);
    expect(porteDuFormulaire("demande-diagnostic", undefined)).toBe("demande-diagnostic");
    expect(porteDuFormulaire(undefined, "demande-diagnostic")).toBe("demande-diagnostic");
    expect(porteDuFormulaire("<script>", "autre")).toBe("rendez-vous");
    expect(porteDemandee("demande-diagnostic")).toBe("demande-diagnostic");
    expect(porteDemandee("diagnostic")).toBe("rendez-vous");
  });

  it("données personnelles : aucune valeur saisie dans un lien ; aide « pas d'information sensible » ; lien confidentialité ; aucun suivi ajouté", () => {
    const html = formulaire("rendez-vous", {
      valeurs: {
        nom: "Jeanne Martin",
        entreprise: "Atelier Martin",
        email: "jeanne@atelier.test",
        telephone: "+33612345678",
        un_mot: "Un besoin précis",
      },
    });
    for (const m of html.matchAll(/(?:href|action)="([^"]*)"/g)) {
      expect(m[1]).not.toMatch(/Jeanne|Atelier|atelier\.test|612345678|besoin/i);
    }
    const t = texteDe(html);
    expect(t).toContain("Pas d’informations sensibles");
    expect(html).toContain('href="/fr/politique-confidentialite"');
    // Le seul <script> du formulaire est le relais natif de React (formulaire à action serveur), identique à l'ancien.
    expect(html.replace(/<script>addEventListener\("submit"[\s\S]*?<\/script>/, "")).not.toMatch(
      /<script|plausible|gtag|fbq/i,
    );
  });

  it("après un refus : saisie conservée, erreurs au-dessus du champ, bandeau annoncé", () => {
    const html = formulaire("rendez-vous", {
      erreurs: {
        [CHAMPS.entreprise]: "Nom trop long (120 caractères maximum).",
        [CHAMPS.unMot]: "Un peu long : 530 caractères, 500 au maximum. Retirez-en 30.",
      },
      valeurs: { [CHAMPS.nom]: "Jeanne Martin", [CHAMPS.unMot]: "x".repeat(530) },
    });
    expect(html).toContain("2 points à corriger avant d’envoyer.");
    expect(html).toContain('id="entreprise-erreur"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('value="Jeanne Martin"');
    expect(html.match(/role="alert"/g)!.length).toBeGreaterThanOrEqual(3);
  });

  it("une question OBLIGATOIRE de l'événement est posée (jamais de réservation amputée) ; une facultative ne l'est pas", () => {
    const q = (champ: string, requise: boolean) => ({
      libelle: `Question ${champ}`,
      type: "text" as const,
      position: 0,
      requise,
      choix: [],
      autreAutorise: false,
      champ,
    });
    const html = formulaire("rendez-vous", { questions: [q("q0", true), q("q1", false)] });
    expect(html).toContain('name="q0"');
    expect(html).not.toContain('name="q1"');
  });

  const question = (libelle: string, position: number, requise: boolean) => ({
    libelle,
    type: "string" as const,
    position,
    requise,
    choix: [],
    autreAutorise: false,
    champ: `q${position}`,
  });

  it("public : « Votre site web » facultative est posée après l'entreprise, sans `required`", () => {
    const html = formulaire("rendez-vous", {
      questions: [question("Votre site web", 3, false)],
    });
    const saisieSite = html.match(/<input[^>]*name="q3"[^>]*>/)?.[0] ?? "";
    expect(saisieSite).toContain('type="text"');
    expect(saisieSite).toContain('inputMode="url"');
    expect(saisieSite).toContain('autoComplete="url"');
    expect(saisieSite).not.toContain("required");
    expect(html.indexOf('name="q3"')).toBeGreaterThan(html.indexOf('name="entreprise"'));
    expect(html.indexOf('name="q3"')).toBeLessThan(html.indexOf('name="email"'));
    expect(texteDe(html)).toContain("Votre site web (facultatif)");
    expect(texteDe(html)).not.toContain("(facultatif) (facultatif)");
  });

  it("public : le nom de l'entreprise de Calendly n'est jamais redemandé, obligatoire ou non", () => {
    for (const requise of [true, false]) {
      const html = formulaire("rendez-vous", {
        questions: [question("Nom de l'entreprise", 0, requise)],
      });
      expect(html).not.toContain('name="q0"');
      expect(html).toContain('name="entreprise"');
    }
  });

  it("privé : toutes les questions sont posées, comme avant, sans champ fixe ni saisie d'adresse", () => {
    const html = renderToStaticMarkup(
      <>
        {CorpsReserverPrive2027({
          config: Object.values(TYPES_RESERVABLES).find((c) => c.route === "tour-france-ia")!,
          debutIso: "2026-12-18T09:30:00.000Z",
          creneau: creneauLisible2027(new Date("2026-12-18T09:30:00.000Z")),
          replidUrl: "https://calendly.test/t",
          questions: [
            question("Nom de l'entreprise", 0, true),
            question("Votre site web", 3, false),
          ],
          formats: ["visio"],
          action,
          locale: "fr",
          champLocale: "locale",
          champLeurre: CHAMP_LEURRE,
          retourAuCalendrier: "/fr/appel",
        })}
      </>,
    );
    expect(html).toContain('name="q0"');
    expect(html).toContain('name="q3"');
    expect(html).not.toContain('name="entreprise"');
    expect(html).not.toContain('inputMode="url"');
    expect(html).not.toContain('name="profil"');
  });

  it("contrat : les champs rendus, remplis, passent le validateur serveur actuel (aucune action modifiée), porte et nouveaux champs portés", () => {
    const html = formulaire("demande-diagnostic");
    const fd = new FormData();
    const sortie = new Set<string>();
    for (const m of html.matchAll(/<(?:input|textarea|select)\b[^>]*>/g)) {
      const nom = m[0].match(/name="([^"]+)"/)?.[1];
      if (!nom || nom === CHAMP_LEURRE) continue;
      sortie.add(nom);
      const type = m[0].match(/type="([^"]+)"/)?.[1];
      if (type === "hidden") fd.set(nom, m[0].match(/value="([^"]*)"/)?.[1] ?? "");
    }
    fd.set(CHAMPS.format, "visio");
    fd.set(CHAMPS.nom, "Jeanne Martin");
    fd.set(CHAMPS.entreprise, "Atelier Martin");
    fd.set(CHAMPS.email, "jeanne@atelier.test");
    fd.set(CHAMPS.telephone, "06 12 34 56 78");
    fd.set(CHAMPS.unMot, "Je veux comprendre par où commencer.");
    for (const n of [
      CHAMPS.debut,
      CHAMPS.nom,
      CHAMPS.entreprise,
      CHAMPS.email,
      CHAMPS.telephone,
      CHAMPS.unMot,
      CHAMPS.porte,
      CHAMPS.format,
      CHAMPS.consent,
    ])
      expect(sortie.has(n) || n === CHAMPS.format ? true : false, n).toBe(true);
    const r = validerFormulaire(fd, {
      questions: [],
      eventTypeUri: "https://api.calendly.test/event_types/x",
      maintenant: new Date("2026-12-17T00:00:00Z"),
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.demande.porte).toBe("demande-diagnostic");
      expect(r.demande.entreprise).toBe("Atelier Martin");
      expect(r.demande.unMot).toBe("Je veux comprendre par où commencer.");
      expect(r.demande.telephone).toBe("+33612345678");
    }
  });

  it("un seul format proposé : champ caché, pas de choix", () => {
    const html = formulaire("rendez-vous", { formats: ["visio"], profil: "client" });
    expect(html).toMatch(/<input type="hidden" name="format" value="visio"/);
    expect(html).not.toContain('type="radio"');
  });
});

describe("écran 3 et métadonnées", () => {
  it("confirmation : un H1, créneau, e-mail et rappels, pas de lien forgé, lien de visio rel sécurisé", () => {
    const html = renderToStaticMarkup(
      <>
        {CorpsConfirme2027({
          creneau: "Vendredi 18 décembre, 10\u00a0h",
          format: "visio",
          lienReunion: "https://meet.google.com/abc",
        })}
      </>,
    );
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(texteDe(html)).toContain("Votre échange est réservé");
    expect(html).toContain('rel="noopener noreferrer"');
    expect(texteDe(html)).toContain("Un e-mail de confirmation arrive");
    expect(trouverInterdits(texteDe(html))).toEqual([]);
  });

  it("écran 1 indexable canonique /fr/appel ; porte 2, écrans 2 et 3 en noindex,follow", async () => {
    const m1 = await metaAppel2027("rendez-vous");
    expect(m1.robots).toMatchObject({ index: true });
    expect(JSON.stringify(m1.alternates)).toContain("/fr/appel");
    expect(JSON.stringify(m1.alternates)).not.toContain("demande-diagnostic");
    expect(JSON.stringify(m1.title)).toContain("Appel gratuit : par où commencer avec l’IA");
    const m2 = await metaAppel2027("demande-diagnostic");
    expect(m2.robots).toEqual({ index: false, follow: true });
    expect(JSON.stringify(m2.alternates)).not.toContain("demande-diagnostic");
    expect(metaReserver2027.robots).toEqual({ index: false, follow: true });
    expect(metaConfirme2027.robots).toEqual({ index: false, follow: true });
    expect(adresseDeLaPorte("fr", "demande-diagnostic", null, SUIVI)).toBe(
      "/fr/appel/demande-diagnostic#creneaux",
    );
    expect(adresseDeLaPorte("fr", "rendez-vous", null, SUIVI)).toBe("/fr/appel#creneaux");
  });
});

describe("garde de bascule (données personnelles)", () => {
  it("la clé `appel` est « nouvelle » parce que le stockage d'entreprise / un_mot / porte existe, chiffré et branché", () => {
    const racine = resolve(ROUTE, "../../../../");
    const schema = readFileSync(resolve(racine, "prisma/schema.prisma"), "utf8");
    const pages = readFileSync(resolve(racine, "src/lib/refonte/pages.ts"), "utf8");
    const action = readFileSync(resolve(ROUTE, "reserver/actions.ts"), "utf8");
    const ecriture = readFileSync(
      resolve(racine, "src/server/calendly/demande-ecriture.ts"),
      "utf8",
    );
    // Sans le modèle, la clé ne peut PAS être « nouvelle » : un formulaire qui valide sans stocker.
    expect(schema).toMatch(/model RendezVousDemande\b/);
    expect(pages).toMatch(/\bappel:\s*"nouvelle"/);
    // Les deux textes sont chiffrés, l'écriture est branchée sur l'action de réservation.
    expect(schema).toMatch(/entrepriseChiffree\s+String\?/);
    expect(schema).toMatch(/unMotChiffre\s+String\?/);
    expect(sansCommentaires(ecriture)).toMatch(/chiffrerParole\(/);
    expect(sansCommentaires(action)).toMatch(/enregistrerDemande\(/);
  });

  it("le champ `consent` n'est jamais persisté ni transmis (il n'est qu'un verrou d'entrée)", () => {
    for (const f of ["reservation.ts", "arrivee-ecriture.ts"]) {
      const src = sansCommentaires(
        readFileSync(resolve(ROUTE, "../../../../src/server/calendly", f), "utf8"),
      );
      expect(src, f).not.toMatch(/consent/i);
    }
  });
});

describe("gardes de source", () => {
  const fichiers = readdirSync(DOSSIER).filter((f) => /\.(tsx?|css)$/.test(f));

  it('aucun "use client" dans _v2027, aucun import statique de _v2027 dans une page', () => {
    for (const f of fichiers)
      expect(sansCommentaires(lire(f)), f).not.toMatch(/["']use client["']/);
    for (const p of ["page.tsx", "[type]/page.tsx", "reserver/page.tsx", "confirme/page.tsx"]) {
      const src = readFileSync(resolve(ROUTE, p), "utf8");
      expect(src, p).not.toMatch(/^import[^;]*_v2027/m);
      expect(src, p).toMatch(/await import\("[./]*\/?_v2027/);
      expect(src, p).toContain('pageNouvelle("appel"');
    }
  });

  it("pas d'action serveur dans _v2027 : le formulaire réutilise l'action existante passée en prop", () => {
    for (const f of fichiers)
      expect(sansCommentaires(lire(f)), f).not.toMatch(/["']use server["']/);
    expect(sansCommentaires(lire("FormulaireRdv2027.tsx"))).toMatch(/action=\{action\}/);
  });

  it("aucun prix écrit en dur, aucune valeur interdite dans les sources, aucun hex dans la feuille", () => {
    for (const f of fichiers.filter((x) => x.endsWith(".ts") || x.endsWith(".tsx"))) {
      expect(trouverInterdits(sansCommentaires(lire(f))), f).toEqual([]);
    }
    const css = readFileSync(
      resolve(__dirname, "../../../../../../public/refonte/pages/appel.css"),
      "utf8",
    );
    // Aucune couleur en dur : tout passe par les jetons de la charte (`var(--color-*)`, `color-mix`).
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(css).not.toMatch(/gradient\([^)]*\b(?:blue|bleu)\b/i);
    expect(css).not.toMatch(/menthe/i);
    // Sans cette règle, la flèche « Changer de créneau » s'étire sur toute la largeur (174 px vus le 28/12).
    expect(css).toContain(".p27 .rdm .retour svg{width:22px;height:22px}");
    for (const sel of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/^([^{}@\s][^{}]*)\{/gm)) {
      for (const s of sel[1]!.split(",")) expect(s.trim(), s).toMatch(/^\.p27\b/);
    }
  });
});
