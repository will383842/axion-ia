/**
 * GAB-00 : mesure de la part de texte propre à la personne, AVANT le gabarit final.
 * Assemble la liste des textes que la page affichera (sections de la personne + blocs
 * communs) pour deux fiches, avec et sans la section d'avis, et imprime 8 pourcentages.
 *
 *   pnpm tsx scripts/equipe/mesurer-texte-propre.ts
 */
import {
  CONDITION_GARANTIE,
  EN_BREF_JOURNEE_IA_PARAGRAPHES,
  GARANTIE_PHRASE,
} from "../../src/content/journee-ia-commun";
import { WILLIAMS_PARCOURS } from "../../src/content/equipe/williams";
import { PRESTATIONS_NAV } from "../../src/components/nav/prestations-nav";
import { FOUNDER } from "../../src/lib/brand";
import { localiserDansDepartement } from "../../src/lib/equipe/departements";
import { CAMILLE_V2 } from "../../src/lib/equipe/__fixtures__/camille-v2";
import type { FicheV2Fixture } from "../../src/lib/equipe/__fixtures__/camille-v2";
import { THOMAS_V2 } from "../../src/lib/equipe/__fixtures__/thomas-v2";
import { roleCollaborateur } from "../../src/lib/equipe/depuis-arrivee";
import { compterMotsParOrigine } from "../../src/lib/equipe/texte-propre";

const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const P = (s: string): string => `<span data-origine="personne">${esc(s)}</span>`;
const C = (s: string): string => esc(s);

/** 3 avis de 40 mots : le texte des avis est commun (il parle d'Axion-IA.com, pas de la personne). */
const AVIS = Array.from({ length: 3 }, (_, i) =>
  Array.from({ length: 40 }, (_, k) => `mot${i}${k}`).join(" "),
);

const accord = {
  collaboratrice: {
    nom: "collaboratrice",
    elle: "Elle",
    venu: "venue",
    il: "elle",
    art: "une collaboratrice",
  },
  collaborateur: {
    nom: "collaborateur",
    elle: "Il",
    venu: "venu",
    il: "il",
    art: "un collaborateur",
  },
} as const;

