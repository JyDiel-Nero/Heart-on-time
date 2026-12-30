/**
 * Adresses réelles du site des livres (books.jydielintime.com) — Cloudflare Pages Function
 *
 * - Sert index.html sur /, /notos, /argeste, /boree, /zephyr, /integrale, /kairos,
 *   /kairos/<identifiant>, /yeay, /yeay/<identifiant> et /acheter, avec le titre, la description, l'adresse canonique
 *   et les balises Open Graph propres à chaque section (lues dans data/*.json, donc modifiables dans le CMS).
 * - Génère /sitemap.xml à partir des sections visibles et des mini-recueils Kaïros publiés.
 * - Une section masquée (data/site.json → sections) ou un mini-recueil non publié renvoie vers l'accueil.
 * - Tout le reste (/admin, /api/auth, /data, images…) passe sans changement.
 *
 * Adresses, image de partage et fin des titres : modifiables dans le CMS (data/site.json → adresses,
 * image_partage, suffixe_titre ; image_partage de chaque recueil ; couverture des mini-recueils).
 * Une ancienne adresse par défaut (/notos…) redirige (301) vers l'adresse choisie dans le CMS.
 * La logique des adresses doit rester identique à celle d'index.html (P0, RES, adresses()).
 */
var ORIGIN = 'https://books.jydielintime.com';
var P0 = { ete: 'notos', desert: 'argeste', oasis: 'boree', printemps: 'zephyr', integrale: 'integrale', kairos: 'kairos', yeay: 'yeay', acheter: 'acheter' };
var COLL = ['kairos', 'yeay'];
var RES = { admin: 1, api: 1, data: 1, images: 1, functions: 1 };
var TOMES = ['ete', 'desert', 'oasis', 'printemps'];
var IMAGE_DEFAUT = 'https://jydielintime.com/images/clock.jpg';

