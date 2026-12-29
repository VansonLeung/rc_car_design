import { createRoot } from "react-dom/client";
import {
  lazy,
  Suspense,
  useMemo,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ChevronRight,
  ChevronsDown,
  ChevronsUp,
  Maximize,
  Minimize,
  PanelLeftClose,
  PanelLeftOpen,
  Orbit,
  Gauge,
  Box,
  Car,
  Activity,
  Settings2,
  Layers3,
  Waypoints,
  Pentagon,
  ChevronDown,
  SlidersHorizontal,
  Download,
  Save,
  FolderOpen,
  Copy,
  RotateCcw,
  MoveHorizontal,
  FileSpreadsheet,
  Printer,
  Crosshair,
  Plus,
  Minus,
  X,
  TriangleAlert,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./styles.css";
import "./labs.css";
import { ServoLab, MotorLab } from "./PowerLabs";
import { TestingLab } from "./TestingLab";
import { hardwareScale, defaults, download, type LabProps } from "./vehicle";
const DesignLab = lazy(() =>
  import("./DesignLabs").then((m) => ({ default: m.DesignLab })),
);
import { emptyWorkshop } from "./parts";
import { level } from "./suspension";
import "./workshop.css";
import "./workbench.css";
const PartsDesigner = lazy(() => import("./PartsDesigner"));
const SuspensionLab = lazy(() => import("./SuspensionLab"));
const ChassisDesigner = lazy(() => import("./ChassisDesigner"));
const labs = [
  ["Steering", Settings2],
  ["Servo", Orbit],
  ["Motor & throttle", Gauge],
  ["3D assembly", Box],
  ["Body designer", Car],
  ["Testing", Activity],
  ["Parts designer", Layers3],
  ["Suspension", Waypoints],
  ["Chassis designer", Pentagon],
] as const;
import { PlatformButton, TemplatePicker } from "./PresetControls";
import { Assembly } from "./Assembly";
import type { LinkageKey } from "./LinkageHandles";
import { useGeometry, type Transition } from "./useGeometry";
import { Print } from "./Print";
import { Comparison } from "./Comparison";
import {
  api,
  pagesBuild,
  fmt,
  signed,
  ids,
  fields,
  nearest,
  exportRows,
  colour,
  axes,
  type Profile,
  type Key,
  type Id,
  type Layout,
} from "./model";

type FileData = {
  draft?: boolean;
  profile: Profile;
  revision: string;
  name: string;
};
const sections: [string, Key[]][] = [
  ["Steering linkage", ["arm", "rod", "pivot", "rack", "rackY"]],
  ["Rack limits", ["low", "high"]],
  ["Wheels", ["diameter", "width", "offset"]],
  ["Frame rails", ["leftX", "rightX", "railWidth", "railMin", "railMax"]],
];
// Common working ranges. Typing a value outside these ranges extends its slider.
const ranges: Record<Key, [number, number]> = {
  arm: [0.1, 50],
  rod: [0.1, 100],
  pivot: [0.1, 150],
  rack: [0.1, 80],
  rackY: [-60, 60],
  low: [-100, -0.1],
  high: [0.1, 100],
  diameter: [0.1, 150],
  width: [0.1, 70],
  offset: [-30, 30],
  leftX: [-120, 0],
  rightX: [0, 120],
  railWidth: [0.1, 30],
  railMin: [-150, 0],
  railMax: [0, 150],
};

function Dimension({
  k,
  value,
  update,
  highlighted,
}: {
  k: Key;
  value: number;
  update: (k: Key, v: number, smooth?: boolean) => void;
  highlighted: boolean;
}) {
  const [draft, setDraft] = useState<string>();
  const [baseMin, baseMax] = ranges[k];
  const isLimit = k === "low" || k === "high";
  const sliderValue = Number.isFinite(value) ? value : baseMin;
  const min =
    isLimit || sliderValue >= baseMin || baseMin > 0
      ? baseMin
      : Math.floor(sliderValue);
  const max = isLimit ? baseMax : Math.max(baseMax, Math.ceil(sliderValue));

  function step(delta: number) {
    const v = Number(((Number.isFinite(value) ? value : 0) + delta).toFixed(6));
    setDraft(undefined);
    update(k, v, true);
  }
  return (
    <div className={highlighted ? "dimension highlighted" : "dimension"}>
      <span>{fields[k]}</span>
      <span className="inputBox">
        <button
          type="button"
          onClick={() => step(-1)}
          aria-label={"Decrease " + fields[k]}
        >
          <Minus />
        </button>
        <input
          type="number"
          step="any"
          aria-label={fields[k]}
          value={draft ?? (Number.isFinite(value) ? String(value) : "")}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={() => setDraft(undefined)}
          onChange={(e) => {
            setDraft(e.target.value);
            update(k, e.target.valueAsNumber, true);
          }}
        />
        <button
          type="button"
          onClick={() => step(1)}
          aria-label={"Increase " + fields[k]}
        >
          <Plus />
        </button>
      </span>
      <input
        type="range"
        className="parameter"
        aria-label={fields[k] + " slider"}
        min={min}
        max={max}
        step={isLimit ? "0.1" : "0.01"}
        value={sliderValue}
        style={
          {
            "--fill": (100 * (sliderValue - min)) / (max - min) + "%",
          } as CSSProperties
        }
        onChange={(e) => {
          setDraft(undefined);
          update(k, e.currentTarget.valueAsNumber);
        }}
      />
    </div>
  );
}

function App() {
  const [file, load] = useState<FileData>(),
    [error, fail] = useState("");
  useEffect(() => {
    api("profiles/Drift")
      .then((data) => load({ ...data, name: "Drift" }))
      .catch((e) => fail(e.message));
  }, []);
  if (!file)
    return <div className="loading">{error || "Opening Steering Lab…"}</div>;
  return <Workbench initial={file} />;
}

function Workbench({ initial }: { initial: FileData }) {
  const [tab, openTab] = useState(0);
  const [focused, setFocused] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement);
  const bench = useRef<HTMLDivElement>(null);
  const labNav = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sync = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    const nav = labNav.current!;
    const reveal = () =>
      nav.querySelector('[aria-pressed="true"]')?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
      });
    const observer = new ResizeObserver(reveal);
    observer.observe(nav);
    reveal();
    return () => observer.disconnect();
  }, [tab]);
  function showPreview() {
    setScrolled(false);
    bench.current?.querySelector("main")?.scrollTo(0, 0);
    bench.current?.querySelector(".workspace")?.scrollTo(0, 0);
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      say("Fullscreen is unavailable in this browser window.");
    }
  }
  const fullscreenLabel = fullscreen ? "Exit fullscreen" : "Enter fullscreen";
  const panelLabel = focused ? "Show panels" : "Hide panels";
  const jumpLabel = scrolled ? "Back to preview" : "Show details";
  const settingsLabel = scrolled ? "Back to preview" : "Go to settings";
  const [part, pick] = useState("horn"),
    [wheelTravel, moveSuspension] = useState(level);
  function navigate(index: number) {
    if (index !== tab) setFocused(false);
    openTab(index);
    showPreview();
  }
  const [command, setCommand] = useState(0),
    [throttle, setThrottle] = useState(0);
  const [file, setFile] = useState(initial),
    [p, edit] = useState(initial.profile);
  const [id, select] = useState<Id>("A"),
    [travel, move] = useState(12),
    [overlay, toggle] = useState(false);
  const [names, list] = useState<string[]>([]),
    [name, rename] = useState(""),
    [modal, show] = useState("");
  const [error, fail] = useState(""),
    [note, say] = useState(""),
    [busy, working] = useState(false);
  const [version, resetFields] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const [activeHandle, highlight] = useState<LinkageKey>();
  const [transition, setTransition] = useState<Transition>();
  const a = useGeometry(p.A, travel, transition),
    b = useGeometry(p.B, travel, transition);
  const rows = { A: a.data, B: b.data };
  const selected = id === "A" ? a : b;
  const g = p[id],
    other = id === "A" ? "B" : "A",
    dirty = useMemo(() => {
      if (file.draft) return true;
      // STL strings can be several MiB. Compare them separately from dimensions.
      const { vehicle, ...layouts } = p,
        { vehicle: saved, ...original } = file.profile;
      if (
        layouts.A !== original.A &&
        JSON.stringify(layouts.A) !== JSON.stringify(original.A)
      )
        return true;
      if (
        layouts.B !== original.B &&
        JSON.stringify(layouts.B) !== JSON.stringify(original.B)
      )
        return true;
      if (layouts.workshop !== original.workshop) {
        const equal = (a: unknown, b: unknown) =>
          a === b || JSON.stringify(a) === JSON.stringify(b);
        const current = layouts.workshop,
          base = original.workshop;
        if (
          !current ||
          !base ||
          (current.suspension ?? true) !== (base.suspension ?? true) ||
          !equal(current.placements, base.placements) ||
          !equal(current.corners, base.corners)
        )
          return true;
        if (
          Object.keys(current.library).length !==
          Object.keys(base.library).length
        )
          return true;
        for (const [key, component] of Object.entries(current.library)) {
          const before = base.library[key];
          if (component === before) continue;
          if (
            !before ||
            component.stl !== before.stl ||
            component.textureImage !== before.textureImage ||
            !equal(
              { ...component, stl: undefined, textureImage: undefined },
              { ...before, stl: undefined, textureImage: undefined },
            )
          )
            return true;
        }
      }
      if (vehicle === saved) return false;
      if (!vehicle || !saved) return true;
      const { parts, ...values } = vehicle,
        { parts: old, ...previous } = saved;
      return (
        JSON.stringify(values) !== JSON.stringify(previous) ||
        parts.length !== old.length ||
        parts.some((part, i) => {
          if (part === old[i]) return false;
          const { stl, ...pose } = part,
            { stl: before, ...was } = old[i];
          return stl !== before || JSON.stringify(pose) !== JSON.stringify(was);
        })
      );
    }, [p, file]);
  const ready = a.ready && b.ready;
  const pose = selected.display?.pose;
  const displayed = selected.display?.g ?? file.profile[id];
  const actual = pose?.d ?? selected.bounded;
  const alt = nearest(rows[other], actual);
  const valid = !!pose?.wheels && !selected.error;
  const low =
    Number.isFinite(g.low) && g.low >= -100 && g.low < 0
      ? g.low
      : displayed.low;
  const high =
    Number.isFinite(g.high) && g.high <= 100 && g.high > 0
      ? g.high
      : displayed.high;
  function change(key: Key, value: number, smooth = false) {
    const target = { ...g, [key]: value };
    if (
      smooth &&
      key !== "low" &&
      key !== "high" &&
      Number.isFinite(value) &&
      value >= ranges[key][0] &&
      value <= ranges[key][1] &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setTransition({
        target,
        key,
        from: displayed[key],
        start: performance.now(),
      });
    }
    edit({ ...p, [id]: target });
  }
  function steer(v: number) {
    const clamped = Math.max(low, Math.min(high, v));
    move(
      selected.ready
        ? (nearest(rows[id], clamped)?.d ?? clamped)
        : Math.max(low, Math.min(high, Math.round(clamped * 10) / 10)),
    );
  }
  function jump(i: Id, v: number) {
    select(i);
    move(v);
  }
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => say(""), 3500);
    return () => clearTimeout(t);
  }, [note]);
  async function open(kind: string) {
    fail("");
    show(kind);
    rename(["Example", "Drift"].includes(file.name) ? "" : file.name);
    dialog.current?.showModal();
    if (kind === "Open profile") {
      try {
        list(await api("profiles"));
      } catch (e) {
        fail((e as Error).message);
      }
    }
  }
  function close() {
    dialog.current?.close();
    show("");
  }
  function startPlatform(profile: Profile, name: string) {
    if (
      dirty &&
      !window.confirm("Replace unsaved changes with a new template?")
    )
      return;
    setFile({ name, profile, revision: "", draft: true });
    edit(profile);
    setCommand(0);
    setThrottle(0);
    select("A");
    move(0);
    moveSuspension(level);
    pick("horn");
    resetFields((n) => n + 1);
    close();
    navigate(profile.vehicle?.kiosk ? 3 : 4);
  }
  async function read(value: string) {
    if (
      dirty &&
      !window.confirm("Discard your unsaved changes and open " + value + "?")
    )
      return;
    try {
      working(true);
      const data = await api("profiles/" + encodeURIComponent(value));
      setFile({ ...data, name: value });
      setCommand(0);
      setThrottle(0);
      edit(data.profile);
      pick("horn");
      moveSuspension(level);
      move(0);
      resetFields((v) => v + 1);
      close();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      working(false);
    }
  }
  async function save() {
    const dest = name.trim();
    if (!/^[a-zA-Z0-9][a-zA-Z0-9 _-]{0,47}$/.test(dest)) {
      fail(
        "Start with a letter or digit. Use up to 48 letters, numbers, spaces, hyphens or underscores.",
      );
      return;
    }
    try {
      working(true);
      const expected = dest === file.name ? file.revision : "";
      const data = await api(
        "profiles/" + encodeURIComponent(dest) + "?expected=" + expected,
        p,
        "PUT",
      );
      setFile({ profile: p, name: dest, revision: data.revision });
      close();
      say(
        pagesBuild
          ? "Saved in this browser · " + dest
          : "Saved profiles/" + dest + ".json",
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      working(false);
    }
  }
  function replace(i: Id, source: Layout) {
    edit({ ...p, [i]: { ...source } });
    resetFields((v) => v + 1);
    select(i);
  }
  // Older browser profiles predate the rear drive controls.
  const vehicle = useMemo(
    () => (p.vehicle ? { ...defaults, ...p.vehicle } : defaults),
    [p.vehicle],
  );
  const shared: LabProps = {
    newPlatform: () => open("Platform templates"),
    part,
    pick,
    travel: wheelTravel,
    moveSuspension,
    navigate,
    workshop: p.workshop ?? emptyWorkshop,
    setWorkshop: (workshop) => edit((current) => ({ ...current, workshop })),
    updateLayout: (key, n) => change(key, n),
    g: tab === 6 || tab === 7 ? g : displayed,
    v: vehicle,
    rows: rows[id],
    id,
    select,
    command,
    setCommand,
    throttle,
    setThrottle,
    change: (patch) =>
      edit((current) => ({
        ...current,
        vehicle: { ...defaults, ...current.vehicle, ...patch },
      })),
  };
  const messages = (
    [
      ["A", a.error],
      ["B", b.error],
    ] as const
  ).filter(([, s]) => s);
  return (
    <>
      <div
        ref={bench}
        className="app"
        data-focused={focused}
        style={{ "--accent": colour[id] } as CSSProperties}
        onScrollCapture={({ target }) => {
          if (
            target instanceof HTMLElement &&
            target.matches("main, .workspace")
          )
            setScrolled(target.scrollTop > 24);
        }}
      >
        <header>
          <nav>
            <div className="brand">
              <svg
                viewBox="0 0 40 32"
                width="37"
                height="32"
                aria-hidden="true"
              >
                <path
                  fill="#ff803f"
                  d="M0 28 12 4h8L8 28zm12 0L24 4h15l-4 8h-7l-2 4h7l-6 12z"
                />
              </svg>
              <span>RC Workbench</span>
            </div>
            <ChevronRight className="crumb" />
            <strong>
              {
                [
                  "Steering",
                  "Servo",
                  "Motor",
                  "Chassis",
                  "Body",
                  "Testing",
                  "Parts",
                  "Suspension",
                ][tab]
              }{" "}
              Lab
            </strong>
            <div className="spacer" />
            <div className="actionsBar">
              <button
                className="profile"
                data-dirty={dirty}
                title={file.name + (dirty ? " · Unsaved changes" : "")}
                aria-label="Open profile"
                onClick={() => open("Open profile")}
              >
                <FolderOpen />
                <span>{file.name}</span>
                <ChevronDown />
              </button>
              <button
                aria-label="Save"
                title="Save profile"
                onClick={() => open("Save profile")}
                disabled={!ready}
              >
                <Save />
                <span>Save</span>
              </button>
              <button
                className="primary"
                title="Export"
                aria-label="Export"
                onClick={() => open("Export")}
                disabled={!ready}
              >
                <Download />
                <span>Export</span>
              </button>
              <span className="sep" />
              <button
                className="detailJump"
                title={jumpLabel}
                aria-label={jumpLabel}
                onClick={() => {
                  if (scrolled) showPreview();
                  else
                    bench.current
                      ?.querySelector(".workspace > :nth-child(2)")
                      ?.scrollIntoView({ block: "start" });
                }}
              >
                {scrolled ? <ChevronsUp /> : <ChevronsDown />}
                <span>{scrolled ? "Preview" : "Details"}</span>
              </button>
              <button
                className="panelToggle"
                title={panelLabel}
                aria-label={panelLabel}
                onClick={() => {
                  setFocused(!focused);
                  showPreview();
                }}
              >
                {focused ? <PanelLeftOpen /> : <PanelLeftClose />}
              </button>
              <button
                className="panelJump"
                title={settingsLabel}
                aria-label={settingsLabel}
                onClick={() =>
                  scrolled
                    ? showPreview()
                    : bench.current
                        ?.querySelector("main > aside")
                        ?.scrollIntoView({ block: "start" })
                }
              >
                {scrolled ? <ChevronsUp /> : <SlidersHorizontal />}
              </button>
              {document.fullscreenEnabled && (
                <button
                  title={fullscreenLabel}
                  aria-label={fullscreenLabel}
                  onClick={toggleFullscreen}
                >
                  {fullscreen ? <Minimize /> : <Maximize />}
                </button>
              )}
            </div>
          </nav>
          <div ref={labNav} className="labNav" aria-label="Workbench labs">
            {[6, 0, 7, 1, 2, 8, 3, 4, 5].map((i) => {
              const [name, Icon] = labs[i];
              return (
                <button
                  key={name}
                  aria-pressed={i === tab}
                  onClick={() => {
                    navigate(i);
                  }}
                >
                  <Icon />
                  {name}
                </button>
              );
            })}
          </div>
        </header>
        {tab === 0 ? (
          <main>
            <aside className="card">
              <h2>
                <SlidersHorizontal />
                Geometry
                <span className="spacer" />
                <span className="unit">mm</span>
                <button
                  className="icon"
                  title="Reset active setup"
                  aria-label="Reset active setup"
                  onClick={() => {
                    if (
                      confirm(
                        "Restore setup " +
                          id +
                          " to the last saved dimensions?",
                      )
                    )
                      replace(id, file.profile[id]);
                  }}
                >
                  <RotateCcw />
                </button>
              </h2>
              <div className="tabs">
                {ids.map((i) => (
                  <button
                    key={i}
                    onClick={() => jump(i, actual)}
                    aria-pressed={i === id}
                  >
                    <span className="dot" style={{ background: colour[i] }} />
                    Setup {i}
                  </button>
                ))}
              </div>
              <PlatformButton lab={shared} />
              {messages.map(([i, s]) => (
                <p className="warning" role="alert" key={i}>
                  {i} · {s}
                </p>
              ))}
              {sections.map(([title, group], index) => (
                <details key={title} open={index < 2}>
                  <summary>
                    {title}
                    <ChevronDown />
                  </summary>
                  <div className="params" key={id + version}>
                    {title === "Rack limits" && (
                      <div className="travelPresets">
                        {[6, 20, 50, 100].map((limit) => (
                          <button
                            key={limit}
                            aria-pressed={g.low === -limit && g.high === limit}
                            onClick={() =>
                              edit({
                                ...p,
                                [id]: { ...g, low: -limit, high: limit },
                              })
                            }
                          >
                            ±{limit}
                          </button>
                        ))}
                      </div>
                    )}
                    {group.map((k) => (
                      <Dimension
                        key={k}
                        k={k}
                        value={g[k]}
                        highlighted={k === activeHandle}
                        update={change}
                      />
                    ))}
                  </div>
                </details>
              ))}
              <div className="copy">
                <button
                  onClick={() => {
                    if (
                      confirm(
                        "Replace setup " + other + " with setup " + id + "?",
                      )
                    )
                      replace(other, g);
                  }}
                >
                  <Copy />
                  Copy {id} to {other}
                </button>
              </div>
            </aside>
            <section className="workspace">
              <div className="card viewer">
                <Assembly
                  unit={hardwareScale(vehicle)}
                  id={id}
                  g={displayed}
                  editor={{
                    values: g,
                    change,
                    active: activeHandle,
                    highlight,
                  }}
                  r={pose}
                  other={alt?.d === actual ? alt : undefined}
                  overlay={overlay}
                  toggle={() => toggle(!overlay)}
                  onTravel={steer}
                />
                <section className="rack">
                  <label htmlFor="travel">
                    <MoveHorizontal />
                    Rack travel
                  </label>
                  <div className="range">
                    <input
                      id="travel"
                      type="range"
                      disabled={!!selected.error}
                      min={low}
                      max={high}
                      step="any"
                      value={selected.bounded}
                      onChange={(e) => steer(e.target.valueAsNumber)}
                      onKeyDown={(e) => {
                        if (
                          [
                            "ArrowLeft",
                            "ArrowRight",
                            "ArrowUp",
                            "ArrowDown",
                          ].includes(e.key)
                        ) {
                          e.preventDefault();
                          const delta =
                            e.key === "ArrowLeft" || e.key === "ArrowDown"
                              ? -1
                              : 1;
                          if (!selected.ready) {
                            steer(selected.bounded + delta * 0.1);
                            return;
                          }
                          move(
                            rows[id][
                              rows[id].findIndex((v) => v.d === actual) + delta
                            ]?.d ?? actual,
                          );
                        }
                      }}
                    />
                    <div className="marks">
                      <span>{low}</span>
                      <span
                        style={{
                          left: (100 * -low) / (high - low) + "%",
                          visibility:
                            Math.min(-low, high) / (high - low) < 0.12
                              ? "hidden"
                              : "visible",
                        }}
                      >
                        0
                      </span>
                      <span>+{high}</span>
                    </div>
                  </div>
                  <output>
                    {signed(actual, Number.isInteger(actual * 10) ? 1 : 3)}{" "}
                    <small>mm</small>
                  </output>
                  <button onClick={() => move(0)}>
                    <Crosshair />
                    Centre
                  </button>
                </section>
                <div className="readouts">
                  {axes.map((label, i) => (
                    <div key={label}>
                      <span>{label} wheel</span>
                      <b>{valid ? signed(pose.wheels[i].angle) + "°" : "—"}</b>
                    </div>
                  ))}
                  <div title="Left wheel heading minus right wheel heading. Zero means parallel.">
                    <span>Left − right</span>
                    <b>
                      {valid
                        ? signed(pose.wheels[0].angle - pose.wheels[1].angle) +
                          "°"
                        : "—"}
                    </b>
                  </div>
                  <div>
                    <span>Closest gap</span>
                    <b
                      className={
                        valid
                          ? pose.status === "Clear"
                            ? "mint"
                            : "warning"
                          : ""
                      }
                    >
                      {valid ? (
                        pose.status === "Clear" ? (
                          <>
                            {fmt(pose.gap)} <small>mm</small>
                          </>
                        ) : (
                          pose.status
                        )
                      ) : (
                        "—"
                      )}
                    </b>
                  </div>
                </div>
              </div>
              <div className="sweepResults" aria-busy={!ready} inert={!ready}>
                <Comparison rows={rows} p={p} id={id} jump={jump} d={actual} />
              </div>
            </section>
          </main>
        ) : !ready &&
          ((tab !== 6 && !(tab === 7 && selected.onlyOffsetChanged)) ||
            messages.length > 0) ? (
          <div className="labWait">
            {messages.length
              ? "Correct invalid dimensions in Steering to continue."
              : "Calculating geometry…"}
          </div>
        ) : (
          <Suspense fallback={<div className="labWait">Opening 3D view…</div>}>
            {tab === 6 ? (
              <PartsDesigner
                lab={{
                  ...shared,
                  part:
                    shared.workshop.placements.find((i) => i.id === part)
                      ?.part ?? part,
                }}
              />
            ) : tab === 8 ? (
              <ChassisDesigner lab={shared} key={version} />
            ) : tab === 7 ? (
              <SuspensionLab lab={shared} />
            ) : tab === 1 ? (
              <ServoLab lab={shared} />
            ) : tab === 2 ? (
              <MotorLab lab={shared} />
            ) : tab === 5 ? (
              <TestingLab lab={shared} key={version} />
            ) : (
              <DesignLab
                lab={shared}
                body={tab === 4}
                key={tab + "-" + version}
              />
            )}
          </Suspense>
        )}
        {note && (
          <div className="toast" role="status">
            {note}
          </div>
        )}
        <dialog ref={dialog} onCancel={() => show("")}>
          <h2>
            {modal}
            <span className="spacer" />
            <button aria-label="Close" className="icon" onClick={close}>
              <X />
            </button>
          </h2>
          <div className="dialogBody">
            {modal === "Open profile" && (
              <button
                className="primary"
                onClick={() => {
                  fail("");
                  show("Platform templates");
                }}
              >
                <Plus />
                Platform templates
              </button>
            )}
            {modal === "Platform templates" && (
              <TemplatePicker initial={vehicle} create={startPlatform} />
            )}
            {modal === "Open profile" &&
              names.map((n) => (
                <button key={n} disabled={busy} onClick={() => read(n)}>
                  <FolderOpen />
                  {n}
                  <span className="spacer" />
                  {n === file.name ? "Reload" : ""}
                </button>
              ))}
            {modal === "Save profile" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  save();
                }}
              >
                <label>
                  Profile name
                  <input
                    autoFocus
                    value={name}
                    placeholder="Front axle trial"
                    maxLength={48}
                    onChange={(e) => {
                      rename(e.target.value);
                      fail("");
                    }}
                  />
                </label>
                <p>
                  {pagesBuild
                    ? "Saves this car and imported parts in this browser only. Download a backup from Export before clearing site data."
                    : "Saves both steering setups, the shared car and any imported parts in one local profile."}{" "}
                  Enter a new name to save a copy.
                </p>
                <button disabled={busy || !name.trim()} className="primary">
                  <Save />
                  Save profile
                </button>
              </form>
            )}
            {modal === "Export" && (
              <>
                <button
                  onClick={() => {
                    download(
                      file.name + ".json",
                      JSON.stringify({ ...p, vehicle }, null, 2),
                      "application/json",
                    );
                    close();
                  }}
                >
                  <Download />
                  Download full car profile
                </button>
                <button
                  onClick={() => {
                    exportRows(file.name, p, rows);
                    close();
                  }}
                >
                  <FileSpreadsheet />
                  Download comparison CSV
                </button>
                <button
                  onClick={() => {
                    close();
                    window.print();
                  }}
                >
                  <Printer />
                  Print bench sheet &amp; grid
                </button>
                <small>
                  Steering CSV and bench sheet · Five positions per setup
                </small>
              </>
            )}
            {error && (
              <p role="alert" className="warning">
                <TriangleAlert /> {error}
              </p>
            )}
          </div>
        </dialog>
      </div>
      {ready && <Print name={file.name} p={p} rows={rows} />}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
