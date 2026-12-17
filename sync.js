// Cloudflare Pages Function: /api/sync
// Binding required in Cloudflare Pages → Settings → Functions → KV namespace bindings:
// Variable name: BESTIE_KV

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

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  });
}

export async function onRequestGet({ env }) {
  try {
    if (!env.BESTIE_KV) {
      return json({ ok: false, error: "BESTIE_KV binding not configured yet." }, 503);
    }
    const raw = await env.BESTIE_KV.get(KV_KEY);
    if (!raw) {
      return json({ ok: true, data: null });
    }
    return json({ ok: true, data: JSON.parse(raw) });
  } catch (err) {
    return json({ ok: false, error: String(err) }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.BESTIE_KV) {
      return json({ ok: false, error: "BESTIE_KV binding not configured yet." }, 503);
    }
    const body = await request.json();
    const incoming = body && body.data ? body.data : body;
    if (!incoming || typeof incoming !== "object") {
      return json({ ok: false, error: "Invalid payload" }, 400);
    }

    const existingRaw = await env.BESTIE_KV.get(KV_KEY);
    const existing = existingRaw ? JSON.parse(existingRaw) : {};

    // Merge chat notes by ID so neither phone accidentally deletes the other's new message
    const noteMap = new Map();
    for (const n of (existing.notes || [])) if (n && n.id) noteMap.set(n.id, n);
    for (const n of (incoming.notes || [])) if (n && n.id) noteMap.set(n.id, n);
    // Honor explicit delete IDs sent from client
    if (Array.isArray(body.deletedNoteIds)) {
      for (const delId of body.deletedNoteIds) noteMap.delete(delId);
    }
    const mergedNotes = Array.from(noteMap.values())
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      .slice(-100);

    // Merge match history by ID so simultaneous games keep both records
    const histMap = new Map();
    for (const h of (existing.history || [])) if (h && h.id) histMap.set(String(h.id), h);
    for (const h of (incoming.history || [])) if (h && h.id) histMap.set(String(h.id), h);
    const mergedHistory = Array.from(histMap.values())
      .sort((a, b) => (b.id || 0) - (a.id || 0))
      .slice(0, 40);

    // Merge live game rooms by newest updatedAt timestamp
    const mergedLiveGames = { ...(existing.liveGames || {}) };
    if (incoming.liveGames && typeof incoming.liveGames === "object") {
      for (const [gid, gstate] of Object.entries(incoming.liveGames)) {
        const prev = mergedLiveGames[gid];
        if (!prev || (gstate && (gstate.updatedAt || 0) >= (prev.updatedAt || 0))) {
          mergedLiveGames[gid] = gstate;
        }
      }
    }

    const merged = {
      ...existing,
      ...incoming,
      notes: mergedNotes,
      history: mergedHistory,
      liveGames: mergedLiveGames,
      updatedAt: Date.now()
    };

    await env.BESTIE_KV.put(KV_KEY, JSON.stringify(merged));
    return json({ ok: true, data: merged });
  } catch (err) {
    return json({ ok: false, error: String(err) }, 500);
  }
}
