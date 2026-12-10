import { createEdge, createNode } from "./flow";
import { getSymbol } from "./symbols";
import { DEFAULT_SETTINGS, type EdgeKind, type FlowDocument, type MifcEdge, type MifcNode, type TokenKind } from "./types";

function handles(a: MifcNode, b: MifcNode): [string, string] {
  const aw = a.width ?? getSymbol(a.data.symbol).width;
  const ah = a.height ?? getSymbol(a.data.symbol).height;
  const bw = b.width ?? getSymbol(b.data.symbol).width;
  const bh = b.height ?? getSymbol(b.data.symbol).height;
  const dx = b.position.x + bw / 2 - (a.position.x + aw / 2);
  const dy = b.position.y + bh / 2 - (a.position.y + ah / 2);
  if (Math.abs(dx) >= Math.abs(dy) * 0.8) return dx >= 0 ? ["r", "l"] : ["l", "r"];
  return dy >= 0 ? ["b", "t"] : ["t", "b"];
}

/**
 * Sample MIFC based on the "Back Plate" chart: material from Panta through
 * Press 1, Press 2 (Zone J), EDP, Final check R/L to CMA, with information flows
 * from Production Control.
 */
export function buildSampleFlow(): FlowDocument {
  const nodes: MifcNode[] = [];
  const n = (key: string, x: number, y: number, patch: Partial<MifcNode["data"]> = {}, size?: [number, number]) => {
    const node = createNode(key, { x, y }, patch);
    if (size) {
      node.width = size[0];
      node.height = size[1];
    }
    nodes.push(node);
    return node;
  };

  // zone dividers & lead-time arrows (decorative)
  for (const x of [330, 640, 1130, 1380, 1680]) n("vline", x, -60, {}, [24, 860]);
  n("double-arrow", 345, 720, { label: "Press 1" }, [290, 30]);
  n("double-arrow", 655, 720, { label: "Press 2 Zone J" }, [470, 30]);
  n("double-arrow", 1145, 720, { label: "EDP & Final" }, [530, 30]);
  n("burst", 1760, -150, { label: "23.40 Day" }, [190, 100]);

  // information
  const computer = n("computer", 60, 60, { label: "" }, [70, 60]);
  const po = n("document", -30, 150, { label: "P/O" }, [60, 44]);
  const picklist = n("document", 170, 150, { label: "Picklist" }, [70, 44]);
  const pc = n("production-control", 1180, 0, {}, [180, 56]);
  const forecast = n("forecast", 1500, 0, { label: "Forcast" }, [100, 60]);
  n("rect", 1500, 110, { label: "INVOICING", textColor: "#1d4ed8", fontSize: 11, strokeWidth: 1 }, [100, 36]);
  const wo1 = n("document", 400, 150, { label: "W/O" }, [64, 44]);
  const wo2 = n("document", 680, 150, { label: "W/O" }, [64, 44]);
  n("text", 760, 96, { label: "Work Production 2\nDay/Time", textColor: "#dc2626", fontSize: 11, bold: false }, [140, 36]);

  // material flow
  const panta = n("supplier", -40, 290, { label: "Panta", subLabel: "2:1:X" }, [80, 80]);
  const incoming = n("staging-area", 70, 290, { label: "Incoming Area" }, [100, 70]);
  const coil = n("stock-pile", 210, 300, { label: "6 Coil", subLabel: "15600 Pcs" }, [60, 80]);
  const press1 = n("process-box", 400, 270, {
    label: "PM-300-02",
    leadTime: { shift: "1 SHIFT", workingTimeText: "08.00-17.00+OT", infoLT: 10, processLT: 3, stockLT: 1312 },
  }, [110, 100]);
  n("operator", 425, 390, {}, [56, 52]);
  const s2 = n("stock-pile", 550, 300, { label: "7800 Pcs" }, [56, 76]);
  const zoneJ = n("process-line", 680, 270, {
    label: "Zone J",
    leadTime: { shift: "1 SHIFT", workingTimeText: "08.00-17.00+OT", infoLT: 28, processLT: 10, stockLT: 2025 },
  }, [270, 110]);
  n("operator", 790, 400, {}, [56, 52]);
  const fin1 = n("final-check", 980, 285, { label: "Final" }, [80, 80]);
  n("operator", 990, 385, {}, [56, 52]);
  const s3 = n("stock-pile", 1080, 300, { label: "RH = 6740 Pcs", subLabel: "LH = 6740 Pcs" }, [56, 76]);
  const edp = n("process-box", 1180, 285, {
    label: "EDP",
    leadTime: { shift: "2 SHIFT", workingTimeText: "(08.00-17.00)-(20.00-05.00)", infoLT: 15, processLT: 221, stockLT: 940 },
  }, [100, 80]);
  n("operator", 1160, 390, {}, [56, 52]);
  n("operator", 1250, 390, {}, [56, 52]);
  const finR = n("final-check", 1420, 220, { label: "Final R", includeInLeadTime: true, leadTime: { shift: "1 SHIFT", infoLT: 5, processLT: 27, stockLT: 667 } }, [76, 76]);
  const finL = n("final-check", 1420, 380, { label: "Final L" }, [76, 76]);
  n("box-stack", 1510, 228, { label: "" }, [52, 52]);
  n("box-stack", 1510, 388, { label: "" }, [52, 52]);
  const s4 = n("stock-pile", 1600, 300, { label: "2 Day" }, [56, 76]);
  const staging = n("staging-area", 1710, 290, { label: "Staging & Shipping Area" }, [110, 70]);
  n("truck", 1840, 290, { label: "", subLabel: "" }, [90, 60]);
  const cma = n("customer", 1950, 270, { label: "CMA", subLabel: "1:2:x" }, [86, 86]);

  // data notes
  n("data-note", 360, 500, {}, [200, 120]);
  n("data-note", 680, 500, { label: "Line Press 2 Zone J\nCT.= 10 Sec\nTT.= 10.27 Sec\nATT.= 14.38 Sec\nOP.= 2 Person\nOA.= %\nProductivity = Pcs/Hr" }, [200, 120]);
  n("data-note", 1150, 500, { label: "Line EDP\nCT/Hg.= 195 Sec\nLead Time Line = 3.68 Hr.\nTT.= 10.27 Sec\nOP.= 2 Person\nProductivity = Pcs/Hr" }, [200, 120]);
  n("data-note", 1400, 500, { label: "Line Final Check\nCT.= 27 Sec\nTT.= 20.54 Sec\nATT.= 28.76 Sec\nOP.= 2 Person\nProductivity = Pcs/Hr" }, [200, 120]);
  n("data-box", 1720, 470, {}, [230, 190]);
  n("forklift", 470, 650, { label: "" }, [70, 56]);
  n("forklift", 880, 650, { label: "" }, [70, 56]);
  n("worker-cart", 1400, 650, { label: "" }, [70, 60]);

  const edges: MifcEdge[] = [];
  const e = (a: MifcNode, b: MifcNode, kind: EdgeKind, order: number, token: TokenKind = "auto", label?: string) => {
    const [sh, th] = handles(a, b);
    const edge = createEdge(a.id, b.id, kind, order, sh, th);
    edge.data = { ...edge.data!, token, label };
    edges.push(edge);
  };

  // information flow (blue dashed)
  e(cma, forecast, "info-manual", 1, "document", "Forcast");
  e(forecast, pc, "info-manual", 2, "document");
  e(pc, wo1, "info-manual", 3, "document");
  e(pc, wo2, "info-manual", 3, "document");
  e(pc, edp, "info-manual", 3, "document");
  e(wo1, press1, "info-manual", 4, "document");
  e(wo2, zoneJ, "info-manual", 4, "document");
  e(computer, po, "info-electronic", 5, "signal");
  e(computer, picklist, "info-electronic", 5, "signal");
  e(po, panta, "info-manual", 6, "document", "P/O");
  // material flow
  e(panta, incoming, "transport", 7, "truck");
  e(incoming, coil, "material-flow", 8, "forklift");
  e(picklist, coil, "info-manual", 8, "document");
  e(coil, press1, "material-push", 9, "box");
  e(press1, s2, "material-push", 10, "box");
  e(s2, zoneJ, "material-flow", 11, "forklift");
  e(zoneJ, fin1, "material-push", 12, "box");
  e(fin1, s3, "material-flow", 13, "worker-carry");
  e(s3, edp, "withdrawal", 14, "worker-cart");
  e(edp, finR, "material-push", 15, "box");
  e(edp, finL, "material-push", 15, "box");
  e(finR, s4, "material-flow", 16, "tugger");
  e(finL, s4, "material-flow", 16, "tugger");
  e(s4, staging, "material-flow", 17, "worker-cart");
  e(staging, cma, "transport", 18, "truck", "Shipping");

  return {
    schema: 1,
    nodes,
    edges,
    meta: { settings: { ...DEFAULT_SETTINGS, stepDurationMs: 1900, loopDelayMs: 1500 } },
  };
}
