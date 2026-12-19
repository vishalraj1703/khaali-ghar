// How it works: the way of an alert through our boards and AWS. The step that is working right now lights up.

import type { HomeData } from "../data/hooks";
import { isDemo } from "../data/mode";
import { DoorTest } from "../components/DoorTest";
import { Icon, type IconName } from "../components/Icon";

export function How({ home }: { home: HomeData }) {
  const { live, offline, alert } = home;
  const on = !!live && !offline;
  const moving = on && live.state !== "quiet";
  const asking = alert?.status === "waiting";
  const alarm = alert?.status === "alarm";

  const steps: { icon: IconName; title: string; by: string; text: string; active: boolean; tone?: string }[] = [
    { icon: "waves", title: "WiFi fills the room", by: "The home router", text: "A moving body disturbs the WiFi, like a hand in water.", active: on, tone: moving ? "move" : "quiet" },
    { icon: "room", title: "A sensor watches the door", by: "Ultrasonic sensor on Board B", text: "It sends sound that is too high to hear and measures the echo. When someone crosses, the echo changes.", active: on && live.doorway !== null, tone: on && live.doorway === "crossed" ? "move" : "quiet" },
    { icon: "checking", title: "Board B notices", by: "Small board at home", text: "It compares the WiFi with the empty room. Steady noise, like a fan, is ignored.", active: on, tone: moving ? "move" : "quiet" },
    { icon: "lock", title: "Safe line to the cloud", by: "AWS IoT Core", text: "Encrypted, with a certificate for the board. If the power is cut, AWS notices and tells you.", active: on },
    { icon: "history", title: "Remember and decide", by: "AWS Lambda, DynamoDB and S3", text: "Keeps the latest status and the history. Each event gets a fingerprint linked to the one before, and a copy goes to locked storage (Amazon S3), so nobody can secretly change it.", active: on },
    { icon: "flow", title: "Ask and wait", by: "AWS Step Functions", text: "Asks the family, waits for an answer, and knows what to do if nobody replies.", active: asking || alarm, tone: alarm ? "move" : "warn" },
    { icon: "phone", title: "You answer YES or NO", by: "This app (Cognito, API Gateway) and Telegram", text: "Only your signed-in family can see your home.", active: asking, tone: "warn" },
    { icon: "alert", title: "Buzzer and neighbour", by: "Board B and Telegram", text: "Only after NO, or when nobody answers and it keeps moving. The buzzer works without internet too.", active: alarm, tone: "move" },
  ];

  return (
    <>
      <div className="col col-big">
      {isDemo() && <p className="sub hint">In the demo these steps are played on your phone. Try "Simulate movement" on Home, then come back here.</p>}
      <ol className="flow">
        {steps.map((s) => (
          <li key={s.title} className={`card row tone-${s.tone ?? "quiet"}${s.active ? " active" : ""}`}>
            <span className="flow-icon">
              <Icon name={s.icon} />
            </span>
            <div className="row-text">
              <b>{s.title}</b>
              <span className="by">{s.by}</span>
              <span className="sub">{s.text}</span>
            </div>
            {s.active && <span className="now">Now</span>}
          </li>
        ))}
      </ol>
      </div>

      <div className="col">
      <DoorTest />
      <section className="card">
        <h2>What it cannot do</h2>
        <ul className="plain sub">
          <li>It knows that something moved, not who or where.</li>
          <li>It can miss someone who stands completely still.</li>
          <li>Pets, or a fan that is slowing down after you switch it off, can look like a person.</li>
          <li>The router and our board need power.</li>
        </ul>
      </section>
      <section className="card">
        <h2>What it never does</h2>
        <p className="sub">No camera and no microphone. It never reads your WiFi messages, it only measures how the signal changes.</p>
      </section>
      </div>
    </>
  );
}
