import React from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App.jsx";
import "./styles.css";
import "./display-uppercase.css";
import { ensureHashRoute, installHashRouteLinkGuard } from "./lib/appLocation.js";

ensureHashRoute();
installHashRouteLinkGuard();
createRoot(document.getElementById("root")).render(
  <React.StrictMode><HashRouter><App /></HashRouter></React.StrictMode>,
);
