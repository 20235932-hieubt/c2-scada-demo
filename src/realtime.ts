// Subscribe only to an invalidation signal. The authenticated API supplies the data.
export function subscribe(refresh: () => void) {
  if (import.meta.env.C2_MONGO) return () => {};
  const base = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key || !key.startsWith("sb_publishable_")) return () => {};
  let socket: WebSocket | undefined,
    closed = false,
    retry = 0,
    heartbeat = 0,
    ref = 0;
  function connect() {
    if (closed) return;
    const url = new URL("/realtime/v1/websocket", base);
    url.protocol = "wss:";
    url.searchParams.set("apikey", key);
    url.searchParams.set("vsn", "1.0.0");
    const ws = (socket = new WebSocket(url));
    const send = (topic: string, event: string, payload: object) => {
      if (ws.readyState === 1)
        ws.send(JSON.stringify({ topic, event, payload, ref: String(++ref) }));
    };
    ws.onopen = () => {
      send("realtime:c2_signal", "phx_join", {
        config: {
          broadcast: { self: false },
          presence: { key: "" },
          postgres_changes: [
            { event: "UPDATE", schema: "public", table: "c2_signal" },
          ],
        },
      });
      heartbeat = window.setInterval(
        () => send("phoenix", "heartbeat", {}),
        25000,
      );
    };
    ws.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
      if (msg.event === "postgres_changes") refresh();
    };
    ws.onclose = () => {
      clearInterval(heartbeat);
      if (!closed) retry = window.setTimeout(connect, 10000);
    };
  }
  connect();
  return () => {
    closed = true;
    clearTimeout(retry);
    clearInterval(heartbeat);
    socket?.close();
  };
}
