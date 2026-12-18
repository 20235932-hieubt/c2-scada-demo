import { useState } from "react";
import css from "./App.module.css";
export default function Dual() {
  const [blocked, setBlocked] = useState(false);
  function launch() {
    const monitor = window.open(
      "#/monitor",
      "c2Monitor",
      "popup,width=1920,height=1080",
    );
    if (!monitor) {
      setBlocked(true);
      return;
    }
    window.location.replace("#/workspace");
  }
  return (
    <main className={css.launch}>
      <section>
        <h1>C2 SCADA · Hai màn hình</h1>
        <p>
          Kéo cửa sổ giám sát sang màn hình thứ nhất. Đăng nhập ở cửa sổ thao
          tác, rồi nhấn F11 trên từng cửa sổ.
        </p>
        <button onClick={launch}>Mở hai màn hình</button>
        {blocked && (
          <p role="alert">
            Trình duyệt đã chặn cửa sổ mới. Hãy cho phép cửa sổ bật lên hoặc mở
            riêng từng liên kết bên dưới.
          </p>
        )}
        <nav>
          <a href="#/monitor" target="_blank" rel="noreferrer">
            01 / Giám sát
          </a>
          <a href="#/workspace">02 / Thao tác</a>
        </nav>
      </section>
    </main>
  );
}
