const KV_KEY = "badmosh_vs_don_state_v4";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/sync") {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" } });
      }
      if (!env.BESTIE_KV) return json({ ok: false, error: "BESTIE_KV binding missing" }, 503);
      if (request.method === "GET") {
        const raw = await env.BESTIE_KV.get(KV_KEY);
        return json({ ok: true, data: raw ? JSON.parse(raw) : null });
      }
      if (request.method === "POST") {
        const body = await request.json();
        const incoming = body && body.data ? body.data : body;
        if (!incoming || typeof incoming !== "object") return json({ ok: false, error: "Invalid payload" }, 400);
        const existingRaw = await env.BESTIE_KV.get(KV_KEY);
        const existing = existingRaw ? JSON.parse(existingRaw) : {};
        const noteMap = new Map();
        for (const n of (existing.notes || [])) if (n && n.id) noteMap.set(n.id, n);
        for (const n of (incoming.notes || [])) if (n && n.id) noteMap.set(n.id, n);
        if (Array.isArray(body.deletedNoteIds)) for (const id of body.deletedNoteIds) noteMap.delete(id);
        const mergedNotes = Array.from(noteMap.values()).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).slice(-100);
        const histMap = new Map();
        for (const h of (existing.history || [])) if (h && h.id) histMap.set(String(h.id), h);
        for (const h of (incoming.history || [])) if (h && h.id) histMap.set(String(h.id), h);
        const mergedHistory = Array.from(histMap.values()).sort((a, b) => (b.id || 0) - (a.id || 0)).slice(0, 40);
        const mergedLiveGames = { ...(existing.liveGames || {}) };
        if (incoming.liveGames && typeof incoming.liveGames === "object") {
          for (const [gid, gstate] of Object.entries(incoming.liveGames)) {
            const prev = mergedLiveGames[gid];
            if (!prev || (gstate && (gstate.updatedAt || 0) >= (prev.updatedAt || 0))) mergedLiveGames[gid] = gstate;
          }
        }
        const merged = { ...existing, ...incoming, notes: mergedNotes, history: mergedHistory, liveGames: mergedLiveGames, updatedAt: Date.now() };
        await env.BESTIE_KV.put(KV_KEY, JSON.stringify(merged));
        return json({ ok: true, data: merged });
      }
    }
    return env.ASSETS.fetch(request);
  }
};
                                                                    
