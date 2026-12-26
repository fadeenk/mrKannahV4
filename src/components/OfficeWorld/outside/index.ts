import { Box3, Frustum, Group, MathUtils, Matrix4, Mesh, Vector3 } from "three";
import type { Material, Object3D } from "three";
import { WINDOW } from "@site/src/data/office-world";
import type { MakeFeature } from "../scene/feature";
import { loadPicture } from "../scene/picture.ts";
import { Blocks } from "../sim/blocks.ts";
import { airSolids } from "./air-solids.ts";
import { dressBalcony } from "./balcony-dress";
import { buildCity } from "./city";
import { raiseCourt } from "./court";
import { House } from "./house";
import { raiseMotel } from "./motel";
import { People } from "./people";
import { cloudPicture, roomPicture } from "./pictures";
import { buildRain } from "./rain";
import { buildSky } from "./sky";
import { ballLight } from "./sphere";
import { buildStream } from "./stream";
import { buildStrip } from "./strip";
import { bandOf } from "./strip-band";
import { ThroughWindow } from "./through-window";
import { Traffic } from "./traffic.ts";
import { TrafficView } from "./traffic-view";
import { WeatherClock, weatherOf } from "./weather";

export { outdoorLight } from "./balcony-light";
export { rainGlass } from "./glass";
export { skyLight } from "./sky";

const EYE_RATE = 3;

const OPENING = new Box3(new Vector3(WINDOW.x0, WINDOW.y0, WINDOW.z - 0.1), new Vector3(WINDOW.x1, WINDOW.y1, WINDOW.z));

const make: MakeFeature = ({ renderer, scene, levels, camera, drone, solids, part, quality, signals, compile, downloads }) => {
  const outside = new Group();
  outside.name = "Outside";
  const pictures = { clouds: cloudPicture(), rooms: roomPicture() };
  const city = buildCity(levels, renderer, pictures, quality.shadowSize);
  const row = buildStrip(levels, pictures.clouds);
  const view = new ThroughWindow();
  const house = new House(levels, pictures.clouds, { renderer, compile, solids, onMesh: (mesh) => view.add(mesh) });
  const rain = buildRain(levels);
  const share = quality.cars;
  const traffic = new Traffic({ share, warmUp: 45 });
  const cars = new TrafficView(traffic, levels, city.shade);
  const people = new People(levels, city.shade, share);
  const sky = buildSky(levels, pictures.clouds, renderer, (url) => loadPicture(downloads, url));
  outside.add(house.group, city.group, row.group, cars.group, people.group, buildStream(levels, pictures.clouds, share), sky, rain.mesh);
  scene.add(outside);
  view.add(outside);
  const quarter = new Blocks();
  let building: ReturnType<typeof airSolids> | null = null;
  const now = weatherOf(levels);
  const open = [
    solids.add(quarter),
    signals.on("enter", () => (building ??= airSolids())),
    signals.on("party", (on) => (now.noLightning = on)),
  ];
  outside.userData.weather = now;
  outside.userData.traffic = traffic;
  const weather = new WeatherClock(now);
  const band = bandOf(levels);
  const sight = new Frustum();
  const eye = new Matrix4();
  const lastSight = (): Frustum =>
    sight.setFromProjectionMatrix(
      eye.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      camera.coordinateSystem,
      camera.reversedDepth,
    );
  cars.update(0, 1, camera.position, null);

  const site = {
    levels,
    renderer,
    city,
    solids,
    shadows: quality.shadowSize,
    compile,
    show: (building: Object3D): void => {
      outside.add(building);
      view.add(building);
    },
  };
  const raze = [raiseCourt(site)];
  let isFirst = true;

  let gone = false;
  let undress: (() => void) | null = null;
  part("balcony")
    .then((root) => {
      if (gone) return;
      house.wear(root);
      undress = dressBalcony(root, levels, pictures.clouds);
      view.add(root);
    }, () => undefined)
    .catch((error: unknown) => console.warn("[office-next] the balcony has only its plain light.", error));

  return {
    update: (frame) => {
      try {
        const piece = building?.next().value;
        if (piece) {
          quarter.add(piece.blocks);
          solids.crowns.push(...piece.crowns);
        }
      } catch (error) {
        console.warn("[office-next] a part of the quarter does not stop the drone.", error);
      }
      weather.update(frame);
      house.update();
      if (frame.dt > 0) {
        if (isFirst) raze.push(raiseMotel(site));
        isFirst = false;
        city.grow();
      }
      band.update(ballLight(now.clock.value, now, levels.night.value));
      rain.follow(camera);
      const indoors = camera.position.z < WINDOW.z;
      view.update(indoors && drone.position.z < WINDOW.z);
      const since = traffic.advance(now.clock.value);
      if (!indoors || lastSight().intersectsBox(OPENING)) cars.update(since, frame.dt, camera.position, lastSight());
      now.indoors.value = MathUtils.damp(now.indoors.value, indoors ? 1 : 0, EYE_RATE, frame.dt);
    },
    dispose: () => {
      gone = true;
      for (const down of raze) down();
      undress?.();
      for (const close of open) close();
      outside.removeFromParent();
      outside.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose();
        for (const material of [o.material as Material | Material[]].flat()) material.dispose();
      });
      cars.dispose();
      people.dispose();
      city.free();
      row.free();
      house.dispose();
      band.dispose();
      for (const picture of Object.values(pictures)) picture.dispose();
    },
  };
};

export default make;
