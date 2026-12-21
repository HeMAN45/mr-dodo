import React from "react";
import { createRoot } from "react-dom/client";
import { Dashboard } from "./Dashboard";
import { Overlay, Dot } from "./Overlay";
import "./styles.css";

const view = new URLSearchParams(window.location.search).get("view");
if (view === "overlay" || view === "dot")
  document.documentElement.classList.add("transparent-window");
createRoot(document.getElementById("root")!).render(
  view === "overlay" ? <Overlay /> : view === "dot" ? <Dot /> : <Dashboard />,
);
