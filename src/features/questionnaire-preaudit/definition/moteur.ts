/**
 * Le moteur du questionnaire générique (PR 1a, 2026-12-18) — JavaScript et CSS EN CHAÎNES.
 *
 * Servi tel quel dans la page en bac à sable (`entetes.ts` : scripts en ligne, `connect-src
 * 'self'`, polices `data:` seulement) : JavaScript simple, AUCUNE dépendance, polices système,
 * rien d'externe. Aucun `innerHTML` : tout le texte passe par `textContent` (une définition ne
 * peut donc pas injecter de balise).
 *
 * Ce que le moteur lit : `CONFIG.definition` (schema.ts), `CONFIG.endpoint` et `CONFIG.rgpd`
 * (posés par `pagePourClient`, html.ts), l'adresse de la page (`?m=<code>` et `&p=c`).
 * ⛔ Ce fichier ne doit contenir ni accent grave ni `${` (c'est un gabarit brut), ni la suite de
 * caractères qui ferme un script : une garde de test le vérifie.
 */

/** Texte EXACT de la porte décideur (décision de Will). */
export const PORTE_DECIDEUR =
  "Êtes-vous la personne qui décide, ou avez-vous reçu mandat du Bureau ou de la présidence pour ce projet ?";

/** Réponse acceptée partout. */
export const JE_NE_SAIS_PAS = "Je ne sais pas";

/** Couleurs : la charte (§ 4), jamais le bleu. L'ancien orange #c24a1b n'est plus permis en aplat. */
export const MOTEUR_CSS = String.raw`
:root{--ivoire:#faf8f3;--papier:#ffffff;--sable:#f0e9da;--sable-profond:#e6dcc4;--peche:#f5e3d8;
--mocha:#2a2520;--texte:#1a1815;--texte-doux:#524b41;--terracotta:#b23f16;--terracotta-fonce:#8c3010;
--police:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color-scheme:light}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--ivoire);color:var(--texte);font:400 17px/1.55 var(--police)}
#app{max-width:720px;margin:0 auto;padding:24px 16px 64px}
.carte{background:var(--papier);border:1px solid var(--sable-profond);border-radius:14px;padding:24px 20px}
h1{font-size:28px;line-height:1.2;margin:0 0 12px;color:var(--mocha)}
h2{font-size:22px;line-height:1.25;margin:0 0 8px;color:var(--mocha)}
h2:focus{outline:none}
p{margin:0 0 12px}
.partie{display:inline-block;background:var(--peche);color:var(--terracotta-fonce);font-weight:700;font-size:14px;border-radius:999px;padding:3px 12px;margin-bottom:12px}
.duree{color:var(--texte-doux);font-size:15px}
.suivi{margin:0 0 16px;font-size:14px;color:var(--texte-doux)}
progress{display:block;width:100%;height:8px;margin-top:6px;border:0;border-radius:99px;background:var(--sable);overflow:hidden;accent-color:var(--terracotta)}
progress::-webkit-progress-bar{background:var(--sable)}
progress::-webkit-progress-value{background:var(--terracotta)}
progress::-moz-progress-bar{background:var(--terracotta)}
fieldset{border:0;margin:0 0 24px;padding:0;min-width:0}
legend{font-weight:700;padding:0;margin-bottom:6px;font-size:18px}
.aide{color:var(--texte-doux);font-size:15px;margin:0 0 8px}
.mention{color:var(--texte-doux);font-size:14px;margin:6px 0 0}
.choix{display:flex;gap:10px;align-items:flex-start;min-height:44px;padding:10px 12px;margin:6px 0;border:1px solid var(--sable-profond);border-radius:10px;background:var(--ivoire);cursor:pointer}
.choix input{margin-top:4px;width:20px;height:20px;flex:none;accent-color:var(--terracotta)}
.choix.jnsp{border-style:dashed;color:var(--texte-doux)}
.choix.desactive{opacity:.55;cursor:not-allowed}
label.champ{display:block;font-weight:600;margin:12px 0 4px}
input[type=text],input[type=email],textarea{width:100%;font:inherit;color:inherit;background:var(--papier);border:1px solid var(--texte-doux);border-radius:10px;padding:10px 12px;min-height:44px}
textarea{min-height:120px;resize:vertical}
input:disabled,textarea:disabled{background:var(--sable);color:var(--texte-doux)}
.ligne-grille{margin:0 0 16px;padding:12px;border:1px solid var(--sable-profond);border-radius:10px}
.ligne-grille legend{font-size:16px}
.actions{display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;margin-top:24px}
button{font:600 17px/1.2 var(--police);min-height:48px;padding:12px 22px;border-radius:999px;border:2px solid var(--terracotta);cursor:pointer}
button.principal{background:var(--terracotta);color:#ffffff}
button.principal:hover{background:var(--terracotta-fonce);border-color:var(--terracotta-fonce)}
button.secondaire{background:transparent;color:var(--terracotta-fonce)}
button.petit{min-height:44px;padding:8px 16px;font-size:15px}
button:disabled{opacity:.5;cursor:not-allowed}
a.bouton{display:inline-flex;align-items:center;font:600 15px/1.2 var(--police);min-height:44px;padding:8px 16px;border-radius:999px;border:2px solid var(--terracotta);color:var(--terracotta-fonce);text-decoration:none}
:focus-visible{outline:3px solid var(--terracotta);outline-offset:2px}
.erreurs{background:var(--peche);border-left:5px solid var(--terracotta-fonce);border-radius:8px;padding:12px 14px;margin:16px 0;color:var(--mocha)}
.erreurs p{margin:0 0 4px;font-weight:600}
.erreurs ul{margin:0;padding-left:20px}
.info{background:var(--sable);border-radius:10px;padding:12px 14px;margin:12px 0;font-size:15px}
.membre{border:1px solid var(--sable-profond);border-radius:12px;padding:14px;margin:0 0 16px;background:var(--ivoire)}
.membre .grille{display:grid;grid-template-columns:1fr;gap:0 12px}
@media (min-width:600px){.membre .grille{grid-template-columns:1fr 1fr}}
.lien{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}
.lien input{flex:1 1 220px;font-size:14px}
.apercu{position:sticky;top:0;background:var(--mocha);color:#f7f3ea;padding:8px 16px;text-align:center;font-size:14px}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
`;

