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

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const auth = req.headers["x-admin-token"];
  if (!process.env.ADMIN_UPLOAD_TOKEN || auth !== process.env.ADMIN_UPLOAD_TOKEN) {
    return res.status(401).json({ error: "Não autorizado" });
  }

  const { filename, folder = "hits", contentType = "audio/mpeg" } = req.body || {};
  if (!filename) return res.status(400).json({ error: "filename obrigatório" });

  const safeFolder = String(folder).replace(/[^a-z0-9_-]/gi, "").toLowerCase() || "geral";
  const safeName = String(filename).replace(/[^a-zA-Z0-9._-]/g, "_");
  const key = `${safeFolder}/${safeName}`;

  const command = new PutObjectCommand({
    Bucket: process.env.R2_BUCKET || "radar-fm-autodj",
    Key: key,
    ContentType: contentType,
  });

  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 120 });
  const publicUrl = `${(process.env.R2_PUBLIC_URL || "").replace(/\/$/, "")}/${encodeURI(key)}`;

  return res.status(200).json({ uploadUrl, publicUrl, key });
}
