import type { Inbox } from "./workflow";
import { createContext } from "react";
import type { Profile } from "./access";
export const Auth = createContext<{
  profile: Profile | null;
  overview?: import("./records").Overview;
  inbox: Inbox | null;
  signIn: (user: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  authorize: (
    action: string,
    recipient?: string,
    fields?: Record<string, string>,
  ) => Promise<void>;
} | null>(null);
export async function call(path: string, body?: object) {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-C2": "1",
            "X-User": sessionStorage.getItem("c2.user") || "",
          },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  if (res.status === 401 && path !== "login")
    window.dispatchEvent(new Event("expired"));
  if (res.status === 503)
    throw new Error(
      "Không thể kết nối cơ sở dữ liệu. Kiểm tra cấu hình máy chủ.",
    );
  if (res.status === 429)
    throw new Error(
      "Đăng nhập sai quá nhiều lần. Thử lại sau " +
        (res.headers.get("Retry-After") || "60") +
        " giây.",
    );
  if (!res.ok)
    throw new Error(
      res.status === 409
        ? await res.json()
        : res.status === 403
          ? "Vai trò hiện tại không có quyền thực hiện thao tác này."
          : path === "login"
            ? "Tài khoản hoặc mật khẩu không đúng"
            : "Phiên đăng nhập không hợp lệ.",
    );
  return res.json();
}