/**
 * Le script. Lu dans l'ordre : outils, état, écrans, rendu, réseau, démarrage. Une seule fonction
 * enveloppante (rien n'entre dans l'espace global, sauf `CONFIG`, déclaré par la page).
 */
export const MOTEUR_JS =
  "var PORTE_DECIDEUR=" +
  JSON.stringify(PORTE_DECIDEUR) +
  ";var JE_NE_SAIS_PAS=" +
  JSON.stringify(JE_NE_SAIS_PAS) +
  ";\n" +
  String.raw`(function () {
"use strict";
var DEF = CONFIG.definition;
var NAV = new URLSearchParams(location.search);
var CODE = (NAV.get("m") || "").trim();
var COLLAB = NAV.get("p") === "c";
var MODE = COLLAB ? "emp" : "main";
var MAX_EQUIPE = 60;
var ENVOI_ACTIF = !!CONFIG.endpoint;
var AUTO = DEF.equipeEnvoiAuto === true;
var AUTRE = "Autre";
var TITRES_PARTIES = { A: "Votre entreprise", B: "Le projet", C: "Votre point de vue" };
var DUREES_PARTIES = { A: "environ 3 minutes", B: "10 minutes au plus", C: "environ 10 minutes, facultatif" };
var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

var S = {
  data: {}, equipe: [], prevenus: false, decideur: "", dec: { nom: "", email: "" },
  ident: { prenom: "", nom: "", role: "", email: "" },
  consentTraitement: false, consentBrouillon: false,
  ecran: "accueil", erreurs: [], info: "", envoyeLe: "", occupe: false,
  chargement: false, signatureEquipe: ""
};
var racine = document.getElementById("app");
var minuteurSauvegarde = 0;
var dernierHorodatage = 0;

// ── Outils ──────────────────────────────────────────────────────────────────
function el(tag, props, kids) {
  var e = document.createElement(tag);
  if (props) {
    for (var k in props) {
      if (!Object.prototype.hasOwnProperty.call(props, k)) continue;
      var v = props[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v);
      else if (k === "value" || k === "checked" || k === "disabled") e[k] = v;
      else e.setAttribute(k, v === true ? "" : String(v));
    }
  }
  if (kids) for (var i = 0; i < kids.length; i++) if (kids[i]) e.appendChild(kids[i]);
  return e;
}
function nouveauCode() {
  var b = new Uint8Array(8);
  crypto.getRandomValues(b);
  return Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
}
function lienCollaborateur(code) {
  return location.protocol + "//" + location.host + location.pathname + "?m=" + encodeURIComponent(code) + "&p=c";
}
function minuscules(s) { return String(s || "").trim().toLowerCase(); }
function questionDe(id) {
  for (var i = 0; i < DEF.questions.length; i++) if (DEF.questions[i].id === id) return DEF.questions[i];
  return null;
}
function partiesDuParcours() { return COLLAB ? ["C"] : ["A", "B"]; }

// ── Règles des questions ────────────────────────────────────────────────────
function optionsDe(q) {
  if (q.optionsDepuis) {
    var v = S.data[q.optionsDepuis];
    return Array.isArray(v) ? v.filter(function (x) { return x !== JE_NE_SAIS_PAS; }) : [];
  }
  return q.options || [];
}
function lignesDe(q) {
  var v = S.data[q.source];
  return Array.isArray(v) ? v.filter(function (x) { return x !== JE_NE_SAIS_PAS; }) : [];
}
function visible(q) {
  if (q.condition) {
    var v = S.data[q.condition.question];
    if (v === q.condition.different) return false;
    if (Array.isArray(v) && v.indexOf(q.condition.different) >= 0) return false;
  }
  if (q.optionsDepuis && optionsDe(q).length === 0) return false;
  if (q.type === "grille_par_choix" && lignesDe(q).length === 0) return false;
  return true;
}
function questionsVisibles(partie) {
  return DEF.questions.filter(function (q) { return q.parties.indexOf(partie) >= 0 && visible(q); });
}
function purger() {
  // Une question devenue invisible perd sa réponse (rien d'orphelin dans la charge).
  var parties = partiesDuParcours();
  DEF.questions.forEach(function (q) {
    var concernee = q.parties.some(function (p) { return parties.indexOf(p) >= 0; });
    if (concernee && !visible(q)) delete S.data[q.id];
  });
  // Une grille ne garde que les lignes encore cochées en amont.
  DEF.questions.forEach(function (q) {
    if (q.type !== "grille_par_choix" || !S.data[q.id]) return;
    var lignes = lignesDe(q), g = S.data[q.id];
    Object.keys(g).forEach(function (k) { if (lignes.indexOf(k) < 0) delete g[k]; });
  });
}
function rempli(q) {
  var v = S.data[q.id];
  if (q.type === "grille_par_choix") {
    var g = v || {};
    return lignesDe(q).every(function (l) { return typeof g[l] === "string" && g[l] !== ""; });
  }
  if (q.type === "choix_multiple") return Array.isArray(v) && v.length > 0;
  return typeof v === "string" && v.trim() !== "";
}
function groupes(partie) {
  var res = [];
  questionsVisibles(partie).forEach(function (q) {
    if (q.memeEcran && res.length > 0) res[res.length - 1].push(q);
    else res.push([q]);
  });
  return res;
}

// ── Les écrans ──────────────────────────────────────────────────────────────
function ecrans() {
  var l = [{ k: "accueil" }];
  if (!COLLAB) {
    l.push({ k: "porte" });
    if (S.decideur === "non") {
      l.push({ k: "decideur" });
      l.push({ k: "fin_non" });
      return l;
    }
  }
  l.push({ k: "identite" });
  partiesDuParcours().forEach(function (p) {
    groupes(p).forEach(function (g, i) { l.push({ k: "q:" + p + ":" + g[0].id, partie: p, qs: g }); });
    if (!COLLAB && p === DEF.equipe.apresPartie) l.push({ k: "equipe" });
  });
  l.push({ k: "recap" });
  l.push({ k: "fin" });
  return l;
}
function ecranCourant() {
  if (S.ecran === "deja" || S.ecran === "lien") return { liste: [{ k: S.ecran }], i: 0, e: { k: S.ecran } };
  var l = ecrans();
  for (var i = 0; i < l.length; i++) if (l[i].k === S.ecran) return { liste: l, i: i, e: l[i] };
  // L'écran n'existe plus (réponse modifiée) : le premier écran de questions, sinon l'identité.
  for (var j = 0; j < l.length; j++) if (l[j].k.indexOf("q:") === 0) { S.ecran = l[j].k; return { liste: l, i: j, e: l[j] }; }
  S.ecran = "identite";
  return ecranCourant();
}
function allerA(cle) { S.ecran = cle; S.erreurs = []; S.info = ""; dessiner(true); }

// ── Rendu ───────────────────────────────────────────────────────────────────
function dessiner(focusTitre, focusId) {
  racine.textContent = "";
  var c = ecranCourant();
  var e = c.e;
  var carte = el("div", { class: "carte" });
  if (!ENVOI_ACTIF) carte.appendChild(el("p", { class: "info", text: "Aperçu : cette copie n'est pas reliée à un site, rien n'est envoyé." }));
  if (S.chargement) {
    carte.appendChild(el("p", { text: "Chargement…", role: "status" }));
    racine.appendChild(carte);
    return;
  }
  var titre = null;
  if (e.k === "accueil") titre = ecranAccueil(carte);
  else if (e.k === "porte") titre = ecranPorte(carte);
  else if (e.k === "decideur") titre = ecranDecideur(carte);
  else if (e.k === "identite") titre = ecranIdentite(carte);
  else if (e.k === "equipe") titre = ecranEquipe(carte);
  else if (e.k === "recap") titre = ecranRecap(carte);
  else if (e.k === "fin") titre = ecranFin(carte, "Merci, vos réponses sont bien reçues.", COLLAB ? "Vous pouvez fermer cette page." : "Vous pouvez fermer cette page. Pensez à transmettre leur lien personnel aux personnes de votre équipe que vous avez invitées.");
  else if (e.k === "fin_non") titre = ecranFin(carte, "Merci, nous avons bien noté les coordonnées de la personne qui décide.", "Le questionnaire ne peut pas continuer sans elle : la suite reste bloquée tant qu'elle n'a pas pris le relais avec son propre lien.");
  else if (e.k === "deja") titre = ecranFin(carte, "Vos réponses ont déjà été reçues.", "Merci : il n'y a plus rien à faire sur cette page.");
  else if (e.k === "lien") titre = ecranFin(carte, "Ce lien est incomplet.", "Utilisez le lien personnel qui vous a été transmis, en entier.");
  else titre = ecranQuestions(carte, e);
  racine.appendChild(carte);
  if (focusTitre && titre) { titre.setAttribute("tabindex", "-1"); titre.focus(); window.scrollTo(0, 0); }
  if (focusId) { var f = document.getElementById(focusId); if (f && f.focus) f.focus(); }
}
function entete(carte, c) {
  if (c.e.partie) carte.appendChild(el("span", { class: "partie", text: "Partie " + c.e.partie + " · " + titrePartie(c.e.partie) }));
  var total = 0, pos = 0;
  c.liste.forEach(function (x, i) {
    if (x.k === "accueil" || x.k === "fin" || x.k === "fin_non" || x.k === "deja" || x.k === "lien") return;
    total++;
    if (i <= c.i) pos = total;
  });
  var bloc = el("div", { class: "suivi" }, [
    el("span", { text: "Étape " + pos + " sur " + total }),
    el("progress", { max: total, value: pos, "aria-label": "Avancement" })
  ]);
  carte.appendChild(bloc);
}
function titrePartie(p) {
  var t = DEF.libellesParties && DEF.libellesParties[p];
  return t ? t : TITRES_PARTIES[p];
}
function boutons(c, opts) {
  var gauche = c.i > 1 ? el("button", { type: "button", class: "secondaire", "data-act": "precedent", text: "Précédent", onclick: precedent }) : el("span");
  var droite = el("button", { type: "button", class: "principal", "data-act": opts.act || "suivant", text: opts.texte || "Continuer", onclick: opts.onclick || suivant, disabled: S.occupe });
  return el("div", { class: "actions" }, [gauche, droite]);
}
function blocErreurs() {
  if (S.erreurs.length === 0) return null;
  return el("div", { class: "erreurs", role: "alert", "data-erreurs": "1" }, [
    el("p", { text: "Merci de corriger :" }),
    el("ul", null, S.erreurs.map(function (t) { return el("li", { text: t }); }))
  ]);
}
function blocInfo() { return S.info ? el("p", { class: "info", role: "status", text: S.info }) : null; }

function ecranAccueil(carte) {
  var h = el("h1", { text: DEF.titre });
  carte.appendChild(h);
  if (CONFIG.client) carte.appendChild(el("p", { class: "duree", text: "Questionnaire préparé pour " + CONFIG.client }));
  if (DEF.intro) carte.appendChild(el("p", { text: DEF.intro }));
  if (COLLAB) {
    carte.appendChild(el("p", { text: "On vous propose, si vous le souhaitez, de donner votre point de vue. Répondre est facultatif : cela prend environ 10 minutes." }));
  } else {
    carte.appendChild(el("p", { text: "Le questionnaire se fait en deux temps : l'entreprise (environ 3 minutes), puis le projet (10 minutes au plus). Vous pouvez répondre « " + JE_NE_SAIS_PAS + " » à toute question." }));
  }
  var rgpd = CONFIG.rgpd || {};
  if (rgpd.contact) carte.appendChild(el("p", { class: "aide", text: "Contact pour vos données : " + rgpd.contact }));
  if (rgpd.conservation) carte.appendChild(el("p", { class: "aide", text: "Conservation : " + rgpd.conservation }));
  carte.appendChild(el("label", { class: "choix" }, [
    el("input", { type: "checkbox", id: "consent-traitement", name: "consent_traitement", checked: S.consentTraitement, onchange: function (ev) { S.consentTraitement = ev.target.checked; } }),
    el("span", { text: "J'accepte que mes réponses soient enregistrées et traitées pour préparer ce projet." })
  ]));
  if (CODE && ENVOI_ACTIF) {
    carte.appendChild(el("label", { class: "choix" }, [
      el("input", { type: "checkbox", id: "consent-brouillon", name: "consent_brouillon", checked: S.consentBrouillon, onchange: function (ev) { S.consentBrouillon = ev.target.checked; } }),
      el("span", { text: "Facultatif : garder mon brouillon sur le serveur pour reprendre plus tard, sur un autre appareil si besoin." })
    ]));
  }
  var err = blocErreurs(); if (err) carte.appendChild(err);
  carte.appendChild(el("div", { class: "actions" }, [el("span"), el("button", { type: "button", class: "principal", "data-act": "commencer", text: "Commencer", onclick: commencer })]));
  return h;
}
function commencer() {
  if (!S.consentTraitement) { S.erreurs = ["Cochez la case d'accord pour continuer."]; return dessiner(); }
  S.erreurs = [];
  allerA(COLLAB ? "identite" : "porte");
  planifierSauvegarde();
}

function ecranPorte(carte) {
  var c = ecranCourant();
  entete(carte, c);
  var f = el("fieldset", null, [el("legend", { text: PORTE_DECIDEUR })]);
  [["oui", "Oui"], ["non", "Non"]].forEach(function (o) {
    f.appendChild(el("label", { class: "choix" }, [
      el("input", { type: "radio", name: "decideur", value: o[0], id: "decideur-" + o[0], checked: S.decideur === o[0], onchange: function () { S.decideur = o[0]; S.erreurs = []; dessiner(false, "decideur-" + o[0]); planifierSauvegarde(); } }),
      el("span", { text: o[1] })
    ]));
  });
  var h = el("h2", { text: "Une question avant de commencer" });
  carte.appendChild(h);
  carte.appendChild(f);
  var err = blocErreurs(); if (err) carte.appendChild(err);
  carte.appendChild(boutons(c, { onclick: function () {
    if (S.decideur !== "oui" && S.decideur !== "non") { S.erreurs = ["Répondez à cette question pour continuer."]; return dessiner(); }
    avancer();
  } }));
  return h;
}

function champTexte(libelle, id, valeur, surSaisie, type, obligatoire) {
  var inp = el("input", { type: type || "text", id: id, name: id, value: valeur || "", autocomplete: "off", maxlength: 200, "aria-required": obligatoire ? "true" : null });
  inp.addEventListener("input", function () { surSaisie(inp.value); });
  return el("div", null, [el("label", { class: "champ", for: id, text: libelle + (obligatoire ? " (obligatoire)" : "") }), inp]);
}

function ecranDecideur(carte) {
  var c = ecranCourant();
  entete(carte, c);
  var h = el("h2", { text: "Qui décide pour ce projet ?" });
  carte.appendChild(h);
  carte.appendChild(el("p", { text: "Indiquez la personne qui décide : sans elle, la suite du questionnaire reste bloquée." }));
  carte.appendChild(champTexte("Nom et prénom de la personne qui décide", "decideur-nom", S.dec.nom, function (v) { S.dec.nom = v; }, "text", true));
  carte.appendChild(champTexte("Son adresse e-mail", "decideur-email", S.dec.email, function (v) { S.dec.email = v; }, "email", true));
  var err = blocErreurs(); if (err) carte.appendChild(err);
  carte.appendChild(boutons(c, { act: "envoyer-non", texte: "Envoyer", onclick: envoyerNon }));
  return h;
}
function envoyerNon() {
  var erreurs = [];
  if (S.dec.nom.trim() === "") erreurs.push("Indiquez le nom de la personne qui décide.");
  if (!EMAIL.test(S.dec.email.trim())) erreurs.push("Indiquez une adresse e-mail valide pour la personne qui décide.");
  if (erreurs.length) { S.erreurs = erreurs; return dessiner(); }
  envoyer({ decideur: "non", decideur_nom: S.dec.nom.trim(), decideur_email: S.dec.email.trim() }, "fin_non");
}

function ecranIdentite(carte) {
  var c = ecranCourant();
  entete(carte, c);
  var h = el("h2", { text: "Vous" });
  carte.appendChild(h);
  carte.appendChild(champTexte("Prénom", "ident-prenom", S.ident.prenom, function (v) { S.ident.prenom = v; planifierSauvegarde(); }, "text", true));
  carte.appendChild(champTexte("Nom", "ident-nom", S.ident.nom, function (v) { S.ident.nom = v; planifierSauvegarde(); }, "text", true));
  carte.appendChild(champTexte("Fonction", "ident-role", S.ident.role, function (v) { S.ident.role = v; planifierSauvegarde(); }, "text", false));
  carte.appendChild(champTexte("Adresse e-mail", "ident-email", S.ident.email, function (v) { S.ident.email = v; planifierSauvegarde(); }, "email", !COLLAB));
  var err = blocErreurs(); if (err) carte.appendChild(err);
  carte.appendChild(boutons(c, { onclick: function () {
    var erreurs = [];
    if (S.ident.prenom.trim() === "") erreurs.push("Indiquez votre prénom.");
    if (S.ident.nom.trim() === "") erreurs.push("Indiquez votre nom.");
    var mail = S.ident.email.trim();
    if (!COLLAB && !EMAIL.test(mail)) erreurs.push("Indiquez votre adresse e-mail.");
    if (COLLAB && mail !== "" && !EMAIL.test(mail)) erreurs.push("Cette adresse e-mail n'est pas valide (ou laissez la case vide).");
    if (erreurs.length) { S.erreurs = erreurs; return dessiner(); }
    avancer();
  } }));
  return h;
}

// ── Questions ───────────────────────────────────────────────────────────────
function ecranQuestions(carte, e) {
  var c = ecranCourant();
  entete(carte, c);
  var h = el("h2", { text: titrePartie(e.partie) });
  carte.appendChild(h);
  var duree = DUREES_PARTIES[e.partie];
  carte.appendChild(el("p", { class: "duree", text: duree.charAt(0).toUpperCase() + duree.slice(1) }));
  e.qs.forEach(function (q) { carte.appendChild(dessinerQuestion(q)); });
  var err = blocErreurs(); if (err) carte.appendChild(err);
  carte.appendChild(boutons(c, { onclick: function () {
    var erreurs = [];
    e.qs.forEach(function (q) { if (q.obligatoire && !rempli(q)) erreurs.push("Répondez à : " + q.libelle + " (ou « " + JE_NE_SAIS_PAS + " »)."); });
    if (erreurs.length) { S.erreurs = erreurs; return dessiner(); }
    avancer();
  } }));
  return h;
}
function enTete(q) {
  return [el("legend", { text: q.libelle + (q.obligatoire ? " (obligatoire)" : "") }), q.aide ? el("p", { class: "aide", text: q.aide }) : null];
}
function reRendreSiChangement(avant, focusId) {
  purger();
  dessiner(false, focusId);
  planifierSauvegarde();
}
function dessinerQuestion(q) {
  var f = el("fieldset", { "data-q": q.id });
  enTete(q).forEach(function (n) { if (n) f.appendChild(n); });
  if (q.type === "choix_unique" || q.type === "tranche") dessinerUnique(f, q);
  else if (q.type === "choix_multiple") dessinerMultiple(f, q);
  else if (q.type === "grille_par_choix") dessinerGrille(f, q);
  else dessinerTexte(f, q);
  return f;
}
function dessinerUnique(f, q) {
  var opts = optionsDe(q).concat([JE_NE_SAIS_PAS]);
  opts.forEach(function (o, i) {
    var id = "q-" + q.id + "-" + i;
    f.appendChild(el("label", { class: "choix" + (o === JE_NE_SAIS_PAS ? " jnsp" : "") }, [
      el("input", { type: "radio", name: "q_" + q.id, value: o, id: id, checked: S.data[q.id] === o, onchange: function () { S.data[q.id] = o; reRendreSiChangement(null, id); } }),
      el("span", { text: o })
    ]));
  });
}
function dessinerMultiple(f, q) {
  var opts = optionsDe(q);
  var actuel = Array.isArray(S.data[q.id]) ? S.data[q.id].slice() : [];
  var max = q.max || 0;
  var autreCoche = actuel.some(function (x) { return x === AUTRE || x.indexOf(AUTRE + " : ") === 0; });
  var texteAutre = "";
  actuel.forEach(function (x) { if (x.indexOf(AUTRE + " : ") === 0) texteAutre = x.slice(AUTRE.length + 3); });
  var nbCoches = actuel.filter(function (x) { return x !== JE_NE_SAIS_PAS; }).length;
  var jnspCoche = actuel.indexOf(JE_NE_SAIS_PAS) >= 0;
  if (max) f.appendChild(el("p", { class: "aide", text: "Choisissez-en " + max + " au plus." }));
  function ecrire(liste) { S.data[q.id] = liste; }
  var toutes = opts.slice();
  if (q.autreTexte) toutes.push(AUTRE);
  toutes.forEach(function (o, i) {
    var coche = o === AUTRE ? autreCoche : actuel.indexOf(o) >= 0;
    var bloque = !coche && max > 0 && nbCoches >= max;
    var id = "q-" + q.id + "-" + i;
    f.appendChild(el("label", { class: "choix" + (bloque ? " desactive" : "") }, [
      el("input", { type: "checkbox", name: "q_" + q.id, value: o, id: id, checked: coche, disabled: bloque, onchange: function (ev) {
        var l = (Array.isArray(S.data[q.id]) ? S.data[q.id] : []).filter(function (x) { return x !== JE_NE_SAIS_PAS; });
        if (o === AUTRE) {
          l = l.filter(function (x) { return !(x === AUTRE || x.indexOf(AUTRE + " : ") === 0); });
          if (ev.target.checked) { if (!max || l.length < max) l.push(AUTRE); }
        } else if (ev.target.checked) {
          if (!max || l.length < max) l.push(o);
        } else {
          l = l.filter(function (x) { return x !== o; });
        }
        ecrire(l);
        reRendreSiChangement(null, id);
      } }),
      el("span", { text: o })
    ]));
  });
  if (q.autreTexte && autreCoche) {
    var champ = el("input", { type: "text", id: "q-" + q.id + "-autre", name: "q_" + q.id + "_autre", value: texteAutre, maxlength: 200, "aria-label": "Précisez « Autre »" });
    champ.addEventListener("input", function () {
      var l = (Array.isArray(S.data[q.id]) ? S.data[q.id] : []).filter(function (x) { return !(x === AUTRE || x.indexOf(AUTRE + " : ") === 0); });
      var t = champ.value.trim();
      l.push(t === "" ? AUTRE : AUTRE + " : " + t);
      ecrire(l);
      planifierSauvegarde();
    });
    f.appendChild(champ);
  }
  var idJ = "q-" + q.id + "-jnsp";
  f.appendChild(el("label", { class: "choix jnsp" }, [
    el("input", { type: "checkbox", name: "q_" + q.id, value: JE_NE_SAIS_PAS, id: idJ, checked: jnspCoche, onchange: function (ev) {
      ecrire(ev.target.checked ? [JE_NE_SAIS_PAS] : []);
      reRendreSiChangement(null, idJ);
    } }),
    el("span", { text: JE_NE_SAIS_PAS })
  ]));
}
function dessinerGrille(f, q) {
  var g = S.data[q.id] || {};
  var colonnes = q.choix.concat([JE_NE_SAIS_PAS]);
  lignesDe(q).forEach(function (ligne, li) {
    var sous = el("fieldset", { class: "ligne-grille", "data-ligne": ligne }, [el("legend", { text: ligne })]);
    colonnes.forEach(function (col, ci) {
      var id = "q-" + q.id + "-" + li + "-" + ci;
      sous.appendChild(el("label", { class: "choix" + (col === JE_NE_SAIS_PAS ? " jnsp" : "") }, [
        el("input", { type: "radio", name: "q_" + q.id + "_" + li, value: col, id: id, checked: g[ligne] === col, onchange: function () {
          var cur = S.data[q.id] || {};
          cur[ligne] = col;
          S.data[q.id] = cur;
          planifierSauvegarde();
        } }),
        el("span", { text: col })
      ]));
    });
    f.appendChild(sous);
  });
}
function dessinerTexte(f, q) {
  var estLong = q.type === "texte_long";
  var v = typeof S.data[q.id] === "string" ? S.data[q.id] : "";
  var jnsp = v === JE_NE_SAIS_PAS;
  var champ = estLong
    ? el("textarea", { id: "q-" + q.id, name: "q_" + q.id, maxlength: 3000, rows: 5, disabled: jnsp })
    : el("input", { type: "text", id: "q-" + q.id, name: "q_" + q.id, maxlength: 300, disabled: jnsp });
  champ.value = jnsp ? "" : v;
  champ.addEventListener("input", function () {
    if (champ.value.trim() === "") delete S.data[q.id]; else S.data[q.id] = champ.value;
    planifierSauvegarde();
  });
  f.appendChild(champ);
  if (DEF.mentionTexteLibre) f.appendChild(el("p", { class: "mention", text: DEF.mentionTexteLibre }));
  var idJ = "q-" + q.id + "-jnsp";
  f.appendChild(el("label", { class: "choix jnsp" }, [
    el("input", { type: "checkbox", id: idJ, name: "q_" + q.id + "_jnsp", checked: jnsp, onchange: function (ev) {
      if (ev.target.checked) S.data[q.id] = JE_NE_SAIS_PAS; else delete S.data[q.id];
      reRendreSiChangement(null, idJ);
    } }),
    el("span", { text: JE_NE_SAIS_PAS })
  ]));
}

// ── Équipe ──────────────────────────────────────────────────────────────────
function texteMail(m) {
  var bonjour = m.prenom ? "Bonjour " + m.prenom + "," : "Bonjour,";
  return bonjour + "\n\nDans le cadre de notre projet, vous pouvez, si vous le souhaitez, donner votre point de vue en répondant à un court questionnaire (environ 10 minutes). Répondre est facultatif.\n\nVotre lien personnel : " + lienCollaborateur(m.id) + "\n\nCordialement";
}
function hrefMail(m) {
  return "mailto:" + encodeURIComponent(m.email.trim()).replace(/%40/g, "@") + "?subject=" + encodeURIComponent("Votre point de vue, si vous le souhaitez") + "&body=" + encodeURIComponent(texteMail(m));
}
function copier(texte, champ) {
  S.info = "Lien copié.";
  function repli() { try { champ.focus(); champ.select(); document.execCommand("copy"); } catch (x) {} }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(texte).then(function () {}, repli);
    else repli();
  } catch (x) { repli(); }
  dessiner(false, champ.id);
}
function ecranEquipe(carte) {
  var c = ecranCourant();
  entete(carte, c);
  var h = el("h2", { text: "Votre équipe" });
  carte.appendChild(h);
  carte.appendChild(el("p", { text: "Indiquez les personnes dont vous souhaitez avoir le point de vue (jusqu'à " + MAX_EQUIPE + "). Pour chacune, répondre est facultatif : elle le fait s'il le souhaite, en 10 minutes environ. L'adresse e-mail est obligatoire." }));
  if (AUTO) carte.appendChild(el("p", { class: "info", text: "Chaque personne recevra son lien personnel à l'étape suivante." }));
  else carte.appendChild(el("p", { class: "info", text: "Chaque personne a son lien personnel : copiez-le, ou cliquez sur « Écrire » pour l'envoyer depuis votre messagerie." }));
  S.equipe.forEach(function (m, i) {
    var carteM = el("div", { class: "membre", "data-membre": String(i) });
    var grille = el("div", { class: "grille" }, [
      champTexte("Prénom", "eq-prenom-" + i, m.prenom, function (v) { m.prenom = v; majMail(); planifierSauvegarde(); }, "text", false),
      champTexte("Nom", "eq-nom-" + i, m.nom, function (v) { m.nom = v; planifierSauvegarde(); }, "text", false),
      champTexte("Fonction", "eq-role-" + i, m.role, function (v) { m.role = v; planifierSauvegarde(); }, "text", false),
      champTexte("Adresse e-mail", "eq-email-" + i, m.email, function (v) { m.email = v; majMail(); planifierSauvegarde(); }, "email", true)
    ]);
    carteM.appendChild(grille);
    var ecrire = null;
    function majMail() { if (ecrire) ecrire.setAttribute("href", hrefMail(m)); }
    if (!AUTO && m.id) {
      var lien = el("input", { type: "text", readonly: true, value: lienCollaborateur(m.id), id: "eq-lien-" + i, "aria-label": "Lien personnel", "data-lien": "1" });
      ecrire = el("a", { class: "bouton", href: hrefMail(m), "data-act": "ecrire", text: "Écrire" });
      carteM.appendChild(el("div", { class: "lien" }, [
        lien,
        el("button", { type: "button", class: "secondaire petit", "data-act": "copier", text: "Copier le lien", onclick: function () { copier(lienCollaborateur(m.id), lien); } }),
        ecrire
      ]));
    }
    carteM.appendChild(el("div", { class: "lien" }, [el("button", { type: "button", class: "secondaire petit", "data-act": "retirer", text: "Retirer cette personne", onclick: function () { S.equipe.splice(i, 1); dessiner(false); planifierSauvegarde(); } })]));
    carte.appendChild(carteM);
  });
  carte.appendChild(el("button", { type: "button", class: "secondaire", "data-act": "ajouter", text: "Ajouter une personne", disabled: S.equipe.length >= MAX_EQUIPE, onclick: function () {
    if (S.equipe.length >= MAX_EQUIPE) return;
    S.equipe.push({ id: AUTO ? "" : nouveauCode(), prenom: "", nom: "", role: "", email: "" });
    dessiner(false, "eq-prenom-" + (S.equipe.length - 1));
    planifierSauvegarde();
  } }));
  carte.appendChild(el("label", { class: "choix" }, [
    el("input", { type: "checkbox", id: "equipe-prevenus", name: "equipe_prevenue", checked: S.prevenus, onchange: function (ev) { S.prevenus = ev.target.checked; planifierSauvegarde(); } }),
    el("span", { text: "Je les ai prévenus." })
  ]));
  var info = blocInfo(); if (info) carte.appendChild(info);
  var err = blocErreurs(); if (err) carte.appendChild(err);
  carte.appendChild(boutons(c, { act: "equipe-suivant", onclick: validerEquipe }));
  return h;
}
/** Retire les doublons d'e-mail (le premier gagne) ; rend le nombre retiré. */
function dedoublonner() {
  var vus = {}, gardes = [], retires = 0;
  S.equipe.forEach(function (m) {
    var a = minuscules(m.email);
    if (a !== "" && vus[a]) { retires++; return; }
    if (a !== "") vus[a] = true;
    gardes.push(m);
  });
  S.equipe = gardes;
  return retires;
}
function validerEquipe() {
  var retires = dedoublonner();
  var erreurs = [];
  var miens = minuscules(S.ident.email);
  S.equipe.forEach(function (m, i) {
    var n = i + 1;
    var a = minuscules(m.email);
    if (m.prenom.trim() === "" && m.nom.trim() === "") erreurs.push("Personne " + n + " : indiquez au moins un prénom ou un nom.");
    if (!EMAIL.test(a)) erreurs.push("Personne " + n + " : l'adresse e-mail est obligatoire et doit être valide.");
    else if (a === miens) erreurs.push("Personne " + n + " : cette adresse est la vôtre, ne vous ajoutez pas.");
  });
  S.info = retires > 0 ? retires + " doublon" + (retires > 1 ? "s" : "") + " d'adresse e-mail retiré" + (retires > 1 ? "s" : "") + "." : "";
  if (erreurs.length) { S.erreurs = erreurs; return dessiner(); }
  if (AUTO && S.equipe.length > 0) return envoyerEquipeAuto();
  avancer();
}
function signature() { return S.equipe.map(function (m) { return minuscules(m.email) + "|" + m.prenom + "|" + m.nom + "|" + m.role; }).join(";"); }
function envoyerEquipeAuto() {
  if (S.signatureEquipe === signature() && S.equipe.every(function (m) { return m.id; })) return avancer();
  S.occupe = true; dessiner();
  var corps = { membre: CODE || null, equipe: S.equipe.map(function (m) { return { prenom: m.prenom.trim(), nom: m.nom.trim(), role: m.role.trim(), email: minuscules(m.email) }; }) };
  if (!ENVOI_ACTIF) { S.occupe = false; S.erreurs = ["Aperçu : l'envoi automatique n'est pas relié à un site."]; return dessiner(); }
  poster("/equipe", corps).then(function (r) {
    S.occupe = false;
    var codes = {};
    if (r && r.ok === true && Array.isArray(r.equipe)) r.equipe.forEach(function (x) { if (x && typeof x.email === "string" && typeof x.id === "string") codes[minuscules(x.email)] = x.id; });
    var tous = S.equipe.every(function (m) { return codes[minuscules(m.email)]; });
    if (!tous) { S.erreurs = ["Les liens n'ont pas pu être préparés. Réessayez dans un instant."]; return dessiner(); }
    S.equipe.forEach(function (m) { m.id = codes[minuscules(m.email)]; });
    S.signatureEquipe = signature();
    avancer();
  }, function () { S.occupe = false; S.erreurs = ["Impossible de joindre le site. Vérifiez votre connexion et réessayez."]; dessiner(); });
}

// ── Récapitulatif et envoi ──────────────────────────────────────────────────
function ecranRecap(carte) {
  var c = ecranCourant();
  entete(carte, c);
  var h = el("h2", { text: "Envoyer vos réponses" });
  carte.appendChild(h);
  var d = construireDonnees();
  var n = Object.keys(d).filter(function (k) { return !!questionDe(k); }).length;
  carte.appendChild(el("p", { text: "Vous avez répondu à " + n + " question" + (n > 1 ? "s" : "") + "." + (!COLLAB ? " Équipe : " + S.equipe.length + " personne" + (S.equipe.length > 1 ? "s" : "") + "." : "") }));
  carte.appendChild(el("p", { class: "aide", text: "Vous pouvez revenir en arrière pour modifier une réponse avant d'envoyer." }));
  var err = blocErreurs(); if (err) carte.appendChild(err);
  carte.appendChild(boutons(c, { act: "envoyer", texte: S.occupe ? "Envoi en cours…" : "Envoyer mes réponses", onclick: function () { envoyer(construireDonnees(), "fin"); } }));
  return h;
}
function ecranFin(carte, titre, texte) {
  var h = el("h2", { text: titre, role: "status" });
  carte.appendChild(h);
  carte.appendChild(el("p", { text: texte }));
  return h;
}

/** Toutes les réponses, à plat : sert à la charge ET au brouillon. */
function construireDonnees() {
  var d = {};
  if (!COLLAB && S.decideur) d.decideur = S.decideur;
  d.id_prenom = S.ident.prenom.trim();
  d.id_nom = S.ident.nom.trim();
  if (S.ident.role.trim() !== "") d.id_role = S.ident.role.trim();
  if (S.ident.email.trim() !== "") d[COLLAB ? "id_email_emp" : "id_email"] = S.ident.email.trim();
  partiesDuParcours().forEach(function (p) {
    questionsVisibles(p).forEach(function (q) {
      if (rempli(q) || (q.type === "grille_par_choix" && S.data[q.id] && Object.keys(S.data[q.id]).length > 0)) d[q.id] = S.data[q.id];
    });
  });
  if (!COLLAB) {
    d.equipe = S.equipe.map(function (m) { return { id: m.id, prenom: m.prenom.trim(), nom: m.nom.trim(), role: m.role.trim(), email: minuscules(m.email) }; });
    d.equipe_prevenue = !!S.prevenus;
  }
  return d;
}

// ── Réseau ──────────────────────────────────────────────────────────────────
function urlApi(suffixe, params) {
  var e = String(CONFIG.endpoint || "");
  var i = e.indexOf("?");
  var chemin = i < 0 ? e : e.slice(0, i);
  var qs = new URLSearchParams(i < 0 ? "" : e.slice(i + 1));
  if (params) for (var k in params) if (Object.prototype.hasOwnProperty.call(params, k)) qs.set(k, params[k]);
  var s = qs.toString();
  return chemin + suffixe + (s ? "?" + s : "");
}
function poster(suffixe, corps) {
  return fetch(urlApi(suffixe), { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify(corps) })
    .then(function (r) { return r.json().then(function (j) { return j; }, function () { return { ok: r.ok }; }); });
}
function envoyer(donnees, ecranFinal) {
  if (S.occupe) return;
  if (S.envoyeLe === "") S.envoyeLe = new Date().toISOString();
  var charge = {
    schema: CONFIG.schema, mode: MODE, membre: CODE || null, envoyeLe: S.envoyeLe,
    consentements: { traitement: true }, donnees: donnees
  };
  if (!ENVOI_ACTIF) { S.ecran = ecranFinal; S.erreurs = []; return dessiner(true); }
  S.occupe = true; S.erreurs = []; dessiner();
  poster("", charge).then(function (r) {
    S.occupe = false;
    if (r && r.ok === true) { clearTimeout(minuteurSauvegarde); S.consentBrouillon = false; S.ecran = ecranFinal; S.erreurs = []; dessiner(true); }
    else { S.erreurs = ["L'envoi n'a pas abouti. Vos réponses sont gardées sur cette page : réessayez dans un instant."]; dessiner(); }
  }, function () {
    S.occupe = false;
    S.erreurs = ["Impossible de joindre le site. Vos réponses sont gardées sur cette page : réessayez."];
    dessiner();
  });
}

// ── Brouillon serveur ───────────────────────────────────────────────────────
function planifierSauvegarde() {
  if (!(S.consentBrouillon && CODE && ENVOI_ACTIF)) return;
  clearTimeout(minuteurSauvegarde);
  minuteurSauvegarde = setTimeout(sauvegarder, 1500);
}
function sauvegarder() {
  if (!(S.consentBrouillon && CODE && ENVOI_ACTIF) || S.envoyeLe !== "") return;
  var d = construireDonnees();
  var h = Math.max(Date.now(), dernierHorodatage + 1);
  dernierHorodatage = h;
  var corps = { consent: true, horodatage: h, mode: MODE, membre: CODE, brouillon: JSON.stringify({ v: 1, data: d, etape: S.ecran }) };
  fetch(urlApi("/brouillon"), { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify(corps) }).then(function () {}, function () {});
}
function restaurer(texte) {
  var o;
  try { o = JSON.parse(texte); } catch (x) { return false; }
  var d = o && o.data;
  if (!d || typeof d !== "object") return false;
  if (d.decideur === "oui" || d.decideur === "non") S.decideur = d.decideur;
  S.ident.prenom = d.id_prenom || ""; S.ident.nom = d.id_nom || ""; S.ident.role = d.id_role || "";
  S.ident.email = d.id_email || d.id_email_emp || "";
  if (Array.isArray(d.equipe)) S.equipe = d.equipe.slice(0, MAX_EQUIPE).map(function (m) { return { id: String(m.id || ""), prenom: String(m.prenom || ""), nom: String(m.nom || ""), role: String(m.role || ""), email: String(m.email || "") }; });
  S.prevenus = d.equipe_prevenue === true;
  DEF.questions.forEach(function (q) { if (d[q.id] !== undefined) S.data[q.id] = d[q.id]; });
  S.consentTraitement = true; S.consentBrouillon = true;
  S.ecran = typeof o.etape === "string" && o.etape !== "accueil" ? o.etape : (COLLAB ? "identite" : "porte");
  purger();
  return true;
}
function charger() {
  if (COLLAB && !CODE) { S.ecran = "lien"; return dessiner(true); }
  if (!(CODE && ENVOI_ACTIF)) return dessiner(true);
  S.chargement = true; dessiner();
  fetch(urlApi("/brouillon", { mode: MODE, m: CODE })).then(function (r) { return r.json(); }).then(function (j) {
    S.chargement = false;
    if (j && j.recu === true) S.ecran = "deja";
    else if (j && j.ok === true && typeof j.brouillon === "string" && restaurer(j.brouillon)) S.info = "";
    dessiner(true);
  }, function () { S.chargement = false; dessiner(true); });
}

// ── Navigation ──────────────────────────────────────────────────────────────
function avancer() {
  purger();
  var c = ecranCourant();
  var prochain = c.liste[c.i + 1];
  if (prochain) allerA(prochain.k);
  planifierSauvegarde();
}
function suivant() { avancer(); }
function precedent() {
  var c = ecranCourant();
  if (c.i > 0) allerA(c.liste[c.i - 1].k);
}

charger();
})();
`;
