export const config = {
  runtime: "edge",
};

const ARK_IMAGES_URL = "https://ark.cn-beijing.volces.com/api/v3/images/generations";

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...extraHeaders,
    },
  });
}

export default async function handler(req) {
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405, { Allow: "POST" });
  }

  const apiKey = process.env.ARK_API_KEY || "";
  const defaultModel = process.env.ARK_IMAGE_MODEL || "doubao-seedream-4-5-251128";
  if (!apiKey) {
    return json(
      {
        error:
          "Missing ARK_API_KEY. Please configure it in Vercel project env vars (Authorization: Bearer).",
      },
      500
    );
  }

  let incoming;
  try {
    incoming = await req.json();
  } catch {
    incoming = {};
  }

  const prompt = incoming && incoming.prompt ? String(incoming.prompt).trim() : "";
  if (!prompt) return json({ error: "Missing prompt" }, 400);

  const model = incoming && incoming.model ? String(incoming.model) : defaultModel;

  let imageField = incoming && incoming.image;
  if (imageField === undefined && incoming && Array.isArray(incoming.images) && incoming.images.length > 0) {
    imageField = incoming.images.length === 1 ? incoming.images[0] : incoming.images;
  }
  if (imageField === undefined || imageField === null || imageField === "") {
    return json({ error: "Missing images (or image) reference input" }, 400);
  }

  // Ark Seedream expects `image` field, and supports url or data:image/...;base64,...
  const upstreamBody = {
    model,
    prompt,
    image: imageField,
    watermark: false,
    response_format: incoming?.response_format || "url",
    size: incoming?.size || "2K",
  };

  // Pass through a small set of optional knobs when provided
  const optionalKeys = [
    "sequential_image_generation",
    "sequential_image_generation_options",
    "optimize_prompt_options",
    "n",
  ];
  for (const k of optionalKeys) {
    if (incoming && incoming[k] !== undefined) upstreamBody[k] = incoming[k];
  }

  let upstreamResp;
  try {
    upstreamResp = await fetch(ARK_IMAGES_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(upstreamBody),
    });
  } catch (e) {
    return json({ error: e?.message || "Network error" }, 502);
  }

  const text = await upstreamResp.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = { raw: text };
  }

  return json(payload, upstreamResp.status);
}

