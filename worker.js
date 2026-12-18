const KV_KEY = "badmosh_vs_don_state_v5";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "Pragma": "no-cache",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  });
}

function mergeRoleMeta(a = {}, b = {}) {
  return {
    lastReadAt: Math.max(a.lastReadAt || 0, b.lastReadAt || 0),
    lastSeen: Math.max(a.lastSeen || 0, b.lastSeen || 0),
    typingAt: (b.typingAt || 0) >= (a.typingAt || 0) ? (b.typingAt || 0) : (a.typingAt || 0),
    typingUpdatedAt: Math.max(a.typingUpdatedAt || 0, b.typingUpdatedAt || 0)
  };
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

        // Merge WhatsApp notes by ID (prefer newer updatedAt so edits/stars/reactions sync!)
        const noteMap = new Map();
        for (const n of (existing.notes || [])) if (n && n.id) noteMap.set(n.id, n);
        for (const n of (incoming.notes || [])) {
          if (!n || !n.id) continue;
          const prev = noteMap.get(n.id);
          if (!prev || (n.updatedAt || n.createdAt || 0) >= (prev.updatedAt || prev.createdAt || 0)) noteMap.set(n.id, n);
        }
        if (Array.isArray(body.deletedNoteIds)) for (const id of body.deletedNoteIds) noteMap.delete(id);
        const mergedNotes = Array.from(noteMap.values()).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).slice(-150);

        // Merge auto-saved gallery photos by ID
        const galMap = new Map();
        for (const g of (existing.gallery || [])) if (g && g.id) galMap.set(g.id, g);
        for (const g of (incoming.gallery || [])) if (g && g.id) galMap.set(g.id, g);
        if (Array.isArray(body.deletedGalleryIds)) for (const id of body.deletedGalleryIds) galMap.delete(id);
        const mergedGallery = Array.from(galMap.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 25);

        // Respect scoreResetAt so 0-0 reset does not resurrect old history
        const scoreResetAt = Math.max(existing.scoreResetAt || 0, incoming.scoreResetAt || 0);
        const histMap = new Map();
        for (const h of (existing.history || [])) if (h && h.id && (h.id || 0) >= scoreResetAt) histMap.set(String(h.id), h);
        for (const h of (incoming.history || [])) if (h && h.id && (h.id || 0) >= scoreResetAt) histMap.set(String(h.id), h);
        const mergedHistory = Array.from(histMap.values()).sort((a, b) => (b.id || 0) - (a.id || 0)).slice(0, 40);

        // Merge live games by updatedAt
        const mergedLiveGames = { ...(existing.liveGames || {}) };
        if (incoming.liveGames && typeof incoming.liveGames === "object") {
          for (const [gid, gstate] of Object.entries(incoming.liveGames)) {
            const prev = mergedLiveGames[gid];
            if (!prev || (gstate && (gstate.updatedAt || 0) >= (prev.updatedAt || 0))) mergedLiveGames[gid] = gstate;
          }
        }

        // Smart merge chatMeta: per-role read receipts/typing + latest shared wallpaper
        const em = existing.chatMeta || {};
        const im = incoming.chatMeta || {};
        const ew = em.wallpaper || { mode: "classic", updatedAt: 0 };
        const iw = im.wallpaper || { mode: "classic", updatedAt: 0 };
        const mergedWallpaper = (iw.updatedAt || 0) >= (ew.updatedAt || 0) ? iw : ew;
        const ed = em.disappear || { mode: "off", updatedAt: 0 };
        const id = im.disappear || { mode: "off", updatedAt: 0 };
        const mergedDisappear = (id.updatedAt || 0) >= (ed.updatedAt || 0) ? id : ed;
        const mergedChatMeta = {
          badmosh: mergeRoleMeta(em.badmosh, im.badmosh),
          don: mergeRoleMeta(em.don, im.don),
          wallpaper: mergedWallpaper,
          disappear: mergedDisappear
        };

                const disMode = mergedDisappear.mode || "off";
        const nowTs = Date.now();
        const finalNotes = mergedNotes.filter(n => {
          if (disMode === "24h" && nowTs - (n.createdAt || 0) > 86400000) return false;
          if (disMode === "7d" && nowTs - (n.createdAt || 0) > 604800000) return false;
          return true;
        });
        // Keep newer reset score when scoreResetAt bumps
        let finalScores = incoming.scores || existing.scores;
        let finalStreak = incoming.streak || existing.streak;
        if ((incoming.scoreResetAt || 0) > (existing.scoreResetAt || 0)) {
          finalScores = incoming.scores;
          finalStreak = incoming.streak || { owner: null, count: 0 };
        }
        const merged = {
          ...existing,
          ...incoming,
          scores: finalScores,
          streak: finalStreak,
          notes: finalNotes,
          gallery: mergedGallery,
          history: mergedHistory,
          liveGames: mergedLiveGames,
          chatMeta: mergedChatMeta,
          scoreResetAt,
          updatedAt: Date.now()
        };
        await env.BESTIE_KV.put(KV_KEY, JSON.stringify(merged));
        return json({ ok: true, data: merged });
      }
    }
    return env.ASSETS.fetch(request);
  }
};
