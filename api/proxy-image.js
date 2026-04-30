export const config = {
  runtime: "edge",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export default async function handler(req) {
  const urlObj = new URL(req.url);
  const raw = urlObj.searchParams.get("url") || "";
  if (!raw) return json({ error: "Missing url" }, 400);

  let target = raw;
  try {
    target = decodeURIComponent(raw);
  } catch {
    // keep raw
  }
  if (!/^https?:\/\//i.test(target)) return json({ error: "Only http(s) URLs are allowed" }, 400);

  let upstream;
  try {
    upstream = await fetch(target, { redirect: "follow" });
  } catch (e) {
    return json({ error: e?.message || "Upstream fetch failed" }, 502);
  }
  if (!upstream.ok) return json({ error: `Upstream fetch failed: HTTP ${upstream.status}` }, 502);

  const ct = upstream.headers.get("content-type") || "application/octet-stream";
  const buf = await upstream.arrayBuffer();
  return new Response(buf, {
    status: 200,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Content-Type": ct,
      "Cache-Control": "public, max-age=300",
    },
  });
}

