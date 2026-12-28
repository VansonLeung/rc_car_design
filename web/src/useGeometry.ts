import { useEffect, useState } from "react";
import { api, nearest, type Key, type Layout, type Pose } from "./model";

type Frame = { g: Layout; pose: Pose };
type Sweep = { g: Layout; data: Pose[] };
type Problem = { g: Layout; message: string };
export type Transition = {
  target: Layout;
  key: Key;
  from: number;
  start: number;
};

// Dragging only needs the current pose. Keep at most one live request in flight,
// then sample the newest input instead of replaying a backlog of pointer events.
export function useGeometry(
  g: Layout,
  travel: number,
  transition?: Transition,
) {
  const [complete, setComplete] = useState<Sweep>();
  const [frame, setFrame] = useState<Frame>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const error = problem?.g === g ? problem.message : undefined;
  const ready = complete?.g === g;
  const bounded =
    Number.isFinite(g.low) && Number.isFinite(g.high) && g.low < 0 && g.high > 0
      ? Math.max(g.low, Math.min(g.high, travel))
      : 0;

  const data = complete?.data ?? [];
  const sampled = ready ? nearest(data, bounded) : undefined;
  // Keep the displayed frame when the layout changes, even mid-entry (e.g. "-").
  useEffect(() => {
    if (sampled) setFrame({ g, pose: sampled });
  }, [g, sampled]);
  useEffect(() => {
    if (ready || busy || error || (frame?.g === g && frame.pose.d === bounded))
      return;
    const tick = requestAnimationFrame((now) => {
      // Ease numeric jumps through solved intermediate dimensions. Sliders
      // and on-canvas handles follow their pointer directly.
      let input = g;
      if (transition?.target === g) {
        const { key, from, start } = transition;
        const t = Math.max(0, (now - start) / 90);
        if (t < 1)
          input = { ...g, [key]: g[key] + (from - g[key]) * (1 - t) ** 2 };
      }
      setBusy(true);
      api("sweep?at=" + bounded, input)
        .then(([pose]) => setFrame({ g: input, pose }))
        .catch((e) => setProblem({ g, message: e.message }))
        .finally(() => setBusy(false));
    });
    return () => cancelAnimationFrame(tick);
  }, [g, bounded, busy, ready, error, frame, transition]);

  useEffect(() => {
    if (ready || error) return;
    const controller = new AbortController();
    const timer = setTimeout(
      () => {
        api("sweep", g, "POST", controller.signal)
          .then((data) => {
            if (!controller.signal.aborted) setComplete({ g, data });
          })
          .catch((e) => {
            if (!controller.signal.aborted)
              setProblem({ g, message: e.message });
          });
      },
      complete ? 115 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [g, ready, error, complete]);

  const display = sampled ? { g, pose: sampled } : frame;
  // Hub offset changes wheel centres and rail clearance, but leaves the
  // steering angles and linkage poses used by the suspension view intact.
  const onlyOffsetChanged =
    complete &&
    (Object.keys(g) as Key[]).every(
      (k) => k === "offset" || complete.g[k] === g[k],
    );
  return { ready, data, error, display, bounded, onlyOffsetChanged };
}
