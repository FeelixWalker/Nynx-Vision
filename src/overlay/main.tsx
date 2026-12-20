import "./vision-fit.css";
import "./vision-tools.css";
import "./vision-settings.css";
import "./opticStack.css";
import "./optic.css";
import "./opticLids.css";
import "./opticGlass.css";
import "./opticForms.css";
import "./opticReadout.css";
import "./iris.css";
import React from "react";
import ReactDOM from "react-dom/client";
import { EncounterGraph } from "./VisionTools";
import { SupplyOverlayApp } from "./SupplyOverlayApp";
import { RecoveryBoundary } from '../components/RecoveryBoundary';
import "./styles.css";
import "./responsive.css";
import "../interface-presets.css";
import "../premium-frames.css";
import "../elemental-themes.css";
import "./manager-layout.css";
import "./panel-blur.css";
import "../control-fit.css";
import "./selection-state.css";
import "../nynx-brand.css";
import "../sprite-alignment.css";
import "../preset-consistency.css";
import "./vision-brand.css";
import "./panel-surfaces.css";
import "./vision-instruments.css";

ReactDOM.createRoot(document.getElementById("overlay-root")!).render(
  <React.StrictMode>
    <RecoveryBoundary label="NYNX VISION">{new URLSearchParams(location.search).get("encounters")==="1"?<EncounterGraph expanded/>:<SupplyOverlayApp />}</RecoveryBoundary>
  </React.StrictMode>,
);
import '../nynx-emblem-controls.css';