function page(f: FicheV2Fixture, avecAvis: boolean): string {
  const a = accord[f.categoryAnswers.commun.presenteeComme];
  const r = f.categoryAnswers.categorie;
  const prenom = f.prenom;
  const dep = localiserDansDepartement(f.departementCode) ?? "";
  const secteurs = [1, 2, 3]
    .map((n) => ({ nom: r[`secteur_${n}_nom`], phrase: r[`secteur_${n}_phrase`] }))
    .filter((s): s is { nom: string; phrase: string } => Boolean(s.nom && s.phrase));
  const etapes = [1, 2, 3, 4]
    .map((n) => ({ periode: r[`etape_${n}_periode`], texte: r[`etape_${n}_texte`] }))
    .filter((e): e is { periode: string; texte: string } => Boolean(e.periode && e.texte));
  const citations = ["terrain_phrase", "terrain_temps_perdu", "terrain_comprendre"]
    .map((k) => r[k])
    .filter((c): c is string => Boolean(c));
  const h: string[] = [];

  // GAB-2 : haut de page
  h.push(`<p>${a.nom[0]!.toUpperCase()}${a.nom.slice(1)} · réseau Axion-IA.com</p>`);
  h.push(`<h1>${P(prenom)}, ${C(`${a.nom} Axion-IA.com à ${f.ville}`)}</h1>`);
  h.push(`<p>${P(f.jobTitle)}</p>`);
  h.push(
    `<p data-answer>${P(prenom)} ${C(`est ${a.art} du réseau Axion-IA.com à ${f.ville}. ${a.elle} met en relation les dirigeants de TPE et de PME de ${f.ville} et du Rhône avec Axion-IA.com, start-up française qui forme les équipes à l'IA et l'intègre dans leurs outils. ${a.elle} connaît bien`)} ${P(secteurs.map((s) => s.nom).join(", "))}${C(". Pour en parler, écrivez à Axion-IA.com depuis cette page.")}</p>`,
  );
  h.push(
    `<figure><img alt="${esc(`${prenom}, ${a.nom} Axion-IA.com à ${f.ville}`)}" src="/p.avif"><figcaption>${C(`${prenom}, ${a.nom} Axion-IA.com à ${f.ville}`)}</figcaption></figure>`,
  );
  h.push(
    `<a href="/contact">Écrire à Axion-IA.com</a><a href="/appel">Réserver un appel avec Axion-IA.com</a>`,
  );
  // GAB-3 : bande de repères
  const annees = etapes.map((e) => Number(/\d{4}/.exec(e.periode)?.[0])).filter(Boolean);
  h.push(
    `<ul aria-label="Repères"><li>Parcours depuis ${P(String(Math.min(...annees)))}</li><li>${P(String(secteurs.length))} secteurs connus</li><li>${C(`${roleCollaborateur(f.categoryAnswers.commun.presenteeComme === "collaboratrice" ? "f" : "m")} depuis ${f.arrivee.moisAnnee}`)}</li></ul>`,
  );
  // GAB-4a : présentation + En bref
  h.push(`<h2>${C(`Qui est ${prenom} ?`)}</h2><p>${P(f.bioMd)}</p>`);
  h.push(
    `<dl><dt>Rôle</dt><dd>${C(`${a.nom[0]!.toUpperCase()}${a.nom.slice(1)} du réseau Axion-IA.com`)}</dd><dt>Lieu</dt><dd>${P(f.ville)}</dd>` +
      (f.languages.length ? `<dt>Langues</dt><dd>${P(f.languages.join(", "))}</dd>` : "") +
      (r.reseaux ? `<dt>Réseaux</dt><dd>${P(r.reseaux)}</dd>` : "") +
      `</dl><p>Le travail est réalisé par Axion-IA.com.</p>`,
  );
  // parcours
  h.push(`<h2>${C(`Le parcours de ${prenom}`)}</h2><h3>Avant Axion-IA.com</h3>`);
  for (const e of etapes) h.push(`<h4>${P(e.texte)}</h4><p>${P(e.periode)}</p>`);
  h.push(
    `<h3>${C(`${roleCollaborateur(f.categoryAnswers.commun.presenteeComme === "collaboratrice" ? "f" : "m")} depuis ${f.arrivee.moisAnnee}`)}</h3>`,
  );
  // secteurs
  h.push(`<h2>${C(`Les secteurs que ${prenom} connaît`)}</h2>`);
  for (const s of secteurs) h.push(`<h3>${P(s.nom)}</h3><p>${P(s.phrase)}</p>`);
  // chemin_ia, pourquoi_axion
  h.push(`<h2>${C(`Comment ${prenom} est ${a.venu} à l'IA`)}</h2><p>${P(r.chemin_ia!)}</p>`);
  h.push(
    `<h2>${C(`Pourquoi ${prenom} a choisi de travailler avec Axion-IA.com`)}</h2><p>${P(r.pourquoi_axion!)}</p>`,
  );
  // GAB-5 : zone (réponse, sinon phrase fixe) + liens
  h.push(`<h2>${C(`Où ${prenom} intervient habituellement`)}</h2>`);
  h.push(
    r.zone
      ? `<p>${P(r.zone)}</p>`
      : `<p>${P(prenom)} ${C(`intervient à ${f.ville} et partout en France avec Axion-IA.com.`)}</p>`,
  );
  h.push(
    `<a href="/implantations">Axion-IA.com en région</a><a href="/equipe">Les collaborateurs d'Axion-IA.com</a>`,
  );
  if (r.region_aime)
    h.push(`<h2>${C(`Ce que ${prenom} aime dans sa région`)}</h2><p>${P(r.region_aime)}</p>`);
  if (citations.length) {
    h.push(`<h2>${C(`Ce que ${prenom} entend sur le terrain`)}</h2>`);
    for (const c of citations) h.push(`<blockquote>${P(c)}</blockquote>`);
  }
  // GAB-4b : mise en relation (texte fixe)
  h.push(
    `<h2>Comment se passe la mise en relation</h2>` +
      `<h3>1. Vous écrivez à Axion-IA.com</h3><p>Depuis cette page, avec le bouton « Écrire à Axion-IA.com », ou en réservant un appel.</p>` +
      `<h3>2. Axion-IA.com vous répond</h3><p>Axion-IA.com prend contact avec vous et organise un premier échange.</p>` +
      `<h3>3. Axion-IA.com réalise l'accompagnement</h3><p>L'offre et le travail sont ceux d'Axion-IA.com.</p>`,
  );
  // GAB-6 : Journée IA, 3 cartes, Qui dirige
  h.push(`<h2>Ce qu'Axion-IA.com réalise pour les entreprises</h2><h3>La Journée IA</h3>`);
  h.push(
    `<p>${C(EN_BREF_JOURNEE_IA_PARAGRAPHES[1])}</p><p>${C(`${GARANTIE_PHRASE} ${CONDITION_GARANTIE}`)}</p>`,
  );
  h.push(
    `<a href="/journee-ia">Découvrir la Journée IA</a><a href="/implantations">La Journée IA en région</a>`,
  );
  for (const id of ["formations", "implementation", "unAUn"]) {
    const s = PRESTATIONS_NAV.find((e) => e.id === id)!;
    h.push(`<h3>${C(s.labelFr)}</h3><p>${C(s.descriptionFr)}</p>`);
  }
  h.push(
    `<h2>Qui dirige Axion-IA.com</h2><article><img alt="${esc(`Portrait de ${FOUNDER.fullName}, fondateur et dirigeant d'Axion-IA`)}" src="/f.avif">` +
      `<p>${C(FOUNDER.fullName)}</p><p>${C(FOUNDER.jobTitleFr)}</p><ul>${WILLIAMS_PARCOURS.blocs.map((b) => `<li>${C(b.titre)}</li>`).join("")}</ul>` +
      `<p>Axion-IA.com est une start-up française (SAS). Son dirigeant est identifié et joignable : vous savez à qui vous parlez.</p>` +
      `<a href="/equipe/williams">Voir la page de Williams Jullin</a><a href="https://linkedin.com/a">Williams Jullin sur LinkedIn</a><a href="https://linkedin.com/b">Axion-IA.com sur LinkedIn</a></article>`,
  );
  // GAB-7 : avis (seulement si demandé)
  if (avecAvis) {
    h.push(
      `<h2>Ce que disent les clients d'Axion-IA.com</h2><p>${C(`Des avis sur les prestations d'Axion-IA.com. Ils ne portent pas sur ${prenom}.`)}</p>`,
    );
    for (const t of AVIS) h.push(`<blockquote>${C(t)}</blockquote>`);
  }
  // GAB-8 : FAQ (réponses 1 à 3 = personne, 4 = commun)
  h.push(`<h2>${C(`Questions fréquentes sur ${prenom}`)}</h2>`);
  h.push(
    `<details><summary>${C(`Pourquoi ${prenom} a-t-${a.il} choisi de travailler avec Axion-IA.com ?`)}</summary><p>${P(r.pourquoi_axion!)}</p></details>`,
  );
  h.push(
    `<details><summary>${C(`Comment ${prenom} est-${a.il} ${a.venu} à l'IA ?`)}</summary><p>${P(r.chemin_ia!)}</p></details>`,
  );
  h.push(
    `<details><summary>${C(`Quels secteurs ${prenom} connaît-${a.il} ?`)}</summary><p>${P(secteurs.map((s) => `${s.nom} : ${s.phrase}`).join(" "))}</p></details>`,
  );
  h.push(
    `<details><summary>${C(`Comment joindre ${prenom} ?`)}</summary><p>${C("Écrivez à Axion-IA.com depuis cette page ou réservez un appel avec Axion-IA.com. Axion-IA.com vous répond et organise la suite.")}</p></details>`,
  );
  // GAB-9 : contact final, barre collante, pied
  h.push(
    `<h2>Parler de votre projet avec Axion-IA.com</h2><p>Sans engagement. Axion-IA.com vous répond et organise la suite.</p>`,
  );
  h.push(
    `<a href="/contact">Écrire à Axion-IA.com</a><a href="/appel">Réserver un appel avec Axion-IA.com</a>`,
  );
  h.push(
    `<nav aria-label="Contacter Axion-IA.com"><a href="/contact">Écrire à Axion-IA.com</a><a href="/appel">Réserver un appel avec Axion-IA.com</a></nav>`,
  );
  h.push(
    `<footer><a href="/equipe">Toute l'équipe</a><a href="/journee-ia">La Journée IA</a><a href="/implantations">Axion-IA.com ${esc(dep)}</a><a href="/devenir-commercial-ia">Rejoindre le réseau Axion-IA.com</a><small>Les collaborateurs d'Axion-IA.com exercent sous leur propre statut professionnel.</small></footer>`,
  );
  return `<main>${h.join("\n")}</main>`;
}

/** Contrôle des longueurs minimales annoncées par la fiche (réponses nécessaires). */
function verifierFixture(f: FicheV2Fixture): void {
  const r = f.categoryAnswers.categorie;
  const regles: Array<[string, string, number, number]> = [
    ["presentation", f.bioMd, 300, 800],
    ["chemin_ia", r.chemin_ia ?? "", 120, 600],
    ["pourquoi_axion", r.pourquoi_axion ?? "", 80, 600],
    ["etape_1_texte", r.etape_1_texte ?? "", 20, 160],
    ["intitule", f.jobTitle, 1, 120],
  ];
  for (const [nom, v, min, max] of regles) {
    if (v.length < min || v.length > max)
      throw new Error(`${f.prenom} : ${nom} = ${v.length} caractères (attendu ${min}-${max})`);
  }
}

const pct = (x: number): string => `${(x * 100).toFixed(1).replace(".", ",")} %`;
let sous50 = false;
for (const f of [CAMILLE_V2, THOMAS_V2]) {
  verifierFixture(f);
  for (const avecAvis of [false, true]) {
    const m = compterMotsParOrigine(page(f, avecAvis));
    console.log(
      `${f.prenom} (${f.ville}) · ${avecAvis ? "avec" : "sans"} avis : ${pct(m.part)}  (personne ${m.personne} mots, commun ${m.commun} mots)`,
    );
    if (!avecAvis && m.part < 0.5) sous50 = true;
  }
}
console.log("");
// Variante d'information : les réponses de la FAQ reprennent des textes déjà affichés.
// La ligne ci-dessus les compte « personne » (GAB-8). Sans les compter deux fois :
for (const f of [CAMILLE_V2, THOMAS_V2]) {
  for (const avecAvis of [false, true]) {
    const html = page(f, avecAvis).replace(/<details>.*?<\/details>/gs, (d) =>
      d.replace(/<span data-origine="personne">.*?<\/span>/gs, ""),
    );
    const m = compterMotsParOrigine(html);
    console.log(
      `  info, FAQ sans doublon · ${f.prenom} ${avecAvis ? "avec" : "sans"} avis : ${pct(m.part)}`,
    );
  }
}
console.log(
  sous50
    ? "\nESCALADE seuil : au moins un cas « sans avis » est sous 50 %."
    : "\nAucun cas « sans avis » sous 50 % : le seuil de GAB-11 tient.",
);
