// "Getting started" for a new family. It goes away once the room is arranged.

import { useEffect, useState } from "react";
import * as api from "../data/api";
import { useLayout } from "../data/hooks";
import type { Family } from "../data/types";
import { Icon } from "./Icon";

export function Start({ online }: { online: boolean }) {
  const { layout } = useLayout();
  const [family, setFamily] = useState<Family | null>(null);
  useEffect(() => {
    if (layout === null) api.getFamily().then(setFamily, () => {});
  }, [layout, online]);
  if (layout !== null) return null; // arranged already, or not known yet

  const steps = [
    { done: online, text: "Board B is online", help: "Plug in both boards." },
    { done: !!family?.people.length, text: "Family phones are added", help: "The guard turns on by itself when they all leave. They are added on the board." },
    { done: false, text: "Your room is arranged and learned", help: "Takes about 5 minutes." },
  ];
  return (
    <section className="card">
      <h2>Welcome! Getting started</h2>
      <ul className="events">
        {steps.map((s) => (
          <li key={s.text} className={`tone-${s.done ? "quiet" : "warn"}`}>
            <Icon name={s.done ? "check" : "checking"} size={22} />
            <span>
              <b>{s.text}</b>
              {!s.done && <span className="sub block">{s.help}</span>}
            </span>
          </li>
        ))}
      </ul>
      <a className="btn primary" href="#setup">
        Set up your room
      </a>
    </section>
  );
}
