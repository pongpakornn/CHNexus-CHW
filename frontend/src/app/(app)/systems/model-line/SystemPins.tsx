"use client";

import Link from "next/link";
import { memo, useEffect, useRef, type RefObject } from "react";
import type { PinView } from "./pins";

// 📍 one pin = speech bubble with its tail on the spot · the engine moves .slp-pin, React only draws what is inside
type Act = (p: PinView) => void;

const Pin = memo(function Pin({ pin, order, edit, picked, onPin }: { pin: PinView; order: number; edit: boolean; picked: boolean; onPin: Act }) {
  const { sys } = pin;
  const off = sys.state === "denied" || sys.state === "unknown";
  const title = `${sys.name} · ${sys.sub}`;
  const body = (
    <>
      <span className="slp-pill">
        <span className="slp-art" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {sys.art && <img src={sys.art} alt="" draggable={false} />}
        </span>
        <span className="slp-tx">
          <b>
            {sys.name}
            {sys.plan && <em className="slp-plan">ON PLAN</em>}
          </b>
          <span>{sys.sub}</span>
        </span>
      </span>
      {/* open at the top: covers the pill's outline, so pill + tail read as one shape */}
      <svg className="slp-tail" viewBox="0 0 32 30" aria-hidden>
        <path d="M2 0 16 28 30 0" fill="#fff" stroke="#15171a" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    </>
  );
  return (
    <div className={`slp-pin${edit && off ? " is-off" : ""}${picked ? " is-picked" : ""}`} data-pin={pin.id} style={{ visibility: "hidden" }}>
      <div className="slp-drop" style={{ "--i": order, "--c": sys.color } as React.CSSProperties}>
        {!edit && sys.href ? (
          <Link href={sys.href} className="slp-bub" title={title} draggable={false}>
            {body}
          </Link>
        ) : (
          <button type="button" className="slp-bub" title={title} aria-haspopup="dialog" onClick={() => onPin(pin)}>
            {body}
          </button>
        )}
      </div>
    </div>
  );
});

export function SystemPins({ hostRef, canvasRef, pins, first, edit, moving, picked, onPin }: { hostRef: RefObject<HTMLDivElement | null>; canvasRef: RefObject<HTMLCanvasElement | null>; pins: PinView[]; first: number[]; edit: boolean; moving: boolean; picked: number | null; onPin: Act }) {
  const dragged = useRef(false);

  // the wheel over a pin zooms the model
  useEffect(() => {
    const host = hostRef.current;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      canvasRef.current?.dispatchEvent(new WheelEvent("wheel", e));
    };
    host?.addEventListener("wheel", onWheel, { passive: false });
    return () => host?.removeEventListener("wheel", onWheel);
  }, [hostRef, canvasRef]);

  // a press on a pin opens it, a drag that starts on a pin moves the model: past 5 px the press is handed to the canvas
  const onDown = (e: React.PointerEvent) => {
    dragged.current = false;
    const { pointerId, pointerType, clientX, clientY, button, buttons } = e;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId || Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < 5) return;
      stop();
      dragged.current = true;
      canvasRef.current?.dispatchEvent(new PointerEvent("pointerdown", { pointerId, pointerType, clientX, clientY, button, buttons, bubbles: true }));
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };

  return (
    <div
      ref={hostRef}
      className={`slp-layer${moving ? " is-moving" : ""}`}
      onPointerDown={onDown}
      onClickCapture={(e) => {
        if (!dragged.current || !e.detail) return; // detail 0 = keyboard
        dragged.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {pins.map((p) => (
        <Pin key={p.id} pin={p} order={Math.max(0, first.indexOf(p.id))} edit={edit} picked={picked === p.id} onPin={onPin} />
      ))}
    </div>
  );
}
