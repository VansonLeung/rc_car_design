import { useLayoutEffect, useRef, useState } from "react";
import { axes, fields, type Layout, type Point, type Wheel } from "./model";

export type LinkageKey = "pivot" | "arm" | "rod" | "rack" | "rackY";
export type LinkageEditor = {
  values: Layout;
  change: (key: LinkageKey, value: number) => void;
  highlight: (key?: LinkageKey) => void;
  active?: LinkageKey;
};

type Grip = {
  key: LinkageKey;
  side?: number;
  at: Point;
  axis: Point;
};

function grips(g: Layout, travel: number, wheels: Wheel[], scale: number) {
  const controls: Grip[] = [];
  wheels.forEach((wheel, side) => {
    const sign = side === 0 ? -1 : 1;
    const pivot = sign * g.pivot;
    const rack = sign * g.rack + travel;
    const [x, y] = wheel.hole;
    const [rx, ry] = wheel.rodEnd ?? wheel.hole;
    controls.push(
      { key: "pivot", side, at: [pivot, 0], axis: [sign, 0] },
      { key: "arm", side, at: [x, y], axis: [x - pivot, y] },
      { key: "rack", side, at: [rack, g.rackY], axis: [sign, 0] },
      {
        key: "rod",
        side,
        at: [(rx + rack) / 2, (ry + g.rackY) / 2],
        axis: [rx - rack, ry - g.rackY],
      },
    );
  });
  controls.push({
    key: "rackY",
    at: [travel, g.rackY + 3.4 + 23 / scale],
    axis: [0, 1],
  });
  return controls;
}

export function LinkageHandles({
  g,
  travel,
  wheels,
  editor,
  unit,
  freeze,
  viewWidth,
  viewHeight,
}: {
  g: Layout;
  travel: number;
  wheels: Wheel[];
  editor: LinkageEditor;
  unit: number;
  freeze: (held: boolean) => void;
  viewWidth: number;
  viewHeight: number;
}) {
  const group = useRef<SVGGElement>(null);
  const [size, resize] = useState<[number, number]>([0, 0]);
  const drag = useRef<{
    pointer: number;
    key: LinkageKey;
    axis: Point;
    start: Point;
    value: number;
    scale: number;
  } | null>(null);
  // Keep the grips and touch targets the same size in screen pixels at any zoom.
  useLayoutEffect(() => {
    const svg = group.current!.ownerSVGElement!;
    const observer = new ResizeObserver(() =>
      resize([svg.clientWidth, svg.clientHeight]),
    );
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);
  const scale =
    size[0] && size[1]
      ? Math.min(size[0] / viewWidth, size[1] / viewHeight)
      : 1;

  function update(key: LinkageKey, n: number) {
    const limit = key === "rackY" ? -2000 : 0.1;
    const next = Math.max(limit, Math.min(2000, Math.round(n * 10) / 10));
    if (next !== editor.values[key]) editor.change(key, next);
  }

  return (
    <g
      ref={group}
      className="linkageHandles"
      onPointerMove={(e) => {
        const held = drag.current;
        if (!held || held.pointer !== e.pointerId) return;
        const dx = e.clientX - held.start[0],
          dy = held.start[1] - e.clientY;
        // Project onto the axis at pickup. Link rotation during a drag must not change the scale.
        update(
          held.key,
          held.value + (dx * held.axis[0] + dy * held.axis[1]) / held.scale,
        );
      }}
      onLostPointerCapture={(e) => {
        if (drag.current?.pointer !== e.pointerId) return;
        drag.current = null;
        freeze(false);
        editor.highlight(undefined);
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {grips(g, travel, wheels, scale).map(({ key, at, axis, side }) => {
        const angle = Math.atan2(axis[1], axis[0]);
        const label =
          (side === undefined ? "" : axes[side] + " ") + fields[key];
        const cursor = ["ew-resize", "nesw-resize", "ns-resize", "nwse-resize"][
          (Math.round((angle * 4) / Math.PI) + 4) % 4
        ];
        return (
          <g
            key={key + side}
            data-handle={key}
            data-side={side}
            transform={`translate(${at.join(" ")}) scale(${1 / scale})`}
            role="slider"
            tabIndex={0}
            aria-label={label}
            aria-valuemin={key === "rackY" ? -2000 : 0.1}
            aria-valuemax={2000}
            aria-valuenow={editor.values[key]}
            aria-valuetext={editor.values[key] + " mm"}
            aria-orientation={
              Math.abs(axis[1]) > Math.abs(axis[0]) ? "vertical" : "horizontal"
            }
            className={"grip" + (editor.active === key ? " active" : "")}
            style={{ cursor }}
            onPointerEnter={() => {
              if (!drag.current) editor.highlight(key);
            }}
            onPointerLeave={() => {
              if (!drag.current) editor.highlight(undefined);
            }}
            onFocus={() => editor.highlight(key)}
            onBlur={() => {
              if (!drag.current) editor.highlight(undefined);
            }}
            onKeyDown={(e) => {
              if (
                !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                  e.key,
                )
              )
                return;
              e.preventDefault();
              const direction =
                e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 : -1;
              editor.highlight(key);
              update(
                key,
                editor.values[key] + direction * (e.shiftKey ? 1 : 0.1),
              );
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (e.button !== 0 || drag.current) return;
              e.preventDefault();
              e.currentTarget.focus({ preventScroll: true });
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = {
                pointer: e.pointerId,
                key,
                axis: [Math.cos(angle), Math.sin(angle)],
                start: [e.clientX, e.clientY],
                value: editor.values[key],
                scale: scale / unit,
              };
              editor.highlight(key);
              freeze(true);
            }}
          >
            {key === "rackY" && (
              <path
                d="M0 -22V-9"
                stroke="currentColor"
                strokeDasharray="3 2"
                pointerEvents="none"
              />
            )}
            <circle r="13" fill="transparent" />
            <circle
              className="gripFace"
              r="9"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <path
              transform={`rotate(${(angle * 180) / Math.PI})`}
              d="M-5 0H5M-2.5 -2.5L-5 0L-2.5 2.5M2.5 -2.5L5 0L2.5 2.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.45"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
      })}
    </g>
  );
}
