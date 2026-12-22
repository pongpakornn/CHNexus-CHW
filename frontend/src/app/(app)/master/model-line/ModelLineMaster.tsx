"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ModelEditor } from "./ModelEditor";
import { ZonePage } from "./ZonePage";
import "./model.css";

// 🏭 MASTER DATA › MODEL LINE: one master, three ways to work on it
//   LAYOUT = move / add / remove machines and equipment on the same plant (LayoutPanel)
//   MODEL = zones, machines, points of use and flows set on the 3D plant · TABLE = the form page (workstations, FINAL, STATION LOGIN)
//   the model stays mounted under the table: an edit in progress and the loaded plant are still there when coming back
const VIEWS = ["MODEL", "LAYOUT", "TABLE"] as const;
type View = (typeof VIEWS)[number];

export function ModelLineMaster() {
  const params = useSearchParams();
  const [view, setView] = useState<View>(VIEWS.find((v) => v === params.get("view")?.toUpperCase()) ?? "MODEL");
  const [seen, setSeen] = useState(view !== "TABLE");
  const [station, setStation] = useState<{ zoneId: number | null; n: number }>({ zoneId: null, n: 0 });
  const go = (v: View) => {
    setView(v);
    if (v !== "TABLE") setSeen(true);
  };
  // the page stays alive when left: a new ?zone= link shows the model again
  const zone = params.get("zone");
  const [link, setLink] = useState(zone);
  if (link !== zone) {
    setLink(zone);
    if (zone) go("MODEL");
  }
  const tabs = (
    <div className="mlm-seg is-view" role="tablist" aria-label="VIEW" style={{ ["--n" as string]: VIEWS.indexOf(view), ["--c" as string]: 3 }}>
      <span aria-hidden />
      {VIEWS.map((v) => (
        <button key={v} type="button" role="tab" aria-selected={view === v} className={view === v ? "is-on" : ""} onClick={() => {
            if (v === "TABLE" && view !== "TABLE") setStation((s) => ({ zoneId: null, n: s.n + 1 })); // by its tab: no preset zone
            go(v);
          }}>
          {v}
        </button>
      ))}
    </div>
  );
  return (
    <div className="relative h-full min-h-[460px] overflow-hidden">
      {seen && (
        <div className="absolute inset-0" inert={view === "TABLE"}>
          <ModelEditor
            tabs={tabs}
            active={view === "MODEL"}
            layoutOn={view === "LAYOUT"}
            startZone={zone}
            onLayout={() => go("LAYOUT")}
            onAddStation={(zoneId) => {
              setStation((s) => ({ zoneId, n: s.n + 1 }));
              go("TABLE");
            }}
          />
        </div>
      )}
      {view === "TABLE" && (
        <div className="mlm-table">
          <ZonePage key={station.n} actions={tabs} stationFor={station.zoneId} />
        </div>
      )}
    </div>
  );
}
