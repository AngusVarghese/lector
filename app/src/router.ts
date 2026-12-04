import { useSyncExternalStore } from "react";

export type Route =
  | { name: "library" }
  | { name: "discover" }
  | { name: "work"; id: string }
  | { name: "read"; id: string; unit: number }
  | { name: "vocab" }
  | { name: "settings" };

export function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  switch (parts[0]) {
    case "entdecken":
      return { name: "discover" };
    case "werk":
      return parts[1] ? { name: "work", id: parts[1] } : { name: "discover" };
    case "lesen":
      return parts[1] ? { name: "read", id: parts[1], unit: Number(parts[2] || 0) } : { name: "library" };
    case "vokabeln":
      return { name: "vocab" };
    case "einstellungen":
      return { name: "settings" };
    default:
      return { name: "library" };
  }
}

export function href(r: Route): string {
  switch (r.name) {
    case "library":
      return "#/";
    case "discover":
      return "#/entdecken";
    case "work":
      return `#/werk/${encodeURIComponent(r.id)}`;
    case "read":
      return `#/lesen/${encodeURIComponent(r.id)}/${r.unit}`;
    case "vocab":
      return "#/vokabeln";
    case "settings":
      return "#/einstellungen";
  }
}

export function go(r: Route, replace = false) {
  if (replace) location.replace(href(r));
  else location.hash = href(r);
}

const sub = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

export function useRoute(): Route {
  const h = useSyncExternalStore(sub, () => location.hash);
  return parse(h);
}
