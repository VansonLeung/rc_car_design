import Drift from "../../profiles/Drift.json";
import Example from "../../profiles/Example.json";
import { browserSweep } from "./browserGeometry";
import type { Layout, Profile } from "./model";

const examples = new Map([
  ["Drift", Drift],
  ["Example", Example],
]);
type Stored = { profile: Profile; revision: string };

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("rc-car-design", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("profiles");
    request.onerror = () =>
      reject(
        Error(
          "Browser storage unavailable. Download a profile from Export to keep your design.",
        ),
      );
    request.onsuccess = () => resolve(request.result);
  });
}

async function profiles(
  name: string,
  profile: Profile | undefined,
  expected: string,
) {
  // Examples work even with browser storage disabled.
  if (examples.has(name) && !profile)
    return { profile: examples.get(name), revision: "" };
  if (profile && ["drift", "example"].includes(name.toLowerCase()))
    throw Error("Choose a new name to save a copy of this example.");
  const db = await openDatabase().catch(() => null);
  if (!db) {
    if (!name) return [...examples.keys()];
    throw Error("Browser storage unavailable. Use Export to download a copy.");
  }
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("profiles", profile ? "readwrite" : "readonly");
      const store = tx.objectStore("profiles");
      let result: unknown;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () =>
        reject(
          Error(
            "Could not access browser storage. Use Export to download a copy.",
          ),
        );
      if (!name) {
        const list = store.getAllKeys();
        list.onsuccess = () => {
          result = [...examples.keys(), ...list.result].sort();
        };
        return;
      }
      const read = store.get(name);
      read.onsuccess = () => {
        const existing: Stored | undefined = read.result;
        if (!profile) {
          if (!existing) reject(Error("Profile not found"));
          result = existing;
          return;
        }
        // Compare and replace in one transaction so two tabs cannot lose edits.
        if ((existing?.revision ?? "") !== expected) {
          reject(
            Error(
              "File changed or already exists. Reload it or save a copy under another name.",
            ),
          );
          return;
        }
        const revision = crypto.randomUUID();
        store.put({ profile, revision }, name);
        result = { revision };
      };
    });
  } finally {
    db.close();
  }
}

export function pagesApi(path: string, body?: unknown) {
  const [route, query] = path.split("?"),
    params = new URLSearchParams(query);
  if (route === "sweep")
    return browserSweep(
      body as Layout,
      params.has("at") ? Number(params.get("at")) : undefined,
    );
  if (route === "profiles" || route.startsWith("profiles/"))
    return profiles(
      decodeURIComponent(route.slice(9)),
      body as Profile | undefined,
      params.get("expected") ?? "",
    );
  throw Error("Unsupported request");
}
