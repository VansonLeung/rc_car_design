import { chassisChecks } from "./adaptive";
import { contour, screwLift } from "./outline";
import { formulaFit } from "./formulaFit";
import { definition } from "./parts";
import { corners, config, linkage } from "./suspension";
import { bracket } from "./brackets";
import {
  deckPose,
  hardwareScale,
  drive,
  checkFit,
  type LabProps,
} from "./vehicle";
export function screwTipHeight(lab: LabProps) {
  const { v } = lab,
    pose = deckPose(v),
    unit = hardwareScale(v);
  const { length, shaft } = definition(lab, "screw").values;
  const z = v.clearance + v.thickness + screwLift(v) - length;
  return (
    Math.min(
      ...[-v.wheelbase + 43 * unit, -38 * unit].map((y) => pose.point(y, z).z),
    ) -
    (Math.abs(pose.sin) * shaft) / 2
  );
}

export function bench(lab: LabProps) {
  const { v, g, rows, workshop } = lab;
  const checks = checkFit(v, g, rows, workshop);
  checks.push(...chassisChecks(lab));
  if (v.bodyStyle === "Formula 1") checks.push(formulaFit(lab));
  const scale = hardwareScale(v);
  const blocked: string[] = [];
  const dim = (k: string) => definition(lab, k).values;
  const power = drive(v, g, 0, workshop);
  const halfCarrier = Math.max(dim("knuckle").depth, dim("bearing").depth) / 2;
  let minSpan = Infinity;
  let clearance = Infinity;
  const pose = deckPose(v);
  const lowest = Math.min(
    ...contour(v)
      .map(([, y]) => y)
      .map((y) => pose.point(y, v.clearance).z),
  );
  checks.push({
    label: "Deck / ground",
    pass: lowest > 0,
    info: lowest.toFixed(3) + " mm under lowest deck edge",
  });
  if (workshop.suspension === false) {
    for (const c of corners) {
      const b = bracket(lab, c);
      checks.push({
        label: c + " rigid bracket",
        pass: !b.issue,
        info: b.issue || b.travel + " mm total slot travel",
      });
    }
    minSpan =
      v.track / 2 -
      8 * scale -
      halfCarrier -
      5 * scale -
      Math.max(-power.left[0], power.right[0]);
  } else {
    for (const corner of corners) {
      const s = config(workshop, corner);
      for (let i = 0; i <= 80; i++) {
        const p = linkage(s, -s.droop + ((s.bump + s.droop) * i) / 80);
        if (p.invalid) {
          blocked.push(corner);
          break;
        }
        if (corner[0] === "R") {
          const cup = corner === "RL" ? -power.left[0] : power.right[0];
          // Conservative projection with the hub stub fully horizontal.
          minSpan = Math.min(
            minSpan,
            v.track / 2 - 8 * scale + p.dx - halfCarrier - 5 * scale - cup,
          );
        }
        clearance = Math.min(
          clearance,
          v.arch - g.diameter / 2 - Math.abs(p.dz),
        );
      }
    }
    checks.push({
      label: "Wishbone travel",
      pass: !blocked.length,
      info: blocked.length
        ? "Blocked · " + blocked.join(", ")
        : "81 samples per corner",
    });
    checks.push({
      label: "Vertical wheel travel",
      pass: !blocked.length && clearance > 0,
      info: blocked.length
        ? "Resolve blocked corners"
        : clearance.toFixed(2) + " mm radial margin at full travel",
    });
  }
  const rearBlocked = blocked.some((c) => c[0] === "R");
  checks.push({
    label: "Output / rear hubs",
    pass: !rearBlocked && minSpan > 0,
    info: rearBlocked
      ? "Resolve blocked rear corners"
      : minSpan.toFixed(1) +
        (workshop.suspension === false
          ? " mm lateral span at fixed hubs"
          : " mm minimum lateral span through travel"),
  });
  const fit = dim("knuckle").seat - dim("bearing").od;
  checks.push({
    label: "Knuckle / bearing",
    pass: fit >= 0 && fit <= definition(lab, "knuckle").tolerance,
    info: fit.toFixed(2) + " mm nominal diametral clearance",
  });
  const shaft = dim("bearing").bore - dim("hex").bore;
  checks.push({
    label: "Bearing / hex",
    pass: Math.abs(shaft) < 0.001,
    info: shaft.toFixed(2) + " mm bore difference",
  });
  const stackGap =
    g.offset -
    dim("hex").depth -
    Math.max(dim("knuckle").depth, dim("bearing").depth) / 2;
  checks.push({
    label: "Front hub stack",
    pass: stackGap >= 0,
    info: stackGap.toFixed(2) + " mm between carrier and wheel hex",
  });
  const gap = v.screw - dim("screw").shaft;
  const tip = screwTipHeight(lab);
  checks.push({
    label: "Deck screws / ground",
    pass: tip > 0,
    info: tip.toFixed(3) + " mm under screw tips",
  });
  checks.push({
    label: "Deck holes / screws",
    pass: gap >= 0,
    info: gap.toFixed(2) + " mm nominal diametral clearance",
  });
  return checks;
}
