import fs from "node:fs";
import path from "node:path";
import express from "express";

const app = express();
app.use(express.json({ limit: "25mb" }));

function loadDotEnv() {
  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  const txt = fs.readFileSync(envPath, "utf8");
  for (const line of txt.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}
loadDotEnv();

process.on("unhandledRejection", (err) => {
  console.error("[unhandledRejection]", err);
});
process.on("uncaughtException", (err) => {
  console.error("[uncaughtException]", err);
});

const PORT = Number(process.env.PORT || 5174);
const ARK_API_KEY = process.env.ARK_API_KEY || "";
/** 方舟控制台中的 Seedream 图生图模型 ID，默认 4.5 系 */
const ARK_IMAGE_MODEL = process.env.ARK_IMAGE_MODEL || "doubao-seedream-4-5-251128";
const ARK_IMAGES_URL = "https://ark.cn-beijing.volces.com/api/v3/images/generations";

app.get("/healthz", (_req, res) => res.json({ ok: true }));

// Dev-only: proxy remote image bytes so the browser can draw to canvas without CORS taint
app.get("/api/proxy-image", async (req, res) => {
  try {
    const raw = String(req.query.url || "");
    if (!raw) return res.status(400).json({ error: "Missing url" });

    let target;
    try {
      target = decodeURIComponent(raw);
    } catch {
      target = raw;
    }

    if (!/^https?:\/\//i.test(target)) {
      return res.status(400).json({ error: "Only http(s) URLs are allowed" });
    }

    const upstream = await fetch(target, { redirect: "follow" });
    if (!upstream.ok) {
      return res.status(502).json({ error: `Upstream fetch failed: HTTP ${upstream.status}` });
    }

    const ct = upstream.headers.get("content-type") || "application/octet-stream";
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Content-Type", ct);
    res.setHeader("Cache-Control", "public, max-age=300");

    const buf = Buffer.from(await upstream.arrayBuffer());
    return res.status(200).send(buf);
  } catch (e) {
    return res.status(500).json({ error: e?.message || "proxy error" });
  }
});

app.get("/", (_req, res) => {
  res.sendFile(path.join(process.cwd(), "index.html"));
});

/**
 * 方舟「图片生成」图生图：Bearer API Key（与视觉 CV 的 AK/SK 签名不同）。
 * 请求体支持前端传入 `images`（数组），转发时映射为上游字段 `image`。
 */
app.post("/api/ark/images/generations", async (req, res) => {
  try {
    if (!ARK_API_KEY) {
      return res.status(500).json({
        error:
          "Missing ARK_API_KEY. 请在 .env 中配置方舟 API Key（控制台 → API Key 管理），本接口使用 Authorization: Bearer，而非视觉服务的 AK/SK。",
      });
    }

    const incoming = req.body && typeof req.body === "object" ? { ...req.body } : {};
    const model = incoming.model || ARK_IMAGE_MODEL;
    const prompt = incoming.prompt;
    if (!prompt || !String(prompt).trim()) {
      return res.status(400).json({ error: "Missing prompt" });
    }

    let imageField = incoming.image;
    if (imageField === undefined && Array.isArray(incoming.images) && incoming.images.length > 0) {
      imageField = incoming.images.length === 1 ? incoming.images[0] : incoming.images;
    }
    if (imageField === undefined || imageField === null || imageField === "") {
      return res.status(400).json({ error: "Missing images (or image) reference input" });
    }

    const upstreamBody = {
      model,
      prompt: String(prompt).trim(),
      image: imageField,
      watermark: false,
      response_format: incoming.response_format || "url",
      size: incoming.size || "2K",
    };

    const optionalKeys = [
      "sequential_image_generation",
      "sequential_image_generation_options",
      "optimize_prompt_options",
      "n",
    ];
    for (const k of optionalKeys) {
      if (incoming[k] !== undefined) upstreamBody[k] = incoming[k];
    }

    const r = await fetch(ARK_IMAGES_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ARK_API_KEY}`,
      },
      body: JSON.stringify(upstreamBody),
    });

    const txt = await r.text();
    let json = null;
    try {
      json = JSON.parse(txt);
    } catch {
      json = { raw: txt };
    }
    return res.status(r.status).json(json);
  } catch (e) {
    return res.status(500).json({ error: e?.message || "ark proxy error" });
  }
});

// Local dev only (Vercel deployment uses /api edge functions)
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Dev server running on http://localhost:${PORT}`);
    console.log(`Proxy: GET /api/proxy-image , POST /api/ark/images/generations`);
  });
}
