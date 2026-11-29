export function subscribeWordPressRoom({ request, roomId, onChange, onError = () => {}, intervalMs = 1500 }) {
  let active = true, timer = null, fingerprint = null, failures = 0;
  let controller;
  async function tick() {
    if (!active) return;
    controller = new AbortController();
    try {
      const room = await request(`/rooms/${encodeURIComponent(roomId)}`, { signal: controller.signal });
      if (!active) return;
      // Lobby membership and readiness can change without a game-state version increment.
      const next = JSON.stringify([room?.state?.state_version ?? null, room?.room?.status, (room?.players || []).map(p => [p.player_id,p.display_name,p.ready,p.connected])]);
      failures = 0;
      if (next !== fingerprint) { fingerprint = next; onChange(room); }
    } catch (error) {
      if (!active || error.name === 'AbortError') return;
      failures++;
      onError(error);
      if ([401,403,404].includes(error.status)) active = false;
    } finally {
      if (active) timer = setTimeout(tick, Math.min(15000, Math.max(500,intervalMs) * 2 ** Math.min(failures,3)));
    }
  }
  void tick();
  return { unsubscribe() { active = false; clearTimeout(timer); controller?.abort(); } };
}