function adresses(a) {
  a = a || {}; var P = { accueil: '/' }, vus = {};
  for (var k in P0) {
    var v = String(a[k] || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!v || vus[v] || RES[v]) v = P0[k];
    vus[v] = 1; P[k] = '/' + v;
  }
  return P;
}
function suffixe(D) { var s = D.site || {}; var v = ('suffixe_titre' in s) ? s.suffixe_titre : 'JyDiel In-Time'; return v ? ' — ' + v : ''; }
function absolue(u) { u = String(u || '').trim(); if (!u) return ''; if (/^https?:\/\//i.test(u)) return u; return ORIGIN + (u.charAt(0) === '/' ? '' : '/') + u; }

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
  var a = await Promise.all(['site', 'home', 'integrale', 'achats', 'tome1', 'tome2', 'tome3', 'tome4', 'kairos', 'yeay'].map(function (n) { return lire(ctx, n); }));
  return { site: a[0], home: a[1], integrale: a[2], achats: a[3], tomes: [a[4], a[5], a[6], a[7]], kairos: a[8], yeay: a[9] };
}

function visible(D, k) { var sc = (D.site && D.site.sections) || {}; if (k === 'yeay' && !(D.yeay && D.yeay.titre)) return false; return sc[k] !== false; }
function recueils(D, c) { c = c || 'kairos'; return ((D[c] && D[c].recueils) || []).filter(function (m) { return m && m.publie !== false && sl(m.slug); }); }

function route(chemin, P) {
  var p = chemin.replace(/\/+$/, '') || '/', k, seg = p.split('/');
  for (k in P) if (P[k] === p) return { cle: k };
  for (k in P0) if ('/' + P0[k] === p) return { cle: k, ancienne: true };
  if (seg.length === 3 && seg[2]) {
    var s = sl(decodeURIComponent(seg[2]));
    for (var i = 0; i < COLL.length; i++) {
      var c = COLL[i];
      if ('/' + seg[1] === P[c]) return { cle: 'item', coll: c, slug: s };
      if (seg[1] === P0[c]) return { cle: 'item', coll: c, slug: s, ancienne: true };
    }
  }
  return null;
}
function premierSegment(chemin) { return (chemin.split('/')[1] || ''); }

function meta(D, r, P) {
  var H = D.home || {}, livre = H.title || 'Cœur assaisonné', S = D.site || {};
  var titre = livre, desc = H.subtitle || '', chemin = '/', image = S.image_partage || '';
  var i = TOMES.indexOf(r.cle);
  if (i >= 0) {
    var t = D.tomes[i] || {};
    titre = txt(t.title) + (t.sous_titre ? ' · ' + txt(t.sous_titre) : '') + ' — ' + livre;
    desc = t.lead || t.traverse || desc; chemin = P[r.cle]; image = t.image_partage || image;
  } else if (r.cle === 'integrale') {
    titre = txt(D.integrale.title || 'L’Intégrale') + ' — ' + livre; desc = premierParagraphe(D.integrale.corps) || desc; chemin = P.integrale;
  } else if (r.cle === 'kairos' || r.cle === 'yeay') {
    var C = D[r.cle] || {};
    titre = txt(C.titre || (r.cle === 'kairos' ? 'Kaïros' : 'Yeay')) + ' — ' + livre; desc = C.intro || desc; chemin = P[r.cle]; image = C.image_partage || image;
  } else if (r.cle === 'acheter') {
    titre = txt(D.achats.titre || 'Acheter') + ' — ' + livre; desc = D.achats.intro || desc; chemin = P.acheter;
  } else if (r.cle === 'item') {
    var m = r.item, C2 = D[r.coll] || {};
    titre = txt(m.titre) + ' — ' + livre; desc = m.resume || C2.intro || desc; chemin = P[r.coll] + '/' + sl(m.slug); image = m.image_partage || m.image || C2.image_partage || image;
  }
  return { titre: titre + suffixe(D), desc: court(desc), url: ORIGIN + chemin, image: absolue(image) || IMAGE_DEFAUT };
}

function Attr(nom, valeur) { this.nom = nom; this.valeur = valeur; }
Attr.prototype.element = function (el) { el.setAttribute(this.nom, this.valeur); };
function Texte(valeur) { this.valeur = valeur; }
Texte.prototype.element = function (el) { el.setInnerContent(this.valeur); };

async function sitemap(ctx) {
  var D = await donnees(ctx), P = adresses(D.site && D.site.adresses), u = ['/'];
  ['ete', 'desert', 'oasis', 'printemps', 'integrale', 'kairos', 'yeay', 'acheter'].forEach(function (k) { if (visible(D, k)) u.push(P[k]); });
  COLL.forEach(function (c) { if (visible(D, c)) recueils(D, c).forEach(function (m) { u.push(P[c] + '/' + sl(m.slug)); }); });
  var corps = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    u.map(function (p) { return '  <url><loc>' + xml(ORIGIN + p) + '</loc></url>'; }).join('\n') + '\n</urlset>\n';
  return new Response(corps, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}

export async function onRequest(ctx) {
  var req = ctx.request;
  if (req.method !== 'GET' && req.method !== 'HEAD') return ctx.next();
  var url = new URL(req.url);
  if (url.pathname === '/sitemap.xml') return sitemap(ctx);
  var seg = premierSegment(url.pathname);
  if (seg === '' && url.pathname !== '/') return ctx.next();
  if (RES[seg] || seg.indexOf('.') >= 0) return ctx.next();
  try {
    var D = await donnees(ctx), P = adresses(D.site && D.site.adresses);
    var r = route(url.pathname, P);
    if (!r) return ctx.next();
    if (r.ancienne) {
      var cible = r.cle === 'item' ? P[r.coll] + '/' + r.slug : P[r.cle];
      if (cible !== url.pathname.replace(/\/+$/, '')) return Response.redirect(new URL(cible, url).toString(), 301);
    }
    if (r.cle === 'item') {
      var item = null;
      if (visible(D, r.coll)) recueils(D, r.coll).forEach(function (m) { if (sl(m.slug) === r.slug) item = m; });
      if (!item) return Response.redirect(new URL('/', url).toString(), 302);
      r.item = item;
    } else if (r.cle !== 'accueil' && !visible(D, r.cle)) {
      return Response.redirect(new URL('/', url).toString(), 302);
    }
    var page = await ctx.env.ASSETS.fetch(new URL('/', url));
    if (!page.ok) return ctx.next();
    var m = meta(D, r, P);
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
      .on('meta[property="og:image"]', new Attr('content', m.image))
      .on('meta[name="twitter:image"]', new Attr('content', m.image))
      .transform(new Response(page.body, { status: 200, headers: h }));
    return sortie;
  } catch (e) {
    return ctx.next();
  }
}
