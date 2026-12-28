// L'AFFICHE d'un challenge en page A4 : HTML autonome, une seule feuille de 210 × 297 mm,
// enregistrable en PDF par le navigateur. PUR : `afficheHtml(modele)` n'a que le modèle pour
// entrée (jamais une donnée d'apporteur) et chaque valeur passe par l'échappement HTML.
// Aucun script. Servi seulement par une route gardée (lien personnel valide, dossier signé).
// Les couleurs sont celles de la charte, écrites ici (hors du contrôle des couleurs en dur).

import type { ModeleAffiche } from "./challenge-affiche";
import { LIBELLES_AFFICHE as L, separerMontant } from "./challenge-affiche-libelles";
import { paliersHtml } from "./supports/challenge-paliers/html";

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
:root { --terra: #b23f16; --terra-fonce: #8c3010; --mocha: #2a2520; --creme: #faf8f3; --sable: #f0e9da; --bord: #e6dcc4; --blanc: #fff; --doux: #5a4f44; --peche: #ffcfb0; --sur-mocha: #eb8560; }
* { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { background: var(--creme); }
body { font-family: 'Manrope', system-ui, sans-serif; color: var(--mocha); }
.aide { background: var(--mocha); color: var(--creme); padding: 3mm 8mm; font-size: 10pt; text-align: center; }
.page { width: 210mm; height: 297mm; margin: 0 auto; background: var(--creme); display: flex; flex-direction: column; overflow: hidden; page-break-after: avoid; }
h1, h2, .serif { font-family: 'Fraunces', Georgia, 'Times New Roman', serif; font-weight: 600; }
.nw { white-space: nowrap; }
.tete { background: var(--mocha); color: var(--blanc); padding: 4mm 13mm; display: flex; justify-content: space-between; align-items: center; }
.marque { font-weight: 800; letter-spacing: .04em; font-size: 14pt; }
.pastille { border: 1.5px solid var(--peche); color: var(--peche); border-radius: 99px; padding: 1.6mm 4mm; font-size: 9pt; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.hero { background: linear-gradient(150deg, var(--terra) 0%, var(--terra-fonce) 100%); color: var(--blanc); padding: 8mm 13mm 9mm; position: relative; overflow: hidden; }
.anneau { position: absolute; right: -28mm; top: -30mm; width: 95mm; height: 95mm; border: 11mm solid rgba(255,255,255,.08); border-radius: 50%; }
.sur { font-size: 11pt; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; color: var(--peche); position: relative; }
h1 { font-size: 21pt; margin-top: 2mm; position: relative; }
.montant { font-family: 'Fraunces', Georgia, serif; font-weight: 600; font-size: 92pt; line-height: 1; margin-top: 2mm; letter-spacing: -.02em; white-space: nowrap; position: relative; }
.montant small { font-size: 24pt; margin-left: 3mm; }
.pour { font-size: 17pt; line-height: 1.35; margin-top: 3mm; max-width: 160mm; position: relative; }
.pour b { background: var(--blanc); color: var(--terra-fonce); padding: 0 2.5mm; border-radius: 1.5mm; white-space: nowrap; }
.corps { flex: 1 0 auto; padding: 6mm 13mm 0; display: flex; flex-direction: column; gap: 5.5mm; }
h2 { font-size: 14pt; margin-bottom: 2.5mm; }
.dix { display: grid; grid-template-columns: repeat(10, 1fr); gap: 2.2mm; }
.dix.large { display: flex; flex-wrap: wrap; }
.dix.large .jour { width: 9mm; }
.jour { background: var(--blanc); border-radius: 2mm; overflow: hidden; text-align: center; border: 1px solid var(--bord); }
.jour i { display: block; height: 3.2mm; background: var(--terra); }
.jour span { display: block; font-style: normal; font-weight: 800; font-size: 12pt; padding: 2.2mm 0; }
.note { font-size: 9.5pt; color: var(--doux); margin-top: 2mm; }
.etapes { list-style: none; display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; }
.etape { background: var(--blanc); border-radius: 3mm; padding: 3mm 3.5mm; border-top: 2.2mm solid var(--mocha); }
.etape:last-child { background: var(--mocha); color: var(--blanc); border-top-color: var(--terra); }
.quand { font-size: 9pt; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; color: var(--terra); }
.etape:last-child .quand { color: var(--peche); }
.etape p { font-size: 10.5pt; line-height: 1.35; margin-top: 1.8mm; }
.regles { list-style: none; display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; }
.regle { background: var(--sable); border-radius: 3mm; padding: 3.2mm 4mm; font-size: 10.5pt; line-height: 1.35; }
.regle b { display: block; font-size: 11.5pt; margin-bottom: .8mm; }
.libre { margin: 0 13mm; border: 2px solid var(--terra); border-radius: 3mm; background: var(--blanc); padding: 3mm 5mm; }
.libre b { font-family: 'Fraunces', Georgia, serif; font-size: 14pt; color: var(--terra-fonce); display: block; }
.libre p { font-size: 10.5pt; line-height: 1.4; margin-top: 1mm; }
.pied { margin-top: 4mm; background: var(--mocha); color: #e8ded2; padding: 4mm 13mm; display: flex; justify-content: space-between; gap: 8mm; font-size: 9pt; line-height: 1.45; }
.pied b { color: var(--blanc); }
.pied .droite { text-align: right; }
@media print { .aide { display: none; } html, body { background: #fff; } }
@media screen and (max-width: 793px) {
  .page { width: 100%; height: auto; overflow: visible; }
  .tete, .hero, .corps { padding-left: 4vw; padding-right: 4vw; }
  .tete, .pied { flex-wrap: wrap; gap: 2mm; }
  .montant { font-size: 20vw; white-space: normal; }
  .pour b { white-space: normal; }
  .dix { grid-template-columns: repeat(5, 1fr); }
  .etapes, .regles { grid-template-columns: 1fr; }
  .libre { margin: 5.5mm 4vw 0; }
  .pied { padding-left: 4vw; padding-right: 4vw; }
  .pied .droite { text-align: left; }
}
`;

/** Document HTML complet. Le texte visible est exactement celui du modèle + les libellés fixes. */
export function afficheHtml(m: ModeleAffiche): string {
  const e = echapperHtml;
  if (m.paliers) return paliersHtml({ ...m, paliers: m.paliers }, e);
  const montant = separerMontant(m.hero.montant);
  const cases = m.seuil.dessiner
    ? `<div class="dix${m.seuil.nombre === 10 ? "" : " large"}" aria-hidden="true">${Array.from({ length: m.seuil.nombre }, (_, i) => `<div class="jour"><i></i><span>${i + 1}</span></div>`).join("")}</div>`
    : "";
  const etapes = m.etapes
    .map((x) => `<li class="etape"><div class="quand">${e(x.quand)}</div><p>${e(x.texte)}</p></li>`)
    .join("");
  const cartes = m.cartes
    .map((c) => `<li class="regle"><b>${e(c.titre)}</b>${e(c.texte)}</li>`)
    .join("");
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
<header class="tete"><div class="marque"><span class="nw">${e(m.entete.maison)}</span></div><div class="pastille">${e(m.entete.surtitre)}</div></header>
<section class="hero"><div class="anneau"></div>
<div class="sur">${e(m.hero.periode)}</div>
<h1>${e(m.hero.titre)}</h1>
<div class="montant">${e(montant.valeur)}${montant.mention ? `<small>${e(montant.mention)}</small>` : ""}</div>
<p class="pour">${e(m.hero.pour.avant)} <b>${e(m.hero.pour.pastille)}</b> ${e(m.hero.pour.apres)}</p>
</section>
<div class="corps">
<section><h2>${e(L.condition)}</h2>${cases}<p class="note">${e(m.seuil.note)}</p></section>
<section><h2>${e(L.calendrier)}</h2><ol class="etapes">${etapes}</ol></section>
<section><h2>${e(L.bonASavoir)}</h2><ul class="regles">${cartes}</ul></section>
</div>
<section class="libre"><b>${e(m.rassurance.titre)}</b><p>${e(m.rassurance.texte)}</p></section>
<footer class="pied"><div><b>${e(m.pied.titre)}</b><br>${e(m.pied.texte)}</div><div class="droite"><b>${e(L.question)}</b><br>${e(L.contact)}</div></footer>
</main>
</body>
</html>
`;
}
