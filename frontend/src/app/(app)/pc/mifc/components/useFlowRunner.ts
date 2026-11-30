"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MifcEdge } from "../lib/types";

/**
 * idle      – nothing playing
 * running   – the current step is animating
 * paused    – animation frozen mid-step
 * step-wait – step mode: the current step finished, waiting for "next step"
 * done      – reached the end (test run / step mode)
 */
export type RunnerStatus = "idle" | "running" | "paused" | "step-wait" | "done";

interface Options {
  /** steps in play order; each step = edges that move at the same time */
  groups: MifcEdge[][];
  stepDurationMs: number;
  loopDelayMs: number;
}

export function groupDuration(group: MifcEdge[], fallback: number) {
  return Math.max(400, ...group.map((e) => Number(e.data?.durationMs) || fallback));
}

/**
 * Plays the flow (point N → point N+1).
 * - start(true)  : continuous loop (view mode)
 * - start(false) : play everything once (Test Run)
 * - startStep()  : play one step at a time; nextStep()/prevStep()/playStep(i)
 */
export function useFlowRunner({ groups, stepDurationMs, loopDelayMs }: Options) {
  const [status, setStatus] = useState<RunnerStatus>("idle");
  const [index, setIndex] = useState(-1);
  const [loop, setLoop] = useState(false);
  const [stepMode, setStepMode] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [cycle, setCycle] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const play = useCallback((i: number) => {
    clear();
    setIndex(i);
    setRunKey((k) => k + 1);
    setStatus("running");
  }, []);

  const start = useCallback(
    (withLoop: boolean) => {
      clear();
      if (groups.length === 0) {
        setStatus("idle");
        setIndex(-1);
        return;
      }
      setLoop(withLoop);
      setStepMode(false);
      setCycle(0);
      play(0);
    },
    [groups.length, play],
  );

  /** step mode from the first step */
  const startStep = useCallback(() => {
    if (groups.length === 0) return;
    setLoop(false);
    setStepMode(true);
    setCycle(0);
    play(0);
  }, [groups.length, play]);

  /** play step i only (step mode) */
  const playStep = useCallback(
    (i: number) => {
      if (i < 0 || i >= groups.length) return;
      setLoop(false);
      setStepMode(true);
      play(i);
    },
    [groups.length, play],
  );

  const nextStep = useCallback(() => {
    if (groups.length === 0) return;
    setLoop(false);
    setStepMode(true);
    if (status === "idle" || status === "done") return play(0);
    const next = status === "step-wait" || status === "paused" || status === "running" ? index + 1 : 0;
    if (next >= groups.length) {
      clear();
      setIndex(groups.length);
      setStatus("done");
      return;
    }
    play(next);
  }, [groups.length, status, index, play]);

  const prevStep = useCallback(() => {
    if (groups.length === 0) return;
    setLoop(false);
    setStepMode(true);
    const cur = Math.min(index, groups.length - 1);
    // replay the current step if it is still playing, otherwise go one back
    play(Math.max(0, status === "running" ? cur - 1 : cur - (status === "step-wait" || status === "done" ? 1 : 0)));
  }, [groups.length, status, index, play]);

  /** leave step mode and play the remaining steps automatically */
  const continueAuto = useCallback(
    (withLoop: boolean) => {
      setStepMode(false);
      setLoop(withLoop);
      const next = status === "step-wait" ? index + 1 : Math.max(0, index);
      if (next >= groups.length) {
        if (withLoop) return play(0);
        clear();
        setIndex(groups.length);
        setStatus("done");
        return;
      }
      play(next);
    },
    [status, index, groups.length, play],
  );

  const stop = useCallback(() => {
    clear();
    setStepMode(false);
    setStatus("idle");
    setIndex(-1);
  }, []);

  const pause = useCallback(() => {
    clear();
    setStatus((s) => (s === "running" ? "paused" : s));
  }, []);

  const resume = useCallback(() => {
    setStatus((s) => (s === "paused" ? "running" : s));
    setRunKey((k) => k + 1);
  }, []);

  // drive the steps
  useEffect(() => {
    if (status !== "running") return;
    if (index < 0) return;
    if (index >= groups.length) {
      // end-of-cycle frame: everything visited; loop restarts after a pause
      if (!loop || groups.length === 0) return;
      timer.current = setTimeout(() => {
        setCycle((c) => c + 1);
        setIndex(0);
        setRunKey((k) => k + 1);
      }, loopDelayMs);
      return clear;
    }
    const dur = groupDuration(groups[index], stepDurationMs);
    timer.current = setTimeout(() => {
      if (stepMode) {
        // wait for the user; the last step ends the run
        setStatus(index + 1 >= groups.length ? "done" : "step-wait");
        if (index + 1 >= groups.length) setIndex(groups.length);
      } else if (index + 1 < groups.length) {
        setIndex(index + 1);
        setRunKey((k) => k + 1);
      } else if (loop) {
        setIndex(groups.length);
      } else {
        setIndex(groups.length);
        setStatus("done");
      }
    }, dur + 120);
    return clear;
  }, [status, index, groups, loop, stepMode, stepDurationMs, loopDelayMs]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clamp when steps are removed mid-run (repo behaviour)
    if (index > groups.length) setIndex(groups.length);
  }, [groups.length, index]);

  useEffect(() => clear, []);

  const derived = useMemo(() => {
    const animating = (status === "running" || status === "paused") && index >= 0 && index < groups.length;
    const active = animating ? groups[index] : [];
    /** the step the user is looking at (highlight in the list) */
    const current = index >= 0 && index < groups.length && status !== "idle" ? groups[index] : [];
    const visitedEdgeIds = new Set<string>();
    const visitedNodeIds = new Set<string>();
    if (status !== "idle") {
      const upto = status === "step-wait" ? index + 1 : Math.max(0, index);
      groups.slice(0, upto).forEach((g) =>
        g.forEach((e) => {
          visitedEdgeIds.add(e.id);
          visitedNodeIds.add(e.source);
          visitedNodeIds.add(e.target);
        }),
      );
    }
    return {
      active,
      current,
      activeEdgeIds: new Set(active.map((e) => e.id)),
      currentEdgeIds: new Set(current.map((e) => e.id)),
      sourceNodeIds: new Set(active.map((e) => e.source)),
      targetNodeIds: new Set(active.map((e) => e.target)),
      visitedEdgeIds,
      visitedNodeIds,
      activeDuration: active.length ? groupDuration(active, stepDurationMs) : stepDurationMs,
    };
  }, [status, index, groups, stepDurationMs]);

  return {
    status,
    index,
    loop,
    stepMode,
    cycle,
    runKey,
    total: groups.length,
    ...derived,
    start,
    startStep,
    playStep,
    nextStep,
    prevStep,
    continueAuto,
    stop,
    pause,
    resume,
  };
}
