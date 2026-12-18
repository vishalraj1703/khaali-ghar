// App shell: sign-in check, demo banner, the current screen and the bottom tabs.

import { useEffect, useState } from "react";
import { hasChosen, isDemo } from "./data/mode";
import { useHome } from "./data/hooks";
import { Icon, type IconName } from "./components/Icon";
import { DemoBanner } from "./components/DemoBanner";
import { Login } from "./screens/Login";
import { Home } from "./screens/Home";
import { Setup } from "./screens/Setup";
import { Room } from "./screens/Room";
import { History } from "./screens/History";
import { Family } from "./screens/Family";
import { Report } from "./screens/Report";
import { How } from "./screens/How";
import { AlertScreen } from "./components/AlertScreen";

const TABS: { id: string; label: string; icon: IconName }[] = [
  { id: "home", label: "Home", icon: "home" },
  { id: "room", label: "Room", icon: "room" },
  { id: "history", label: "History", icon: "history" },
  { id: "family", label: "Family", icon: "phone" },
  { id: "how", label: "How", icon: "flow" },
];

// The open tab lives in the address (#home, #room …), so the phone's back button works.
function useTab() {
  const read = () => location.hash.slice(1) || "home";
  const [tab, setTab] = useState(read);
  useEffect(() => {
    const onHash = () => setTab(read());
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  return tab;
}

export default function App() {
  return hasChosen() ? <Main /> : <Login />;
}

function Main() {
  const home = useHome();
  const tab = useTab();
  const [hidden, setHidden] = useState(""); // an alarm the family has put aside to look at the app
  const { alert } = home;
  const ask = alert && (alert.status === "waiting" || (alert.status === "alarm" && hidden !== alert.id));
  const report = tab.startsWith("report/") ? decodeURIComponent(tab.slice(7)) : null; // opened from History
  const current = TABS.find((t) => t.id === (report ? "history" : tab === "setup" ? "room" : tab)) ?? TABS[0];

  return (
    <div className="app">
      {ask && <AlertScreen key={alert.id} alert={alert} onHide={() => setHidden(alert.id)} />}
      <header className="top">
        <span className="app-name">Khaali Ghar</span>
        <span className="screen-name">{report ? "Police Report" : tab === "setup" ? "Set up your room" : current.label}</span>
      </header>
      {isDemo() && <DemoBanner />}

      <main className="screen">
        {current.id === "home" && <Home home={home} />}
        {current.id === "room" && (tab === "setup" ? <Setup home={home} /> : <Room home={home} />)}
        {current.id === "history" && (report ? <Report id={report} key={report} /> : <History />)}
        {current.id === "family" && <Family home={home} />}
        {current.id === "how" && <How home={home} />}
      </main>

      <nav className="tabs" aria-label="Screens">
        {TABS.map((t) => (
          <a key={t.id} href={`#${t.id}`} aria-current={t.id === current.id ? "page" : undefined}>
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
