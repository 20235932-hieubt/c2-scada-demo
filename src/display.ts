import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
} from "react";
import { useNavigate } from "react-router-dom";
import type { Profile } from "./access";
export type Display = "monitor" | "workspace" | "combined";
const changed = "c2-display";
export const Screen = createContext<{
  display: Display;
  id: number;
  select: (id: number) => void;
}>({ display: "combined", id: 1, select: () => {} });
function subscribe(fn: () => void) {
  window.addEventListener("storage", fn);
  window.addEventListener(changed, fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener(changed, fn);
  };
}
export function useDisplay(
  route: string | undefined,
  profile?: Profile | null,
) {
  const display: Display =
    route === "monitor" || route === "workspace" ? route : "combined";
  const key =
    profile && display !== "combined" ? "c2.display." + profile.user : "";
  const saved = useSyncExternalStore(subscribe, () =>
    key ? localStorage.getItem(key) : null,
  );
  const requested =
    display === "combined"
      ? Number(route)
      : profile
        ? Number(
            saved?.split(":")[0] === String(profile.expires)
              ? saved?.split(":")[1]
              : 0,
          )
        : 25;
  const select = useCallback(
    (id: number) => {
      if (!key || !profile) return;
      localStorage.setItem(key, profile.expires + ":" + id);
      window.dispatchEvent(new Event(changed));
    },
    [key, profile],
  );
  return { display, requested, select };
}
export function useScreenNavigation() {
  const { display, select } = useContext(Screen);
  const navigate = useNavigate();
  return useCallback(
    (path: string) => {
      if (display === "combined") navigate(path);
      else select(Number(path.slice(1)));
    },
    [display, navigate, select],
  );
}
