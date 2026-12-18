import Dual from "./Dual";
import { createRoot } from "react-dom/client";
import { HashRouter, Routes, Route } from "react-router-dom";
import Session from "./Session";
createRoot(document.getElementById("root")!).render(
  <HashRouter>
    <Routes>
      <Route path="/dual" element={<Dual />} />
      <Route path="/:id?" element={<Session />} />
    </Routes>
  </HashRouter>,
);
