import { useEffect } from "react";
import { href, useRoute, type Route } from "./router";
import { useSettings } from "./store";
import { IconCards, IconCompass, IconLibrary, IconSettings } from "./components/Icons";
import { Library } from "./screens/Library";
import { Discover } from "./screens/Discover";
import { Work } from "./screens/Work";
import { Reader } from "./screens/Reader";
import { Vocab } from "./screens/Vocab";
import { SettingsScreen } from "./screens/Settings";

const TABS: { route: Route; label: string; Icon: typeof IconLibrary }[] = [
  { route: { name: "library" }, label: "Bibliothek", Icon: IconLibrary },
  { route: { name: "discover" }, label: "Entdecken", Icon: IconCompass },
  { route: { name: "vocab" }, label: "Vokabeln", Icon: IconCards },
  { route: { name: "settings" }, label: "Einstellungen", Icon: IconSettings },
];

export function App() {
  const route = useRoute();
  const [settings] = useSettings();

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", settings.theme === "dunkel" ? "#16171c" : settings.theme === "sepia" ? "#f3e7cf" : "#fbf7ef");
  }, [settings.theme]);

  useEffect(() => {
    if (route.name !== "read") window.scrollTo(0, 0);
  }, [route.name, route.name === "work" ? route.id : ""]);

  if (route.name === "read") return <Reader key={`${route.id}/${route.unit}`} id={route.id} unit={route.unit} />;

  const activeTab = route.name === "work" ? "discover" : route.name;

  return (
    <div className="shell">
      <main className="page">
        {route.name === "library" && <Library />}
        {route.name === "discover" && <Discover />}
        {route.name === "work" && <Work id={route.id} />}
        {route.name === "vocab" && <Vocab />}
        {route.name === "settings" && <SettingsScreen />}
      </main>
      <nav className="tabbar" aria-label="Hauptnavigation">
        {TABS.map(({ route: r, label, Icon }) => (
          <a key={r.name} href={href(r)} className={`tab ${activeTab === r.name ? "active" : ""}`}
             aria-current={activeTab === r.name ? "page" : undefined}>
            <Icon />
            <span>{label}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
