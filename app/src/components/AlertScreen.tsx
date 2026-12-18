// The question, over the whole app: "Movement at home. Is it one of you?" with YES and NO.
// Also shown while the alarm sounds, so the family can stop it.

import { useEffect, useRef, useState } from "react";
import * as api from "../data/api";
import type { Alert } from "../data/types";
import { useNow } from "../data/hooks";
import { mmss, secondsUntil } from "../data/time";
import { Icon } from "./Icon";

export function AlertScreen({ alert, onHide }: { alert: Alert; onHide: () => void }) {
  const now = useNow(250);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const alarm = alert.status === "alarm";
  const left = secondsUntil(alert.deadline, now);
  const total = Math.max(1, (Date.parse(alert.deadline) - Date.parse(alert.startedAt)) / 1000);

  useEffect(() => {
    box.current?.focus();
    navigator.vibrate?.(alarm ? [400, 150, 400, 150, 400] : [200, 100, 200]);
  }, [alarm]);

  const answer = async (a: "yes" | "no") => {
    setSending(true);
    setProblem("");
    try {
      await api.answerAlert(alert.id, a);
    } catch {
      setProblem("Your answer did not go through. Somebody may have answered already, or the internet is weak. Please try again.");
    }
    setSending(false);
  };

  return (
    <div className={`ask${alarm ? " is-alarm" : ""}`} role="alertdialog" aria-modal="true" aria-labelledby="ask-title" tabIndex={-1} ref={box}>
      <div className="ask-ring" style={{ "--left": alarm ? 1 : Math.min(1, left / total) } as React.CSSProperties}>
        <div>
          <Icon name="alert" size={40} />
          <b className="num">{alarm ? "ALARM" : mmss(left)}</b>
        </div>
      </div>
      <h1 id="ask-title">{alarm ? "The alarm is on at home" : (alert.text ?? "Movement at home. Is it one of you?")}</h1>
      <p className="sub center">
        {alarm
          ? "Ask somebody nearby to check from outside. Don't go in. If anything looks wrong, call 112."
          : left > 0
            ? "If nobody answers and it keeps moving, the buzzer sounds."
            : "No answer. Checking if something is still moving…"}
      </p>
      {problem && <p className="tone-warn problem" role="alert">{problem}</p>}
      <button className="btn big yes" disabled={sending} onClick={() => answer("yes")}>
        <Icon name="check" /> {alarm ? "It was us, stop the alarm" : "YES, it's us"}
      </button>
      {alarm ? (
        <>
          <a className="btn big no" href="tel:112">
            <Icon name="phone" /> Call 112
          </a>
          <button className="btn" onClick={onHide}>
            Look at the app
          </button>
        </>
      ) : (
        <button className="btn big no" disabled={sending} onClick={() => answer("no")}>
          <Icon name="alert" /> NO, sound the alarm
        </button>
      )}
    </div>
  );
}
