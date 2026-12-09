const admin = require("firebase-admin");

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n")
    })
  });
}

const db = admin.firestore();

function decodeHtmlEntities(str = "") {
  return String(str)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripHtml(html = "") {
  return decodeHtmlEntities(
    String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|h1|h2|h3|h4|li|div|article)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

function toAbsoluteUrl(url, base = "https://www.limeiranews.com") {
  if (!url) return "";
  const clean = decodeHtmlEntities(url.trim());
  if (clean.startsWith("http://") || clean.startsWith("https://")) return clean;
  if (clean.startsWith("//")) return `https:${clean}`;
  return new URL(clean, base).toString();
}

function parseTagPageHtml(html, tagUrl) {
  const results = [];
  const seenUrls = new Set();

  // Procura links de postagens do Wix Blog (geralmente /post/...)
  const linkRegex = /<a[^>]+href=["']([^"']*\/post\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;

  while ((match = linkRegex.exec(html)) !== null) {
    const absUrl = toAbsoluteUrl(match[1], tagUrl);
    if (seenUrls.has(absUrl)) continue;

    const innerHtml = match[2] || "";
    const imgMatch = innerHtml.match(/<img[^>]+src=["']([^"']+)["']/i) ||
                     innerHtml.match(/data-src=["']([^"']+)["']/i);
    const titleMatch = innerHtml.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i);

    const rawTitle = titleMatch ? stripHtml(titleMatch[1]) : stripHtml(innerHtml);
    if (!rawTitle || rawTitle.length < 4) continue;

    seenUrls.add(absUrl);
    results.push({
      title: rawTitle,
      image: imgMatch ? toAbsoluteUrl(imgMatch[1], tagUrl) : "",
      externalUrl: absUrl
    });
  }

  return results;
}

async function fetchArticleDetails(articleUrl) {
  try {
    const res = await fetch(articleUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; RadarFMBot/1.0)" }
    });
    if (!res.ok) return {};
    const html = await res.text();

    const ogImage =
      (html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) || [])[1] ||
      (html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i) || [])[1] ||
      "";

    const ogDesc =
      (html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) || [])[1] ||
      (html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) || [])[1] ||
      "";

    const articleMatch =
      html.match(/<article[^>]*>([\s\S]*?)<\/article>/i) ||
      html.match(/data-hook=["']post-description["'][^>]*>([\s\S]*?)<\/div>/i);

    const bodyText = articleMatch ? stripHtml(articleMatch[1]) : stripHtml(ogDesc);

    return {
      image: ogImage ? toAbsoluteUrl(ogImage, articleUrl) : "",
      subtitle: stripHtml(ogDesc).slice(0, 160),
      content: bodyText || stripHtml(ogDesc)
    };
  } catch (e) {
    return {};
  }
}

module.exports = async (req, res) => {
  const authHeader = req.headers.authorization || "";
  const cronSecret = process.env.CRON_SECRET || "";
  if (cronSecret && authHeader !== `Bearer ${cronSecret}` && req.query.key !== cronSecret) {
    return res.status(401).json({ ok: false, error: "Não autorizado" });
  }

  try {
    const tagUrl = process.env.LIMEIRA_ESPORTE_URL || "https://www.limeiranews.com/blog/tags/esporte";
    const pageRes = await fetch(tagUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; RadarFMBot/1.0)" }
    });

    if (!pageRes.ok) {
      return res.status(502).json({
        ok: false,
        error: `Falha ao acessar ${tagUrl} (HTTP ${pageRes.status})`
      });
    }

    const html = await pageRes.text();
    const found = parseTagPageHtml(html, tagUrl).slice(0, 4);

    if (!found.length) {
      return res.status(200).json({
        ok: true,
        synced: 0,
        message: "Nenhuma matéria encontrada na página da tag esporte (pode exigir renderização JS no Wix)."
      });
    }

    const enriched = [];
    for (let i = 0; i < found.length; i++) {
      const item = found[i];
      const details = await fetchArticleDetails(item.externalUrl);
      const image = details.image || item.image || "https://radarfm.vercel.app/Logo/logo%20RadarFM.png";
      const subtitle = details.subtitle || item.title;
      const content = details.content || subtitle;

      enriched.push({
        docId: `esporte_ln_${i + 1}`,
        data: {
          title: item.title,
          subtitle,
          content,
          image,
          badge: "ESPORTE",
          tags: ["ESPORTE", "LIMEIRA NEWS"],
          section: "institucional",
          featured: false,
          externalUrl: item.externalUrl,
          dateLabel: new Date().toLocaleDateString("pt-BR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            timeZone: "America/Sao_Paulo"
          }),
          createdAt: Date.now() - i * 1000,
          updatedAt: Date.now()
        }
      });
    }

    const batch = db.batch();
    const validIds = new Set(enriched.map(e => e.docId));

    enriched.forEach(({ docId, data }) => {
      batch.set(db.collection("news").doc(docId), data, { merge: true });
    });

    // Remove documentos antigos apenas desta sincronização de esporte que não estão mais no top 4
    const existingSnap = await db.collection("news").get();
    existingSnap.docs.forEach(doc => {
      if (doc.id.startsWith("esporte_ln_") && !validIds.has(doc.id)) {
        batch.delete(doc.ref);
      }
    });

    await batch.commit();

    return res.status(200).json({
      ok: true,
      source: tagUrl,
      synced: enriched.length,
      items: enriched.map(e => ({ title: e.data.title, link: e.data.externalUrl })),
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};
