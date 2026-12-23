<div align="center">

<img src="docs/media/logo-card.png" alt="InfiniteLoop" width="400">

### 400 simulated humanoid robots, one shared policy, learning in your browser

[![License: MIT](https://img.shields.io/badge/license-MIT-0047ab)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-0047ab)
![Three.js](https://img.shields.io/badge/Three.js-WebGL-ff6f5a)

**[Try it live](https://chengjianglong.github.io/InfiniteLoop/)** · [Demo video](#demo-video) · [Quick start](#quick-start) · [Results](#results) · [How it works](#how-it-works) · [What is real](#what-is-real-and-what-is-not)

</div>

InfiniteLoop is a 3D simulation of a robot fleet that washes dishes and loads
dishwashers. Every 5 simulated minutes, the robots pool their successes and
failures, one shared policy is retrained on them, and the update spreads back
across the floor. At first, fewer than 1 in 4 dishes end up clean and in the
rack. After 40 cycles, more than 9 in 10 do.

![An untrained robot drops a plate on the left; after 40 cycles a robot rinses a dish and loads it on the right](docs/media/before-after.webp)

*Left: an untrained robot drops a plate. Right: a trained robot rinses a dish and
loads it, shown faster than real time.*

It is inspired by Figure's
[The Loop](https://www.figure.ai/news/introducing-the-loop-real-world-reinforcement-learning-at-fleet-scale),
a facility where 400 real robots learn this way. This project is independent
and not affiliated with Figure.

## Demo video

[![Watch the InfiniteLoop demo video](demo/poster.jpg)](https://chengjianglong.github.io/InfiniteLoop/watch.html)

*Select the picture to watch the 58-second demo, with sound. You can also
[download the 1080p version](https://github.com/chengjianglong/InfiniteLoop/raw/main/demo/infiniteloop-demo.mp4).*

## Quick start

**[Open the live simulation](https://chengjianglong.github.io/InfiniteLoop/)** to try it without installing anything. It
works best on a computer.

To run it yourself, you need [Node.js](https://nodejs.org) 22.12 or newer and a browser with WebGL 2.

```sh
git clone https://github.com/chengjianglong/InfiniteLoop.git
cd InfiniteLoop
npm install
npm run dev
```

Open the address it prints. At the default 10× speed, the first policy update
arrives after about 33 seconds. At 60×, success passes 85% in about two minutes.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app locally |
| `npm test` | Runs the simulation, learning and movement tests |
| `npm run build` | Type-checks, then builds a static site in `dist/` |

## Explore the floor

![The full hall of 400 robots with live figures and the learning chart](docs/media/hall.jpg)

| Control | What it does |
|---|---|
| **Drag**, **scroll** | Orbit and zoom |
| **Click a robot** | Fly to it and see its current step, dish and last 20 results |
| **Speed** | Pause, 1×, 10× or 60× |
| **View** | Jump to the hall, rows, aisle or a single station |
| **Colour by** | Show each robot's recent success, or which policy it is running |
| **Space**, **Esc** | Pause; close the robot panel |
| `?seed=123` in the address | Repeat a run exactly |

<table>
<tr>
<td width="50%"><img src="docs/media/robot.jpg" alt="Close view of one robot rinsing a glass, with a panel listing its recent results"></td>
<td width="50%"><img src="docs/media/aisle.jpg" alt="Robots working at sink and dishwasher stations, seen from the aisle"></td>
</tr>
<tr>
<td>Click any robot to follow its work.</td>
<td>Walk the aisle at eye level.</td>
</tr>
</table>

## Results

![Success over 40 cycles: 92% with training, 23% without](docs/media/learning-curve.svg)

Five runs with different random seeds, 40 cycles each. The control has the same
robots, stations and mix of dishes, but the policy is never updated.

| Success rate | Cycle 1 | Cycle 10 | Cycle 20 | Cycle 40 |
|---|---:|---:|---:|---:|
| **With training** | 22–23% | 57–58% | 82–83% | **92–93%** |
| **Without training** | 22–23% | 23–24% | 22–23% | 23–24% |

Every trained run passed 85% by cycle 23. Each run covers about 230,000 dishes.

In the app, colouring robots by recent success shows the same change across the
whole fleet. Darker blue is better.

<table>
<tr>
<td width="50%"><img src="docs/media/success-early.jpg" alt="After 3 cycles most robots are light blue"></td>
<td width="50%"><img src="docs/media/success-late.jpg" alt="After 40 cycles nearly all robots are dark blue"></td>
</tr>
<tr>
<td>After 3 cycles: 29% success</td>
<td>After 40 cycles: 93% success</td>
</tr>
</table>

### What the policy discovered

Each dish type has a hidden best setting for four actions. The policy is never
shown these values, only rewards. It finds them anyway:

| Dish | Grip force<br>hidden → learned | Grasp offset<br>hidden → learned | Rinse time<br>hidden → learned | Placement angle<br>hidden → learned |
|---|---:|---:|---:|---:|
| Plate | 0.35 → 0.33 | 0.55 → 0.53 | 0.05 → **0.28** | 0.70 → 0.65 |
| Bowl | 0.10 → 0.10 | −0.40 → −0.39 | 0.45 → **0.66** | −0.50 → −0.48 |
| Glass | −0.65 → −0.63 | 0.15 → 0.15 | −0.35 → **0.01** | 0.25 → 0.24 |
| Cup | −0.30 → −0.29 | −0.50 → −0.48 | 0.20 → **0.43** | −0.60 → −0.56 |

*Normalised units, averaged over the five trained runs, for a station with no quirks.*

Rinse time is the exception, and a sensible one. Rinsing too briefly leaves a
dish dirty, while rinsing too long costs only a little time. So the policy
learns to rinse longer than the minimum, as a safety margin.

## How it works

![A policy update sweeps across the hall and robots turn blue as they adopt it](docs/media/policy-update.webp)

![The learning loop: robots send successes and failures to a shared pool, a trainer improves one policy every 5 minutes, and the update returns to the robots](docs/media/learning-loop.svg)

**1. Each robot works through a load of 8 dishes.** For every dish it reaches,
grasps, carries, rinses, turns and places. An attempt can fail in three ways:
the dish is dropped, still dirty, or badly placed. After a full load, the robot
closes the dishwasher and the station resets.

**2. The policy chooses how.** It takes in the dish type and two fixed quirks of
the station, water pressure and counter height. It then picks a grip force,
grasp offset, rinse time and placement angle, with some random variation so that
robots keep trying new things.

**3. Outcomes earn rewards.**

| Event | Reward |
|---|---:|
| Dish grasped | +0.2 |
| Dish clean | +0.2 |
| Dish placed correctly | +0.6 |
| Each second of rinsing | −0.008 |

**4. The fleet learns together.** At each 5-minute mark, everything the robots
recorded goes to one trainer. It compares each result with the average for that
dish type, and shifts the policy towards actions that did better than average.
Robots keep working throughout, and each switches to the new policy at its next
dish.

<details>
<summary><b>Technical details</b></summary>

<br>

- **Policy:** a Gaussian policy with linear means over 12 features (dish type,
  plus each quirk per dish type) and 4 learned spreads. That is 52 parameters.
- **Training:** a PPO-style clipped policy gradient with a per-dish-type
  baseline, optimised with Adam. It uses 4 passes over the data in batches of
  512, a learning rate of 0.006 and a clip range of 0.2.
- **Exploration:** the spread starts at 0.36 and can shrink by at most 5% per
  cycle, to no less than 0.1.
- **Cycle timing:** 10 s to upload, 20 s to train, and 20 s for the update to
  cross the floor, all in simulated time.
- **Simulation:** a fixed 0.05 s step and a seeded random generator, so runs
  repeat exactly. The core has no graphics code and runs headlessly.
- **Rendering:** each robot part is one instanced mesh drawn for all 400 robots.
  Arms and legs use two-bone inverse kinematics.
- **Performance:** a steady 60 fps at 2560×1440 on an Apple M4 Max, with all 400
  robots in view.

</details>

## What is real and what is not

| Status | What it covers |
|---|---|
| **Real** | The learning. The policy sees only rewards, and every success figure is measured, not scripted. |
| **Simplified** | Contact physics. Success is a probability based on how close an action is to a hidden best setting. The movement you see is animation that acts out the result. |
| **Assumed** | Figure has published the 400 robots, the dishwashing task and the 5-minute cycle. The floor layout, timings, rewards, failure types and station resets are choices made for this project. |

These results say nothing about how fast Figure's real robots learn.

## Change the experiment

The main settings are in [`src/config.ts`](src/config.ts). Some to try:

| Setting | What it changes |
|---|---|
| `LOOP.cycle` | Time between updates |
| `REWARD` | What the robots are rewarded for |
| `TASK.width` | How forgiving each action is |
| `LEARN.learningRate` | How boldly each update changes the policy |
| `TIMING` | How long each step takes |

The tests expect the default settings, so some may fail after you change them.

## Project structure

```text
src/
  config.ts   Settings for the layout, task, rewards and learning
  sim/        Robots, stations, outcomes and the 5-minute loop (no graphics)
  learn/      Policy, shared experience pool and trainer
  scene/      Three.js hall, stations, robots, dishes and cameras
  ui/         Live figures, learning chart and robot panel
tests/        Simulation, learning and movement tests
demo/         Demo video in 720p and 1080p
docs/media/   Images used on this page
index.html    The simulation page
watch.html    The demo video page
```

The tests check that every run repeats exactly for its seed, that robots only
make valid moves, that hands reach every dish and rack position, and that the
fleet improves with training but not without it.

## Contact

For collaboration or further discussion, please feel free to contact me at
[chengjiang.long@gmail.com](mailto:chengjiang.long@gmail.com).

## License

The code is available under the [MIT License](LICENSE).
