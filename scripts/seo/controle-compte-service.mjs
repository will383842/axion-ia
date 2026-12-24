#!/usr/bin/env node
/**
 * P-gsc-10 : contrôle à blanc du compte de service Google. Dit si le compte voit la propriété Search
 * Console. LECTURE SEULE : n'écrit rien, n'allume rien. N'affiche ni la clé ni l'adresse du compte.
 *
 *   GSC_SA_JSON et GSC_PROPERTY_URL dans l'environnement, puis (Node 24) :
 *   node scripts/seo/controle-compte-service.mjs
 *
 * Code de sortie : 0 si le compte voit la propriété, 1 sinon.
 */
import { controlerCompteService } from "../../src/server/google-compte-service/index.ts";

const r = await controlerCompteService();
console.log(`${r.voit ? "OUI" : "NON"} : ${r.message}`);
process.exitCode = r.voit ? 0 : 1;
