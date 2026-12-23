<img src="src/assets/logo.png" alt="InfiniteLoop" width="320">

# InfiniteLoop

400 simulated humanoid robots wash dishes, load dishwashers, and learn from each
other. Every 5 simulated minutes their successes and failures are pooled, one
shared policy is retrained, and the update spreads back across the floor.

Inspired by Figure's
[The Loop](https://www.figure.ai/news/introducing-the-loop-real-world-reinforcement-learning-at-fleet-scale).
Not affiliated with Figure.

[![Watch the InfiniteLoop demo video](demo/poster.jpg)](demo/infiniteloop-demo.mp4)

*Select the picture to open the 58-second demo, with sound.*

## Run

```sh
npm install
npm run dev      # then open the printed address
npm test         # simulation, learning and IK tests
npm run build    # static site in dist/
```

- **Drag** to orbit, **scroll** to zoom, **click a robot** to inspect it.
- **Space** pauses, **Esc** closes the robot panel.
- Add `?seed=123` to the address to repeat a run exactly.

## What is real and what is not

- **Real:** the learning. The policy sees only rewards, and the success curve is
  measured. `tests/learning.test.ts` includes a control run with training off,
  which stays flat.
- **Simplified:** contact physics. `src/sim/outcome.ts` replaces it with success
  odds based on how close an action is to a hidden ideal. Body movement is
  animation that acts out the result.
- **Assumed:** Figure has published the 400 robots, the dishwashing task and the
  5-minute cycle. Layout, timings, rewards and failure types are choices made
  here, all in `src/config.ts`.

## Layout

- `src/sim`: robots, stations, outcomes and the five-minute loop (no graphics)
- `src/learn`: policy, shared experience buffer, trainer
- `src/scene`: Three.js building, stations, robots, dishes, cameras
- `src/ui`: figures, learning chart, robot panel

## License

The code is available under the [MIT License](LICENSE).
