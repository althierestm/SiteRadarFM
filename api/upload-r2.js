import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

function extractToken(req) {
  const headerToken = req.headers["x-admin-token"];
  if (headerToken) return String(headerToken).trim();
  const auth = String(req.headers.authorization || "").trim();
  if (auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return "";
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const expectedToken = String(process.env.ADMIN_UPLOAD_TOKEN || "").trim();
  const providedToken = extractToken(req);

  if (!expectedToken || providedToken !== expectedToken) {
    return res.status(401).json({ error: "Não autorizado" });
  }

  const { filename, folder = "hits", contentType = "audio/mpeg" } = req.body || {};
  if (!filename) {
    return res.status(400).json({ error: "filename obrigatório" });
  }

  const safeFolder = String(folder).replace(/[^a-z0-9_-]/gi, "").toLowerCase() || "geral";
  const safeName = String(filename).replace(/[^a-zA-Z0-9._-]/g, "_");
  const uniquePrefix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const key = `${safeFolder}/${uniquePrefix}_${safeName}`;

  const command = new PutObjectCommand({
    Bucket: process.env.R2_BUCKET || "radar-fm-autodj",
    Key: key,
    ContentType: contentType,
  });

  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 120 });
  const basePublicUrl = String(process.env.R2_PUBLIC_URL || "").replace(/\/$/, "");
  const publicUrl = basePublicUrl ? `${basePublicUrl}/${encodeURI(key)}` : "";

  return res.status(200).json({ uploadUrl, publicUrl, key });
}
