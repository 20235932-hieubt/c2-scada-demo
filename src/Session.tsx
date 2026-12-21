import { subscribe } from "./realtime";
import { Screen, useDisplay } from "./display";
import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import App from "./App";
import { Auth, call } from "./auth";
import type { Profile } from "./access";
import { incidentView, entryRoute, workflowFallback, visible, type Inbox } from "./workflow";
type SessionData = Profile & { inbox: Inbox };
export default function Session() {
  const [profile, set] = useState<SessionData | null>();
  const [overview, setOverview] = useState<import("./records").Overview>();
  const [error, fail] = useState(false);
  const version = useRef(0);
  const nav = useNavigate();
  const after = useRef<{ from: number; to: number } | null>(null);

  const { display, requested: route, select } = useDisplay(useParams().id, profile);
  const [opened, setOpened] = useState(false);
  const legacyReview = route === 32 && profile?.role === "operator" &&
    (profile.inbox.review === "answered" || !!profile.inbox.fields.revMore);
  const requested = profile ? entryRoute(display,legacyReview ? 91 : route,opened) : route;
  useEffect(() => {
    if (!profile) setOpened(false);
    else if (!opened && route===requested) setOpened(true);
  }, [profile,opened,route,requested]);
  const split = display !== "combined";
  const fallback = profile ? workflowFallback(profile.role, profile.inbox) : 25;
  const valid = profile
    ? requested !== 25 && visible(profile.role, profile.inbox, requested)
    : requested === 25;
  const lastCase = useRef<number | undefined>(undefined);
  useEffect(() => {
    lastCase.current =
      valid && [17, 19, 20, 74, 75, 76, 77].includes(requested)
        ? requested
        : undefined;
  }, [valid, requested]);
  const next = after.current;
  const redirect =
    profile &&
    next?.from === requested &&
    visible(profile.role, profile.inbox, next.to)
      ? next.to
      : profile && lastCase.current === requested
        ? incidentView(profile.role, profile.inbox)
        : fallback;
  const id = valid ? requested : redirect;
  useEffect(() => {
    if (profile && display === "workspace" && route !== id) select(id);
  }, [profile, display, route, select, id]);
  useEffect(() => {
    if (after.current?.from !== id) after.current = null;
  }, [id]);
  useEffect(() => {
    const clear = () => {
      version.current++;
      sessionStorage.setItem("c2.user", "locked");
      set(null);
    };
    const check = async () => {
      const current = ++version.current;
      try {
        const value: SessionData | null = await call("session");
        if (current !== version.current) return;
        fail(false);
        const pinned = sessionStorage.getItem("c2.user");
        if (!value || (pinned && pinned !== value.user)) {
          const snapshot = await call("overview");
          if (current !== version.current) return;
          setOverview((prev) =>
            JSON.stringify(prev) === JSON.stringify(snapshot) ? prev : snapshot,
          );
          clear();
          return;
        }
        sessionStorage.setItem("c2.user", value.user);
        set((prev) =>
          JSON.stringify(prev) === JSON.stringify(value) ? prev : value,
        );
      } catch {
        if (current === version.current) fail(true);
      }
    };
    void check();
    const cloud =
      !import.meta.env.C2_MONGO && Boolean(import.meta.env.VITE_SUPABASE_URL);
    const stop = subscribe(check);
    let checking = false;
    const timer = setInterval(
      async () => {
        if (checking) return;
        checking = true;
        try {
          await check();
        } finally {
          checking = false;
        }
      },
      cloud ? (profile?.inbox.shared?.pending?.length ? 1200 : 6000) : 950,
    );
    window.addEventListener("focus", check);
    window.addEventListener("expired", clear);
    function otherTab(e: StorageEvent) {
      if (e.key !== "c2.auth") return;
      if (display === "monitor" && e.newValue?.startsWith("workspace:")) {
        sessionStorage.removeItem("c2.user");
        void check();
      } else clear();
    }
    window.addEventListener("storage", otherTab);
    return () => {
      version.current++;
      stop();
      clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("expired", clear);
      window.removeEventListener("storage", otherTab);
    };
  }, [display, profile?.inbox.shared?.pending?.length]);
  useEffect(() => {
    if (!profile) return;
    const timer = setTimeout(
      () => window.dispatchEvent(new Event("expired")),
      Math.max(0, profile.expires - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [profile]);
  if (error)
    return (
      <button onClick={() => location.reload()}>
        Không kết nối được máy chủ. Thử lại
      </button>
    );
  if (profile === undefined) return <p role="status">Đang kiểm tra phiên…</p>;

  async function signIn(user: string, password: string) {
    const account: SessionData = await call("login", { user, password });
    version.current++;
    sessionStorage.setItem("c2.user", account.user);
    set(account);
    localStorage.setItem("c2.auth", display + ":" + Date.now());

  }
  async function signOut() {
    await call("logout", {});
    window.dispatchEvent(new Event("expired"));
    localStorage.setItem("c2.auth", String(Date.now()));
    if (!split) nav("/25", { replace: true });
  }
  return (
    <Auth.Provider
      value={{
        profile,
        overview: profile ? undefined : overview,
        inbox: profile?.inbox ?? null,
        signIn,
        signOut,
        authorize: async (action, recipient, fields) => {
          const inbox: Inbox = await call("action", {
            action,
            recipient,
            fields,
          });
          const destinations: Record<string, number> = {
            approve: 87,
            reject: 87,
            confirm: 50,
            restart: 50,
            receive: 24,
            inspect: 1,
            conclude: fields?.repair === "yes" ? 17 : 16,
            reassign: 19,
            withdraw: 21,
            assign: 19,
            finish: 20,
            update: 75,
          };
          if (action === "selectTicket" && profile)
            destinations.selectTicket = incidentView(profile.role, inbox);
          if (action === "selectWork") {
            const next = inbox.jobs?.find((j) => j.id === fields?.id);
            destinations.selectWork =
              next?.target ??
              (fields?.kind === "request"
                ? 13
                : fields?.station === "05"
                  ? 79
                  : 29);
          }
          if (destinations[action])
            after.current = { from: id, to: destinations[action] };
          version.current++;
          set((previous) =>
            previous && previous.user === profile?.user
              ? { ...previous, inbox }
              : previous,
          );
        },
      }}
    >
      <Screen.Provider value={{ id, display, select }}>
        {!split && route !== id && <Navigate to={"/" + id} replace />}
        <App key={(profile?.user || "guest") + display} />
      </Screen.Provider>
    </Auth.Provider>
  );
}
