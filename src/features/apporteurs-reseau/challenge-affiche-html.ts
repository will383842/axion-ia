// L'AFFICHE d'un challenge en page A4 : HTML autonome, une seule feuille de 210 × 297 mm,
// enregistrable en PDF par le navigateur. PUR : `afficheHtml(modele)` n'a que le modèle pour
// entrée (jamais une donnée d'apporteur) et chaque valeur passe par l'échappement HTML.
// Aucun script. Servi seulement par une route gardée (lien personnel valide, dossier signé).
// Les couleurs sont celles de la charte, écrites ici (hors du contrôle des couleurs en dur).

import type { ModeleAffiche } from "./challenge-affiche";
import { LIBELLES_AFFICHE as L, separerMontant } from "./challenge-affiche-libelles";

export function echapperHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const POLICES = "/documents/apporteurs/outils/polices";

const STYLE = `
@font-face { font-family: 'Fraunces'; src: url('${POLICES}/fraunces-latin-var.woff2') format('woff2'); font-weight: 300 900; font-style: normal; }
@font-face { font-family: 'Manrope'; src: url('${POLICES}/manrope-latin-var.woff2') format('woff2'); font-weight: 200 800; font-style: normal; }
@page { size: A4; margin: 0; }
:root { --creme: #f6f1e7; --terra: #b04016; --terra-fonce: #8a2f0f; --mocha: #251f1b; --sable: #ebe1cd; --peche: #ffc9a8; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: var(--creme); }
body { font-family: 'Manrope', system-ui, sans-serif; color: var(--mocha); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.aide { background: var(--mocha); color: var(--creme); padding: 3mm 8mm; font-size: 10pt; text-align: center; }
.page { width: 210mm; height: 297mm; margin: 0 auto; background: var(--creme); overflow: hidden; display: flex; flex-direction: column; page-break-after: avoid; }
.serif { font-family: 'Fraunces', Georgia, serif; }
.bandeau { background: var(--mocha); color: var(--creme); display: flex; justify-content: space-between; align-items: center; padding: 5mm 12mm; font-size: 10pt; }
.pastille { background: var(--peche); color: var(--mocha); border-radius: 99px; padding: 1.2mm 4mm; font-weight: 700; }
.hero { position: relative; overflow: hidden; background: linear-gradient(135deg, var(--terra), var(--terra-fonce)); color: #fff; padding: 12mm 12mm 11mm; }
.anneau { position: absolute; right: -28mm; top: -34mm; width: 100mm; height: 100mm; border-radius: 50%; border: 9mm solid rgba(255,255,255,.14); }
.periode { font-size: 9.5pt; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; font-variant: small-caps; }
.hero h1 { font-family: 'Fraunces', Georgia, serif; font-weight: 500; font-size: 22pt; margin-top: 3mm; }
.montant { font-family: 'Fraunces', Georgia, serif; font-weight: 500; font-size: 92pt; line-height: 1; margin-top: 4mm; }
.montant small { font-size: 28pt; margin-left: 3mm; }
section { padding: 0 12mm; margin-top: 6mm; }
h2 { font-family: 'Fraunces', Georgia, serif; font-weight: 500; font-size: 15pt; margin-bottom: 3mm; }
.cases { display: flex; flex-wrap: wrap; gap: 2.2mm; }
.case { width: 9mm; height: 12mm; background: #fff; border: .3mm solid var(--sable); border-top: 1.2mm solid var(--terra); border-radius: 1mm; }
.seuil { margin-top: 3mm; font-weight: 700; font-size: 11pt; }
.etapes { list-style: none; display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; }
.etapes li { background: #fff; border: .3mm solid var(--sable); border-radius: 2mm; padding: 3.5mm; font-size: 9pt; line-height: 1.4; }
.etapes li:last-child { background: var(--mocha); color: var(--creme); border-color: var(--mocha); }
.etapes b { display: block; margin-bottom: 1mm; font-size: 10pt; }
.cartes { list-style: none; display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; }
.cartes li { background: var(--sable); border-radius: 2mm; padding: 4mm; font-size: 9.5pt; line-height: 1.4; }
.rassurance { margin: 6mm 12mm 0; border: .6mm solid var(--terra); border-radius: 2mm; padding: 4mm 5mm; font-weight: 700; font-size: 10.5pt; line-height: 1.4; }
.pied { margin-top: auto; background: var(--mocha); color: var(--creme); display: flex; justify-content: space-between; padding: 5mm 12mm; font-size: 10pt; }
@media print { .aide { display: none; } html, body { background: #fff; } }
`;

/** Document HTML complet. Le texte visible est exactement celui du modèle + les libellés fixes. */
export function afficheHtml(m: ModeleAffiche): string {
  const e = echapperHtml;
  const montant = separerMontant(m.hero.montant);
  const cases = m.seuil.dessiner
    ? `<div class="cases" aria-hidden="true">${Array.from({ length: m.seuil.nombre }, () => '<span class="case"></span>').join("")}</div>`
    : "";
  const etapes = m.etapes
    .map((x) => `<li><b>${x.numero}. ${e(x.titre)}</b>${e(x.texte)}</li>`)
    .join("");
  const cartes = m.cartes.map((c) => `<li>${e(c.texte)}</li>`).join("");
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${e(m.hero.titre)} — ${e(m.entete.maison)}</title>
<style>${STYLE}</style>
</head>
<body>
<p class="aide">${e(L.aideImpression)}</p>
<main class="page">
<div class="bandeau"><span class="serif">${e(m.entete.maison)}</span><span class="pastille">${e(m.entete.surtitre)}</span></div>
<div class="hero"><div class="anneau"></div>
<p class="periode">${e(m.hero.periode)}</p>
<h1>${e(m.hero.titre)}</h1>
<p class="montant">${e(montant.valeur)}${montant.mention ? ` <small>${e(montant.mention)}</small>` : ""}</p>
</div>
<section><h2>${e(L.condition)}</h2>${cases}<p class="seuil">${e(m.seuil.texte)}</p></section>
<section><h2>${e(L.calendrier)}</h2><ol class="etapes">${etapes}</ol></section>
<section><h2>${e(L.bonASavoir)}</h2><ul class="cartes">${cartes}</ul></section>
<p class="rassurance">${e(m.rassurance)}</p>
<div class="pied"><span>${e(m.pied)}</span><span>${e(L.question)} ${e(L.contact)}</span></div>
</main>
</body>
</html>
`;
}
