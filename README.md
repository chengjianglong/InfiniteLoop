<div align="center">

<img src="docs/media/logo-card.png" alt="InfiniteLoop" width="360">

### 400 humanoid robots. 16 kinds of work. One policy that learns them all.

[![License: MIT](https://img.shields.io/badge/license-MIT-0047ab)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-0047ab)
![Three.js](https://img.shields.io/badge/Three.js-WebGL-ff6f5a)

**[Try it in your browser](https://chengjianglong.github.io/InfiniteLoop/)** · **[Watch the video](https://chengjianglong.github.io/InfiniteLoop/watch.html)** · [Results](#results) · [How it works](#how-it-works) · [Run it yourself](#run-it-yourself)

</div>

![All 16 tasks in motion, each done by one of the five robot types](docs/media/tasks.webp)

InfiniteLoop is a 3D simulation of a robot fleet that learns by doing. Every 5 simulated minutes, all 400 robots pool their successes and failures, one universal policy is retrained on them, and the update spreads back across the floor. Success climbs from **fewer than 1 in 5 attempts to about 9 in 10** in 50 of these cycles.

The learning is real and measured. The contact physics is simplified to a probability model, as explained in [What is real and what is not](#what-is-real-and-what-is-not).

## Demo video

[![Watch the InfiniteLoop demo video](demo/poster.jpg)](https://chengjianglong.github.io/InfiniteLoop/watch.html)

*2 min 12 s, with narration and captions. Also available to [download in 4K at 60 fps](https://github.com/chengjianglong/InfiniteLoop/raw/main/demo/infiniteloop-demo-4k.mp4). It is filmed in the simulation, with extra lighting and lens effects that the live version does not have.*

## The robots

![Loop, G1, H1, Apollo and T1, each solving a cube at the same kind of bench](docs/media/robots.jpg)

There are 80 of each. G1, H1, Apollo and T1 use real robot models, and stand on platforms so that they can reach the bench. Loop is an original design. They differ in height, reach, hand width, strength and wrist joints, so the same grip does not suit them all.

## The work

Every type of robot works on every task:

| Setting | Tasks |
|---|---|
| **Home** | Dishwashing, clothes folding, toy sorting, drink pouring, fruit and vegetable chopping, cooking a meal |
| **Factory and shop** | Gearbox assembly, circuit board assembly, welding, shelf restocking |
| **Lab and desk** | Chemistry lab work, writing and drawing, cube solving |
| **Play** | Piano, ping pong, basketball |

### Long jobs

Cooking a meal and assembling a gearbox each take eight steps in a fixed order. A failed step gets one more try, and then the whole job is lost. Small mistakes add up, which makes these the hardest test.

![One robot cooking a meal in eight steps, from slicing peppers to adding herbs](docs/media/long-job.jpg)

## Results

![A robot drops a dish before training. After 50 cycles, the same robot rinses a dish and loads it](docs/media/before-after.webp)

| After 50 cycles | Attempts that succeed | Long jobs finished |
|---|---:|---:|
| **One universal policy** (3 runs) | **89–90%** | **92–95%** |
| A separate policy for each robot type (2 runs) | 84% | 77–82% |
| No training (1 run) | 20% | under 1% |

- **Sharing helps.** The universal policy learns from all 400 robots. Each separate policy learns from only 80.
- **It carries over.** In two more runs, each robot type was barred from learning on two of the tasks. It still reached 86–87% on them, close to the 89–91% it reaches with practice.
- **The gain comes from training.** Without it, success stays at 18–20%.

![Success over 50 cycles: about 90% with one shared policy, 84% with separate policies and 20% without training](docs/media/learning-curve.svg)

*Averages over the runs in the table. Long jobs are shown for the universal policy.*

The change is visible across the whole hall. Here each robot is coloured by its recent success, and darker blue is better.

| After 3 cycles | After 40 cycles |
|---|---|
| ![Most robots are light blue](docs/media/success-early.jpg) | ![Nearly all robots are dark blue](docs/media/success-late.jpg) |

## How it works

![The universal policy is told about the robot, object, task and station, and chooses four settings. The robots try them, the results are pooled, and every 5 minutes a trainer improves the policy](docs/media/learning-loop.svg)

1. **The policy chooses.** Before each attempt, it is told the robot's measurements, the object's physical properties, which task it is and two quirks of the station. It never sees the name of a robot or an object. It chooses a grip force, grasp offset, working time and placement angle, with some random variation to keep trying new things.
2. **The robot tries.** It can fail to grasp, fail to finish the work or misplace the result. What that looks like depends on the task: a dropped plate, a lost rally, a jammed gear.
3. **The result earns a reward.** The robot gets 0.2 for the grasp, 0.2 for the work and 0.6 for the placement, minus 0.008 for each second of work.
4. **The fleet learns.** The trainer compares each result with the average for that robot type and task, and moves the policy towards actions that did better. Each robot switches to the new version at its next attempt.

![Robots across the hall turn blue as they switch to the new policy](docs/media/policy-update.webp)

*A policy update crossing the floor, at 5× speed. Robots turn blue when they switch.*

<details>
<summary><b>Technical details</b></summary>

<br>

- **Policy:** a small neural network with 27 inputs, one hidden layer of 32 units
  and 4 action outputs, plus 4 learned spreads. That is 1,032 parameters for all
  robots and tasks.
- **Training:** a PPO-style clipped policy gradient, optimised with Adam in
  batches of 512. It makes up to 4 passes over the data and stops early if the policy moves too far.
- **Exploration:** the spread starts at 0.36 and can shrink by at most 5% per
  cycle, to no less than 0.1.
- **Cycle timing:** 10 s to upload, 20 s to train, and 20 s for the update to
  cross the floor, all in simulated time.
- **Simulation:** a fixed 0.05 s step and a seeded random generator, so runs
  repeat exactly. The core has no graphics code and runs headlessly.
- **Movement:** the four real robots use joint poses solved in MuJoCo on their
  own models and joint limits, about 4,800 per robot, and blended in the browser. The Loop
  robot is solved live. See [`tools/`](tools/README.md).
- **Rendering:** robots, benches and objects are instanced meshes. The nearest
  robots are drawn in full detail and the rest in a lighter version.
- **Performance:** a steady 60 fps at 2560×1440 on an Apple M4 Max, with all 400
  robots in view.

</details>

## Explore the hall

![The hall of 400 robots, with live success figures, the learning chart and a fleet map](docs/media/hall.jpg)

| Follow one robot | Walk the aisle |
|---|---|
| ![An Apollo robot cooking, with a panel listing its recent results](docs/media/robot.jpg) | ![Several types of robot at their stations, seen from the aisle](docs/media/aisle.jpg) |

| Control | What it does |
|---|---|
| **Drag**, **scroll** | Orbit and zoom |
| **Click a robot** | Fly to it and see its task, current step and last 20 results |
| **Overall**, **Robots**, **Tasks** | Compare success for the fleet, each robot type or each task. Select a task to visit a robot doing it |
| **Speed** | Pause, 1×, 10× or 60× |
| **View** | Jump to the hall, rows, aisle or a single station |
| **Colour by** | Show each robot's recent success, or which policy it is running |
| **Space**, **Esc**, **H** | Pause; close the robot panel; hide the data panel |
| `?seed=123` in the address | Repeat a run exactly |

At the default 10× speed, the first policy update arrives after about 33 seconds. At 60×, success passes 85% in about three minutes.

## Run it yourself

The [live version](https://chengjianglong.github.io/InfiniteLoop/) needs no installation and works best on a computer. To run it locally, you need [Node.js](https://nodejs.org) 22.12 or newer and a browser with WebGL 2.

```sh
git clone https://github.com/chengjianglong/InfiniteLoop.git
cd InfiniteLoop
npm install
npm run dev
```

`npm test` runs the simulation, learning and movement tests. `npm run build` makes a static site in `dist/`.

<details>
<summary><b>Change the experiment</b></summary>

<br>

The main settings are in [`src/config.ts`](src/config.ts). Some to try:

| Setting | What it changes |
|---|---|
| `LOOP.cycle` | Time between updates |
| `REWARD` | What the robots are rewarded for |
| `WORLD.width` | How forgiving each action is |
| `CHAIN_TRIES` | Tries allowed for each step of a long job |
| `LEARN.learningRate` | How boldly each update changes the policy |
| `TIMING` | How long each step takes |

The tests expect the default settings, so some may fail after you change them.

</details>

<details>
<summary><b>Project structure and tests</b></summary>

<br>

```text
src/
  catalog.ts  The robots, tasks and objects
  config.ts   Settings for the layout, timing, rewards and learning
  sim/        Robots, stations, outcomes and the 5-minute loop (no graphics)
  learn/      Policy, shared experience pool and trainer
  scene/      Three.js hall, stations, robots, objects and cameras
  ui/         Live figures, learning chart and robot panel
tools/        Scripts that solve robot poses and pack their models
tests/        Simulation, learning and movement tests
demo/         Demo video in 1080p and 4K, with captions
docs/media/   Images used on this page
index.html    The simulation page
watch.html    The demo video page
```

The tests check that every run repeats exactly for its seed, that long jobs run in
order, that every solved pose puts the hands on target, that one policy improves
on every robot and task and beats separate policies, and that nothing improves
without training.

</details>

## What is real and what is not

| Status | What it covers |
|---|---|
| **Real** | The learning. The policy improves only from rewards, and every success figure is measured, not scripted. |
| **Simplified** | Contact physics. Each mix of robot, task and object has a hidden best setting, and success depends on how close an action comes to it. The movement you see acts out the result. In long jobs, the order of the steps is given, not learned. |
| **Assumed** | Floor layout, timings, rewards, failure types, hand widths and loads, and the choice of robots and tasks. |

InfiniteLoop is inspired by Figure's [The Loop](https://www.figure.ai/news/introducing-the-loop-real-world-reinforcement-learning-at-fleet-scale), where 400 real robots learn dishwashing in 5-minute cycles. This project is independent, and not affiliated with Figure or the makers of the robots shown. Its results say nothing about how well any real robot performs or learns.

## Contact

For collaboration or further discussion, please feel free to contact me at [chengjiang.long@gmail.com](mailto:chengjiang.long@gmail.com).

## Licence and credits

The code is available under the [MIT License](LICENSE). The G1, H1, Apollo and T1 models are adapted from [MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie) and keep their own licences, listed in [`src/assets/robots`](src/assets/robots/README.md). The video's narrator is a synthetic voice made with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M).
