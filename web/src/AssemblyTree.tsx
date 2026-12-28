import { useState } from "react";
import {
  ChevronDown,
  Boxes,
  EyeOff,
  Eye,
  Scan,
  PenLine,
  Trash2,
} from "lucide-react";
import { download, type LabProps } from "./vehicle";
import {
  bundle,
  builtIns,
  definition,
  installedCount,
  templates,
  uid,
  place,
  type Placement,
} from "./parts";
import { Slider } from "./LabControls";

export type Inspection = {
  hidden: string[];
  focus: string;
  solo: boolean;
  ghost: boolean;
};
export const initialInspection: Inspection = {
  hidden: [],
  focus: "",
  solo: false,
  ghost: false,
};
export function AssemblyTree({
  lab,
  view,
  change,
}: {
  lab: LabProps;
  view: Inspection;
  change: (patch: Partial<Inspection>) => void;
}) {
  const { workshop: w, setWorkshop } = lab;
  const { placements, library } = w;
  const selected = placements.find((p) => p.id === view.focus);
  const key = selected?.part ?? view.focus;
  const current = key && definition(lab, key);
  const [addKey, choose] = useState("bearing");
  function select(id: string) {
    change({ focus: id, hidden: view.hidden.filter((k) => k !== id) });
  }
  function update(patch: Partial<Placement>) {
    setWorkshop({
      ...w,
      placements: placements.map((p) =>
        p === selected ? { ...p, ...patch } : p,
      ),
    });
  }
  function detach() {
    if (!selected || !current) return;
    const id = uid();
    setWorkshop({
      ...w,
      library: {
        ...library,
        [id]: { ...current, name: current.name.slice(0, 74) + " copy" },
      },
      placements: placements.map((p) =>
        p === selected ? { ...p, part: id } : p,
      ),
    });
  }
  function subtree() {
    const ids = new Set([view.focus]);
    for (const p of placements)
      if (p.parent && ids.has(p.parent)) ids.add(p.id);
    return ids;
  }
  function duplicate() {
    const ids = subtree(),
      copies = new Map<string, string>();
    const batch = placements
      .filter((p) => ids.has(p.id))
      .map((p) => {
        const id = uid();
        copies.set(p.id, id);
        return {
          ...p,
          id,
          parent: p.parent ? (copies.get(p.parent) ?? p.parent) : undefined,
          x: p === selected ? Math.min(2000, p.x + 20) : p.x,
        };
      });
    setWorkshop({ ...w, placements: [...placements, ...batch] });
    select(batch[0].id);
  }
  function remove() {
    const ids = subtree();
    if (ids.size > 1 && !confirm("Remove this placement and its children?"))
      return;
    setWorkshop({ ...w, placements: placements.filter((p) => !ids.has(p.id)) });
    lab.pick("horn");
    change(initialInspection);
  }
  const node = (id: string, part: string, depth = 0) => {
    const item = definition(lab, part),
      hidden = view.hidden.includes(id);
    return (
      <div
        key={id}
        className="treeRow"
        style={{ paddingLeft: Math.min(depth, 6) * 12 }}
      >
        <button
          aria-pressed={view.focus === id}
          className="partChoice"
          onClick={() => select(id)}
        >
          <i style={{ background: item.color }} />
          {item.name}
          {part !== id
            ? " · " + (placements.findIndex((p) => p.id === id) + 1)
            : ""}
        </button>
        <button
          className="icon"
          aria-label={(hidden ? "Show " : "Hide ") + item.name}
          onClick={() =>
            change({
              hidden: hidden
                ? view.hidden.filter((k) => k !== id)
                : [...view.hidden, id],
            })
          }
        >
          {hidden ? <Eye /> : <EyeOff />}
        </button>
      </div>
    );
  };
  const children = (parent?: string, depth = 0): React.ReactNode =>
    placements
      .filter((p) => p.parent === parent)
      .map((p) => (
        <div key={p.id}>
          {node(p.id, p.part, depth)}
          {children(p.id, depth + 1)}
        </div>
      ));
  const list = builtIns.filter((k) => installedCount(lab, k) > 0);
  return (
    <>
      <details className="assemblyTree" open={!!view.focus}>
        <summary>
          <Boxes />
          Assembly tree
          <span className="spacer" />
          <ChevronDown />
        </summary>
        {current && (
          <div className="selection">
            <strong>{current.name}</strong>
            <button
              onClick={() => {
                lab.pick(view.focus);
                lab.navigate(6);
              }}
            >
              <PenLine />
              Edit in Parts Designer
            </button>
            <div className="miniBar">
              <button
                aria-pressed={view.solo}
                onClick={() =>
                  change({
                    solo: !view.solo,
                    hidden: view.hidden.filter((h) => h !== view.focus),
                  })
                }
              >
                <Scan />
                Isolate
              </button>
              <button
                aria-pressed={view.ghost}
                onClick={() => change({ ghost: !view.ghost, solo: false })}
              >
                Ghost others
              </button>
            </div>
            {selected && (
              <>
                {current.joint !== "Fixed" &&
                  current.minimum < current.maximum && (
                    <Slider
                      label="Joint position"
                      value={Math.max(
                        current.minimum,
                        Math.min(current.maximum, selected.displacement ?? 0),
                      )}
                      min={current.minimum}
                      max={current.maximum}
                      unit={current.joint === "Sliding" ? "mm" : "°"}
                      onChange={(n) => update({ displacement: n })}
                    />
                  )}
                <details open>
                  <summary>
                    Relative placement
                    <ChevronDown />
                  </summary>
                  {(["x", "y", "z", "roll", "pitch", "yaw"] as const).map(
                    (k) => {
                      const angle = k.length > 1;
                      return (
                        <Slider
                          key={k}
                          label={"Instance " + k}
                          value={selected[k]}
                          onChange={(n) => update({ [k]: n })}
                          min={angle ? -180 : -2000}
                          max={angle ? 180 : 2000}
                          unit={angle ? "°" : "mm"}
                          step={angle ? 1 : 0.1}
                        />
                      );
                    },
                  )}
                </details>
                <button
                  disabled={Object.keys(library).length >= 199}
                  onClick={detach}
                >
                  Make independent copy
                </button>
                <button
                  disabled={placements.length + subtree().size > 256}
                  onClick={duplicate}
                >
                  Duplicate assembly
                </button>
                <div className="miniBar">
                  <select
                    aria-label="Child component"
                    value={addKey}
                    onChange={(e) => choose(e.target.value)}
                  >
                    {[
                      ...builtIns,
                      ...Object.keys(library).filter(
                        (k) => !builtIns.includes(k),
                      ),
                    ].map((k) => (
                      <option key={k} value={k}>
                        {definition(lab, k).name}
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={placements.length >= 256}
                    onClick={() => {
                      const child = place(lab, addKey, selected.id);
                      setWorkshop({ ...w, placements: [...placements, child] });
                      select(child.id);
                    }}
                  >
                    Add child
                  </button>
                </div>
                <button
                  onClick={() =>
                    download(
                      current.name + ".assembly.json",
                      JSON.stringify(bundle(lab, subtree()), null, 2),
                      "application/json",
                    )
                  }
                >
                  Subassembly JSON
                </button>
                <button onClick={remove}>
                  <Trash2 />
                  Remove placement
                </button>
              </>
            )}
          </div>
        )}
        <div className="treeList">
          <button onClick={() => change(initialInspection)}>
            Show all · Clear selection
          </button>
          {children()}
          {[...new Set(list.map((k) => templates[k].category))].map(
            (category) => (
              <details
                key={category}
                open={
                  category === "Steering" ||
                  templates[key]?.category === category
                }
              >
                <summary>
                  {category}
                  <ChevronDown />
                </summary>
                {list
                  .filter((k) => templates[k].category === category)
                  .map((k) => node(k, k))}
              </details>
            ),
          )}
        </div>
      </details>
    </>
  );
}
