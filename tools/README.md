# Rebuilding the robot data

Run these after changing any task position or pose in `src/scene/pose.ts` or `src/scene/keys.ts`. You need Python with
`mujoco` and `numpy`, and a copy of [MuJoCo Menagerie](https://github.com/google-deepmind/mujoco_menagerie).

```sh
node tools/poses.mjs /tmp/poses.json                                    # 1. list every hand target
python tools/solve_robots.py <mujoco_menagerie> /tmp/poses.json /tmp/robots  # 2. solve joints, export meshes
node tools/pack_robots.mjs /tmp/robots src/assets/robots                # 3. shrink and pack for the browser
npx vitest run tests/models.test.ts                                     # 4. check that hands reach their targets
```
