"use client";
import { createContext, useContext } from "react";

export interface RunState {
  status: "idle" | "running" | "paused" | "step-wait" | "done";
  /** edges moving in the current step (same order number = run together) */
  activeEdgeIds: Set<string>;
  sourceNodeIds: Set<string>;
  targetNodeIds: Set<string>;
  visitedEdgeIds: Set<string>;
  visitedNodeIds: Set<string>;
  /** Changes every step so the moving token restarts */
  runKey: number;
  /** duration of the current step */
  stepDurationMs: number;
  /** default duration when an edge has none */
  defaultDurationMs: number;
  editable: boolean;
  /** moving dots on every line (view mode) */
  ambient: boolean;
  /** Node waiting to be used as "point 1" in pick mode */
  pickSourceId: string | null;
  /** inline label editing (double-click) */
  onEditLabel?: (nodeId: string, label: string) => void;
}

export const EMPTY_RUN: RunState = {
  status: "idle",
  activeEdgeIds: new Set(),
  sourceNodeIds: new Set(),
  targetNodeIds: new Set(),
  visitedEdgeIds: new Set(),
  visitedNodeIds: new Set(),
  runKey: 0,
  stepDurationMs: 2200,
  defaultDurationMs: 2200,
  editable: true,
  ambient: false,
  pickSourceId: null,
};

export const RunContext = createContext<RunState>(EMPTY_RUN);
export const useRun = () => useContext(RunContext);
