// Runs the 3D room: camera, lights, animation, and cleaning up. No React in here.

import {
  AmbientLight, Color, DirectionalLight, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap,
  PerspectiveCamera, Scene, Sprite, Vector3, WebGLRenderer, type Material,
} from "three";
import { buildRoom, SPOT, type Room } from "./room";
import { makeFigure } from "./figure";
import type { LinkView, RoomView, Tone } from "./view";
import { makeWave } from "./wave";

export interface RoomScene {
  update(view: RoomView): void;
  dispose(): void;
}

const LOOK_AT = new Vector3(0, 1.15, 0);
const TURN = { start: 2.2, limit: 0.6 }; // radians around the room
const TILT = { start: 0.62, min: 0.42, max: 1.05 }; // radians above the floor
const LABELS = { A: "Board A", B: "Board B", R: "Router", door: "Door" };

// Gives null when WebGL is missing. onLost(true) is called then, and also if the phone takes the 3D away later.
export function createScene(host: HTMLElement, onLost: (lost: boolean) => void): RoomScene | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  } catch {
    onLost(true);
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // only when the door moves
  renderer.shadowMap.needsUpdate = true;
  const canvas = renderer.domElement;
  host.append(canvas);

  const css = getComputedStyle(host);
  const color = (name: string, fallback: string) => new Color(css.getPropertyValue(name).trim() || fallback);
  const TONES: Record<Tone, Color> = {
    quiet: color("--quiet", "#0aac23"),
    warn: color("--warn", "#fbb315"),
    move: color("--move", "#dc3c3d"),
    learn: color("--mut", "#c2c2c2"),
    off: new Color("#777"),
  };

  // Light adds up on screen and turns pink where lines cross, so the red light itself is a deeper red.
  const LIGHT = { ...TONES, move: TONES.move.clone().multiply(new Color(1, 0.35, 0.35)) };

  const scene = new Scene();
  scene.background = new Color("#101112");
  const camera = new PerspectiveCamera(24, 1, 1, 100);
  const room = buildRoom();
  scene.add(room.group);

  const ambient = new AmbientLight("#cdd6e6", 1.5);
  const lamp = new DirectionalLight("#fff0dc", 2.1);
  lamp.position.set(-4, 10, 5);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  Object.assign(lamp.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 22 });
  lamp.shadow.normalBias = 0.04;
  lamp.shadow.radius = 3;
  scene.add(ambient, lamp);

  // ---- the WiFi links and the doorway beam ----
  const addLink = (from: Vector3) => {
    const wave = makeWave(from, SPOT.B, 3, 1);
    scene.add(wave.mesh);
    return { wave, strength: 0, phase: 0 };
  };
  type Link = ReturnType<typeof addLink>;
  const linkA = addLink(SPOT.A);
  const linkR = addLink(SPOT.R);
  const beam = makeWave(new Vector3(SPOT.B.x - 0.45, SPOT.B.y - 0.12, SPOT.B.z), SPOT.beamEnd, 1, 0);
  scene.add(beam.mesh);
  const figure = makeFigure();
  scene.add(figure.group);

  const labels = (["A", "B", "R", "door"] as const).map((key) => {
    const el = document.createElement("span");
    el.className = "r3d-label";
    el.textContent = LABELS[key];
    host.append(el);
    return { key, el, at: SPOT[key].clone().add(new Vector3(0, key === "door" ? 0.1 : 0.45, 0)) };
  });

  // ---- what to show, and the smoothed values moving towards it ----
  let view: RoomView | null = null;
  let seconds = 0;
  let glow = 0;
  let sweep = 0;
  let alarm = 0;
  const tone = new Color(); // the lamps themselves
  const spill = new Color(); // their light on walls and floor
  const calmLight = ambient.color.clone();
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let turn = TURN.start;
  let tilt = TILT.start;

  function drawLink(link: Link, to: LinkView, ease: number, tint: number, dt: number) {
    link.strength += (to.strength - link.strength) * ease;
    const { wave, strength } = link;
    const off = to.tone === "off";
    const busy = to.tone === "move" || to.tone === "warn";
    link.phase += dt * (1.1 + strength * 6) * (still.matches ? 0.2 : 1);
    wave.color.lerp(LIGHT[to.tone], tint);
    wave.set("phase", link.phase);
    wave.set("dash", off ? 1 : 0);
    wave.set("amp", off ? 0 : 0.07 + strength * 0.62);
    wave.set("rough", busy ? 0.25 + strength * 0.75 : 0);
    wave.set("width", off ? 0.1 : 0.13 + strength * 0.13);
    wave.set("alpha", off ? 0.75 : busy ? 0.95 : 0.8);
  }

  function drawBeam(state: RoomView["beam"]) {
    beam.color.copy(LIGHT[state === "crossed" ? "move" : state === "clear" ? "quiet" : "off"]);
    // About one and a half flashes a second: easy to notice, and slow enough to be safe for the eyes.
    const flash = still.matches ? 1 : 0.62 + 0.38 * Math.sin(seconds * 9.4);
    beam.set("alpha", state === "crossed" ? 3 * flash : state === "clear" ? 1.3 : 0.6);
    beam.set("width", state === "crossed" ? 0.55 : 0.2);
    beam.set("dash", state === "off" ? 1 : 0);
  }

  function drawDoor(state: RoomView["beam"], ease: number) {
    const to = state === "crossed" ? 0.34 + (still.matches ? 0 : 0.1 * Math.sin(seconds * 2.4)) : 0.2;
    const now = room.door.rotation.y;
    if (Math.abs(to - now) < 0.001) return;
    room.door.rotation.y = now + (to - now) * ease;
    renderer.shadowMap.needsUpdate = true;
  }

  function drawDevice(device: Room["device"]["A"], c: Color, on: boolean) {
    device.light.color.copy(c);
    device.halo.color.copy(c);
    device.halo.opacity = on ? 0.75 : 0.12;
  }

  const point = new Vector3();
  function placeLabels(v: RoomView) {
    for (const { key, el, at } of labels) {
      point.copy(at).project(camera);
      const x = MathUtils.clamp(((point.x + 1) / 2) * width, 40, width - 40);
      const y = ((1 - point.y) / 2) * height;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      el.classList.toggle("is-off", (key === "A" || key === "R") && v[key].tone === "off");
    }
  }

  let width = 0;
  let height = 0;
  function draw(dt: number) {
    if (!view || !width) return;
    seconds += dt;
    const ease = 1 - Math.exp(-dt * 5);
    const tint = 1 - Math.exp(-dt * 16); // quick, because green to red passes through amber, which means something else
    const breath = still.matches ? 0 : Math.sin(seconds * 2.2);

    tone.lerp(TONES[view.tone], tint);
    spill.lerp(LIGHT[view.tone], tint);
    glow += ((view.tone === "off" ? 0 : 0.14 + view.strength * 0.6) * (1 + breath * 0.12) - glow) * ease;
    sweep += ((view.learning ? 0.85 : 0) - sweep) * ease;
    alarm += ((view.alarm ? 0.7 + breath * 0.3 : 0) - alarm) * ease;

    room.edge.color.copy(tone);
    room.wash.color.copy(spill).multiplyScalar(glow * 0.75 + alarm * 0.1);
    const floor = room.floor.uniforms;
    floor.color.value.copy(spill);
    floor.glow.value = glow * 0.34 + alarm * 0.15;
    floor.sweep.value = sweep;
    floor.at.value = 0.5 - 0.5 * Math.cos(seconds * (still.matches ? 0.25 : 0.8));
    ambient.color.copy(calmLight).lerp(LIGHT.move, alarm);
    ambient.intensity = 1.5 + alarm * 1.6;
    lamp.intensity = 2.1 - alarm * 1.5;

    drawLink(linkA, view.A, ease, tint, dt);
    drawLink(linkR, view.R, ease, tint, dt);
    drawBeam(view.beam);
    drawDoor(view.beam, ease);
    figure.step(dt, view.figure, view.beam === "crossed", still.matches);
    drawDevice(room.device.A, linkA.wave.color, view.A.tone !== "off");
    drawDevice(room.device.R, linkR.wave.color, view.R.tone !== "off");
    drawDevice(room.device.B, tone, view.tone !== "off");

    const drift = still.matches || view.offline ? 0 : Math.sin(seconds * 0.22) * 0.09;
    const around = turn + drift;
    // far enough away for the whole room to fit, whatever the shape of the canvas
    const half = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const far = Math.max(7.15 / (half * camera.aspect), 6.3 / half);
    camera.position
      .set(Math.cos(around) * Math.cos(tilt), Math.sin(tilt), Math.sin(around) * Math.cos(tilt))
      .multiplyScalar(far)
      .add(LOOK_AT);
    camera.lookAt(LOOK_AT);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    placeLabels(view);
  }

  // ---- the loop only runs while the room can be seen ----
  let dragging = false;
  let frame = 0;
  let last = 0;
  let onScreen = false;
  function loop(now: number) {
    frame = requestAnimationFrame(loop);
    const calm = !dragging && view?.tone !== "move";
    if (calm && now - last < 30) return; // half speed is enough for a calm room, and saves battery
    const dt = MathUtils.clamp((now - last) / 1000, 0, 0.5);
    last = now;
    draw(dt);
  }
  function wake() {
    const run = onScreen && !document.hidden;
    if (run && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    } else if (!run && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }
  const seen = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    wake();
  });
  seen.observe(host);

  const sized = new ResizeObserver(() => {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    draw(0);
  });
  sized.observe(host);

  // ---- drag to turn ----
  let from = { x: 0, y: 0 };
  const listen = new AbortController();
  const { signal } = listen;
  canvas.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary) return;
    dragging = true;
    from = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  }, { signal });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging || !e.isPrimary) return;
    turn = MathUtils.clamp(turn + (e.clientX - from.x) * 0.006, TURN.start - TURN.limit, TURN.start + TURN.limit);
    tilt = MathUtils.clamp(tilt + (e.clientY - from.y) * 0.004, TILT.min, TILT.max);
    from = { x: e.clientX, y: e.clientY };
  }, { signal });
  for (const end of ["pointerup", "pointercancel", "lostpointercapture"] as const)
    canvas.addEventListener(end, () => (dragging = false), { signal });
  canvas.addEventListener("webglcontextlost", () => onLost(true), { signal });
  canvas.addEventListener("webglcontextrestored", () => {
    renderer.shadowMap.needsUpdate = true;
    onLost(false);
  }, { signal });
  document.addEventListener("visibilitychange", wake, { signal });

  return {
    update(next) {
      if (!view) {
        // start in the right colours instead of fading in
        tone.copy(TONES[next.tone]);
        spill.copy(LIGHT[next.tone]);
        linkA.wave.color.copy(LIGHT[next.A.tone]);
        linkR.wave.color.copy(LIGHT[next.R.tone]);
        room.door.rotation.y = 0.2;
      }
      view = next;
    },
    dispose() {
      listen.abort();
      seen.disconnect();
      sized.disconnect();
      cancelAnimationFrame(frame);
      scene.traverse((o) => {
        if (!(o instanceof Mesh || o instanceof Sprite)) return;
        o.geometry.dispose();
        const material: Material = o.material;
        if (material instanceof MeshStandardMaterial || material instanceof MeshBasicMaterial) material.map?.dispose();
        material.dispose();
      });
      room.device.A.halo.map?.dispose();
      lamp.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // phones allow only a few at a time
      canvas.remove();
      for (const { el } of labels) el.remove();
    },
  };
}
