import React from "react";
import { createRoot } from "react-dom/client";
import * as TSL from "three/tsl";
import * as THREE from "three/webgpu";
import "infima/dist/css/default/default.css";
import "@site/src/css/custom.css";
import { OBJECTS } from "@site/src/components/OfficeWorld/objects/registry";
import OfficeNextPage from "@site/src/pages/office-next";

Object.assign(window, { officeObjects: OBJECTS, officeThree: { THREE, TSL } });

const root = createRoot(document.getElementById("__docusaurus") as HTMLElement);
const visit = (): void => root.render(<OfficeNextPage />);
visit();
Object.assign(window, { officePage: { visit, leave: () => root.render(null) } });
