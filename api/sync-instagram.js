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
const GRAPH_VERSION = "v21.0";

async function refreshFacebookToken(currentToken) {
  try {
    const appId = process.env.FB_APP_ID;
    const appSecret = process.env.FB_APP_SECRET;
    if (!appId || !appSecret || !currentToken) return currentToken;

    const url = `https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(appId)}&client_secret=${encodeURIComponent(appSecret)}&fb_exchange_token=${encodeURIComponent(currentToken)}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data && data.access_token) {
      return data.access_token;
    }
  } catch (e) {}
  return currentToken;
}

async function resolveInstagramAccountId(token) {
  if (process.env.IG_ACCOUNT_ID) {
    return String(process.env.IG_ACCOUNT_ID).trim();
  }

  const accountsUrl = `https://graph.facebook.com/${GRAPH_VERSION}/me/accounts?fields=id,name,instagram_business_account{id,username},connected_instagram_account{id,username}&access_token=${encodeURIComponent(token)}`;
  const res = await fetch(accountsUrl);
  const data = await res.json();

  if (!res.ok || !Array.isArray(data.data)) {
    throw new Error(`Falha ao listar páginas: ${JSON.stringify(data)}`);
  }

  const targetUsername = (process.env.IG_TARGET_USERNAME || "limeiranews_")
    .toLowerCase()
    .replace(/^@/, "");

  const foundAccounts = [];
  for (const page of data.data) {
    const igObj = page.instagram_business_account || page.connected_instagram_account;
    if (igObj && igObj.id) {
      foundAccounts.push({
        pageName: page.name,
        id: igObj.id,
        username: (igObj.username || "").toLowerCase()
      });
      if (igObj.username && igObj.username.toLowerCase() === targetUsername) {
        return igObj.id;
      }
    }
  }

  throw new Error(
    `Conta @${targetUsername} não encontrada. Contas encontradas: ${JSON.stringify(foundAccounts)}`
  );
}

module.exports = async (req, res) => {
  const authHeader = req.headers.authorization || "";
  const cronSecret = process.env.CRON_SECRET || "";
  if (cronSecret && authHeader !== `Bearer ${cronSecret}` && req.query.key !== cronSecret) {
    return res.status(401).json({ ok: false, error: "Não autorizado" });
  }

  try {
    const configRef = db.collection("site_data").doc("instagram_sync");
    const configSnap = await configRef.get();
    const savedData = configSnap.exists ? configSnap.data() : {};

    let token = process.env.IG_ACCESS_TOKEN || savedData.accessToken;
    if (!token) {
      return res.status(400).json({ ok: false, error: "IG_ACCESS_TOKEN não configurado" });
    }

    const tokenChanged = Boolean(process.env.IG_ACCESS_TOKEN && process.env.IG_ACCESS_TOKEN !== savedData.accessToken);
    const lastRefresh = savedData.lastTokenRefresh || 0;
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    if (tokenChanged || Date.now() - lastRefresh > sevenDaysMs) {
      const renewed = await refreshFacebookToken(token);
      if (renewed) {
        token = renewed;
        await configRef.set({
          accessToken: token,
          lastTokenRefresh: Date.now()
        }, { merge: true });
      }
    }

    const igAccountId = await resolveInstagramAccountId(token);
    await configRef.set({ igAccountId, targetUsername: "limeiranews" }, { merge: true });

    const fields = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp";
    const mediaUrl = `https://graph.facebook.com/${GRAPH_VERSION}/${igAccountId}/media?fields=${fields}&limit=6&access_token=${encodeURIComponent(token)}`;
    const igRes = await fetch(mediaUrl);
    const igJson = await igRes.json();

    if (!igRes.ok || !Array.isArray(igJson.data)) {
      return res.status(502).json({ ok: false, details: igJson });
    }

    const posts = igJson.data.slice(0, 6);
    const batch = db.batch();

    posts.forEach((post, index) => {
      const imageUrl = post.media_type === "VIDEO"
        ? (post.thumbnail_url || post.media_url)
        : (post.media_url || post.thumbnail_url);

      const cleanCaption = (post.caption || "Confira no Instagram @limeiranews")
        .replace(/\s+/g, " ")
        .trim();

      const docRef = db.collection("feed").doc(`ig_post_${index + 1}`);
      batch.set(docRef, {
        order: index + 1,
        igId: post.id,
        image: imageUrl || "",
        caption: cleanCaption,
        link: post.permalink || "https://instagram.com/limeiranews",
        mediaType: post.media_type || "IMAGE",
        updatedAt: Date.now()
      });
    });

    const existingSnap = await db.collection("feed").get();
    const validIds = new Set(posts.map((_, idx) => `ig_post_${idx + 1}`));
    existingSnap.docs.forEach(doc => {
      if (!validIds.has(doc.id)) {
        batch.delete(doc.ref);
      }
    });

    await batch.commit();

    return res.status(200).json({
      ok: true,
      igAccountId,
      username: "limeiranews",
      synced: posts.length,
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};
