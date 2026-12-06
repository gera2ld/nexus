// The page a share link opens with ?view (share.html): one shared file in
// Nexus's viewers, for anyone with the link. It needs no sign-in; the
// share's password, if any, was typed on the server's own page.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ShareView } from "./ShareView";
import "../index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ShareView />
  </StrictMode>,
);
