"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ModelEditor } from "./ModelEditor";
import { ZonePage } from "./ZonePage";
import "./model.css";

// 🏭 MASTER DATA › MODEL LINE: one master, two ways to work on it
//   MODEL = zones, machines, points of use and flows set on the 3D plant · TABLE = the form page (workstations, FINAL, STATION LOGIN)
//   the model stays mounted under the table: an edit in progress and the loaded plant are still there when coming back
export function ModelLineMaster() {
  const params = useSearchParams();
  const [view, setView] = useState<"MODEL" | "TABLE">(params.get("view")?.toUpperCase() === "TABLE" ? "TABLE" : "MODEL");
  const [seen, setSeen] = useState(view === "MODEL");
  const [station, setStation] = useState<{ zoneId: number | null; n: number }>({ zoneId: null, n: 0 });
  const go = (v: "MODEL" | "TABLE") => {
    setView(v);
    if (v === "MODEL") setSeen(true);
  };
  // the page stays alive when left: a new ?zone= link shows the model again
  const zone = params.get("zone");
  const [link, setLink] = useState(zone);
  if (link !== zone) {
    setLink(zone);
    if (zone) go("MODEL");
  }
  const tabs = (
    <div className="mlm-seg is-view" role="tablist" aria-label="VIEW" style={{ ["--n" as string]: view === "MODEL" ? 0 : 1, ["--c" as string]: 2 }}>
      <span aria-hidden />
      {(["MODEL", "TABLE"] as const).map((v) => (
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
        <div className="absolute inset-0" inert={view !== "MODEL"}>
          <ModelEditor
            tabs={tabs}
            active={view === "MODEL"}
            startZone={zone}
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
