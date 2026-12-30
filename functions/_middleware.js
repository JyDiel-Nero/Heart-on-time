/**
 * Adresses réelles du site des livres (books.jydielintime.com) — Cloudflare Pages Function
 *
 * - Sert index.html sur /, /notos, /argeste, /boree, /zephyr, /integrale, /kairos,
 *   /kairos/<identifiant> et /acheter, avec le titre, la description, l'adresse canonique
 *   et les balises Open Graph propres à chaque section (lues dans data/*.json, donc modifiables dans le CMS).
 * - Génère /sitemap.xml à partir des sections visibles et des mini-recueils Kaïros publiés.
 * - Une section masquée (data/site.json → sections) ou un mini-recueil non publié renvoie vers l'accueil.
 * - Tout le reste (/admin, /api/auth, /data, images…) passe sans changement.
 *
 * Les adresses doivent rester identiques à la table P d'index.html.
 */
var ORIGIN = 'https://books.jydielintime.com';
var P = { accueil: '/', ete: '/notos', desert: '/argeste', oasis: '/boree', printemps: '/zephyr', integrale: '/integrale', kairos: '/kairos', acheter: '/acheter' };
var TOMES = ['ete', 'desert', 'oasis', 'printemps'];
var SUFFIXE = ' — JyDiel In-Time';

function sl(s) { return String(s || '').replace(/[^a-z0-9-]/gi, ''); }
function txt(s) { return String(s == null ? '' : s).replace(/<[^>]*>/g, '').replace(/[*_#>`\[\]]/g, '').replace(/\(https?:[^)]*\)/g, '').replace(/\s+/g, ' ').trim(); }
function court(s) { s = txt(s); if (s.length <= 160) return s; var c = s.slice(0, 157); var i = c.lastIndexOf(' '); return (i > 100 ? c.slice(0, i) : c) + '…'; }
function premierParagraphe(md) {
  var l = String(md || '').split(/\r?\n/);
  for (var i = 0; i < l.length; i++) { var x = l[i].trim(); if (x && !/^(#|>|[-*+]\s)/.test(x)) return x; }
  return '';
}
function xml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

async function lire(ctx, nom) {
  try {
    var r = await ctx.env.ASSETS.fetch(new URL('/data/' + nom + '.json', ctx.request.url));
    if (!r.ok) return {};
    return await r.json();
  } catch (e) { return {}; }
}

async function donnees(ctx) {
  var a = await Promise.all(['site', 'home', 'integrale', 'achats', 'tome1', 'tome2', 'tome3', 'tome4', 'kairos'].map(function (n) { return lire(ctx, n); }));
  return { site: a[0], home: a[1], integrale: a[2], achats: a[3], tomes: [a[4], a[5], a[6], a[7]], kairos: a[8] };
}

function visible(D, k) { var sc = (D.site && D.site.sections) || {}; return sc[k] !== false; }
function recueils(D) { return ((D.kairos && D.kairos.recueils) || []).filter(function (m) { return m && m.publie !== false && sl(m.slug); }); }

function route(chemin) {
  var p = chemin.replace(/\/+$/, '') || '/';
  for (var k in P) if (P[k] === p) return { cle: k };
  var m = p.match(/^\/kairos\/([^\/]+)$/);
  if (m) return { cle: 'kairos-item', slug: sl(decodeURIComponent(m[1])) };
  return null;
}

function meta(D, r) {
  var H = D.home || {}, livre = H.title || 'Cœur assaisonné';
  var titre = livre, desc = H.subtitle || '', chemin = '/';
  var i = TOMES.indexOf(r.cle);
  if (i >= 0) {
    var t = D.tomes[i] || {};
    titre = txt(t.title) + (t.sous_titre ? ' · ' + txt(t.sous_titre) : '') + ' — ' + livre;
    desc = t.lead || t.traverse || desc; chemin = P[r.cle];
  } else if (r.cle === 'integrale') {
    titre = txt(D.integrale.title || 'L’Intégrale') + ' — ' + livre; desc = premierParagraphe(D.integrale.corps) || desc; chemin = P.integrale;
  } else if (r.cle === 'kairos') {
    titre = txt(D.kairos.titre || 'Kaïros') + ' — ' + livre; desc = D.kairos.intro || desc; chemin = P.kairos;
  } else if (r.cle === 'acheter') {
    titre = txt(D.achats.titre || 'Acheter') + ' — ' + livre; desc = D.achats.intro || desc; chemin = P.acheter;
  } else if (r.cle === 'kairos-item') {
    var m = r.item;
    titre = txt(m.titre) + ' — ' + livre; desc = m.resume || D.kairos.intro || desc; chemin = '/kairos/' + sl(m.slug);
  }
  return { titre: titre + SUFFIXE, desc: court(desc), url: ORIGIN + chemin };
}

function Attr(nom, valeur) { this.nom = nom; this.valeur = valeur; }
Attr.prototype.element = function (el) { el.setAttribute(this.nom, this.valeur); };
function Texte(valeur) { this.valeur = valeur; }
Texte.prototype.element = function (el) { el.setInnerContent(this.valeur); };

async function sitemap(ctx) {
  var D = await donnees(ctx), u = ['/'];
  ['ete', 'desert', 'oasis', 'printemps', 'integrale', 'kairos', 'acheter'].forEach(function (k) { if (visible(D, k)) u.push(P[k]); });
  if (visible(D, 'kairos')) recueils(D).forEach(function (m) { u.push('/kairos/' + sl(m.slug)); });
  var corps = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    u.map(function (p) { return '  <url><loc>' + xml(ORIGIN + p) + '</loc></url>'; }).join('\n') + '\n</urlset>\n';
  return new Response(corps, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}

export async function onRequest(ctx) {
  var req = ctx.request;
  if (req.method !== 'GET' && req.method !== 'HEAD') return ctx.next();
  var url = new URL(req.url);
  if (url.pathname === '/sitemap.xml') return sitemap(ctx);
  var r = route(url.pathname);
  if (!r) return ctx.next();
  try {
    var D = await donnees(ctx);
    if (r.cle === 'kairos-item') {
      var item = null;
      if (visible(D, 'kairos')) recueils(D).forEach(function (m) { if (sl(m.slug) === r.slug) item = m; });
      if (!item) return Response.redirect(new URL('/', url).toString(), 302);
      r.item = item;
    } else if (r.cle !== 'accueil' && !visible(D, r.cle)) {
      return Response.redirect(new URL('/', url).toString(), 302);
    }
    var page = await ctx.env.ASSETS.fetch(new URL('/', url));
    if (!page.ok) return ctx.next();
    var m = meta(D, r);
    var h = new Headers(page.headers);
    h.set('content-type', 'text/html; charset=utf-8');
    h.set('cache-control', 'public, max-age=0, must-revalidate');
    var sortie = new HTMLRewriter()
      .on('title', new Texte(m.titre))
      .on('meta[name="description"]', new Attr('content', m.desc))
      .on('link[rel="canonical"]', new Attr('href', m.url))
      .on('meta[property="og:title"]', new Attr('content', m.titre))
      .on('meta[property="og:description"]', new Attr('content', m.desc))
      .on('meta[property="og:url"]', new Attr('content', m.url))
      .on('meta[name="twitter:title"]', new Attr('content', m.titre))
      .on('meta[name="twitter:description"]', new Attr('content', m.desc))
      .transform(new Response(page.body, { status: 200, headers: h }));
    return sortie;
  } catch (e) {
    return ctx.next();
  }
}
