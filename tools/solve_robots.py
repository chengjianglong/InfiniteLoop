"""Solves every key pose on the real robot models and exports their meshes.

Usage: python tools/solve_robots.py <mujoco_menagerie> <poses.json> <out dir> [robot ...]
Needs mujoco and numpy. See tools/README.md.
"""
import json, multiprocessing as mp, os, sys
import mujoco, numpy as np

# Station space is x right, y up, robot facing -z. MuJoCo is x forward, y left, z up.
def to_mj(p):
    return np.array([-p[2], -p[0], p[1]])

ROBOTS = {
    # hand/foot: bodies (right, left). axis: the way the right and left hands point. stand: height and place of the feet.
    'g1': dict(file='unitree_g1/g1.xml', hand=('right_wrist_yaw_link', 'left_wrist_yaw_link'), axis=((1, 0, 0), (1, 0, 0)),
               foot=('right_ankle_roll_link', 'left_ankle_roll_link'), lift=0.32, z=0.62, neck=None, wrist=True),
    'h1': dict(file='unitree_h1/h1.xml', hand=('right_elbow_link', 'left_elbow_link'), axis=((1, 0, 0), (1, 0, 0)),
               foot=('right_ankle_link', 'left_ankle_link'), lift=0.06, z=0.66, neck=None, wrist=False),
    'apollo': dict(file='apptronik_apollo/apptronik_apollo.xml', hand=('r_wrist_pitch_link', 'l_wrist_pitch_link'), axis=((0, 0, -1), (0, 0, -1)),
                   foot=('r_foot_link', 'l_foot_link'), lift=0.06, z=0.72, neck='neck_pitch', wrist=True),
    't1': dict(file='booster_t1/t1.xml', hand=('right_hand_link', 'left_hand_link'), axis=((0, -1, 0), (0, 1, 0)),
               foot=('right_foot_link', 'left_foot_link'), lift=0.5, z=0.56, neck='Head_pitch', wrist=False),
}


def visual_geoms(m):
    return [g for g in range(m.ngeom) if m.geom_type[g] == mujoco.mjtGeom.mjGEOM_MESH and m.geom_contype[g] == 0 and m.geom_conaffinity[g] == 0]


def geom_verts(m, g):
    d = m.geom_dataid[g]
    a, n = m.mesh_vertadr[d], m.mesh_vertnum[d]
    R = np.zeros(9)
    mujoco.mju_quat2Mat(R, m.geom_quat[g])
    return m.mesh_vert[a:a + n] @ R.reshape(3, 3).T + m.geom_pos[g]


def grip_point(m, body, axis):
    """Centre of the outer 8 cm of the hand."""
    v = np.concatenate([geom_verts(m, g) for g in visual_geoms(m) if m.geom_bodyid[g] == body])
    along = v @ np.array(axis, float)
    tip = v[along > along.max() - 0.08]
    c = (tip.min(0) + tip.max(0)) / 2
    return c


class Solver:
    def __init__(self, menagerie, name):
        self.cfg = c = ROBOTS[name]
        self.m = m = mujoco.MjModel.from_xml_path(os.path.join(menagerie, c['file']))
        self.d = mujoco.MjData(m)
        if m.nkey:
            mujoco.mj_resetDataKeyframe(m, self.d, 0)
        self.home = self.d.qpos.copy()
        if name == 'h1':  # its model has straight legs, which the solver cannot bend from
            for side in ('left', 'right'):
                for joint, angle in (('hip_pitch', -0.35), ('knee', 0.7), ('ankle', -0.35)):
                    self.d.qpos[m.jnt_qposadr[m.joint(f'{side}_{joint}').id]] = angle
                self.d.qpos[m.jnt_qposadr[m.joint(f'{side}_elbow').id]] = 0.6
        self.home = self.d.qpos.copy()
        mujoco.mj_forward(m, self.d)
        self.hands = [m.body(b).id for b in c['hand']]
        self.feet = [m.body(b).id for b in c['foot']]
        self.grips = [grip_point(m, b, a) for b, a in zip(self.hands, c['axis'])]
        self.foot_rot = [self.d.xmat[b].reshape(3, 3).copy() for b in self.feet]
        sole = min((geom_verts(m, g) @ self.d.xmat[m.geom_bodyid[g]].reshape(3, 3).T + self.d.xpos[m.geom_bodyid[g]])[:, 2].min()
                   for g in visual_geoms(m) if m.geom_bodyid[g] in self.feet)
        self.foot_pos = [np.array([0, self.d.xpos[b][1], self.d.xpos[b][2] - sole]) for b in self.feet]
        self.base_z = self.home[2] - sole
        self.lift = c['lift']
        # How far the platform moves: forward, sideways, up.
        self.p_lo, self.p_hi = np.array([-0.02, -0.5, 0.05]), np.array([0.2, 0.5, 0.62 if self.lift > 0.1 else 0.22])
        nv = m.nv
        self.lo, self.hi = np.full(m.nq, -np.inf), np.full(m.nq, np.inf)
        for j in range(1, m.njnt):
            if m.jnt_limited[j]:
                self.lo[m.jnt_qposadr[j]], self.hi[m.jnt_qposadr[j]] = m.jnt_range[j]
        self.neck = m.jnt_qposadr[m.joint(c['neck']).id] if c['neck'] else None
        self.home[:3] = [-c['z'], 0, self.base_z + self.lift]
        self.weight = np.full(nv, 0.05)
        self.weight[:3] = 0
        self.weight[3:6] = [0.4, 0.16, 0.25]  # stay upright; leaning forward is cheapest
        for j in range(1, m.njnt):
            n = m.joint(j).name.lower()
            if 'waist' in n or 'torso' in n:
                self.weight[m.jnt_dofadr[j]] = 0.09 if 'roll' not in n else 0.3
            if 'head' in n or 'neck' in n:
                self.weight[m.jnt_dofadr[j]] = 1

    def solve(self, target, start, platform, two, tries=140):
        m, d, nv = self.m, self.d, self.m.nv
        rail = 3
        q, p = start.copy(), platform.copy()
        # Begin with the platform already moved most of the way over.
        x = to_mj(target[0:3])[1] if not two else (to_mj(target[0:3])[1] + to_mj(target[3:6])[1]) / 2
        side = np.clip(x * 0.8 + (0 if two else 0.1), -0.42, 0.42) - p[1]
        p[1] += side
        q[1] += side
        goal = [to_mj(target[0:3]), to_mj(target[3:6])]
        importance = [20.0, 20.0 if two else 0.7]
        jp, jr = np.zeros((3, nv)), np.zeros((3, nv))
        for it in range(tries):
            d.qpos[:] = q
            mujoco.mj_kinematics(m, d)
            mujoco.mj_comPos(m, d)
            rows, res = [], []
            miss = []
            for s in range(2):
                b = self.hands[s]
                R = d.xmat[b].reshape(3, 3)
                x = d.xpos[b] + R @ self.grips[s]
                mujoco.mj_jac(m, d, jp, jr, x, b)
                e = goal[s] - x
                miss.append(np.linalg.norm(e))
                n = np.linalg.norm(e)
                if n > 0.12:
                    e = e * 0.12 / n
                rows.append(np.hstack([jp * importance[s], np.zeros((3, rail))]))
                res.append(e * importance[s])
                # Point the hand partly forward and partly down, more firmly if the robot has wrists.
                a = R @ np.array(self.cfg['axis'][s], float)
                want = np.array([0.72, 0, -0.69])
                w = 0.35 if self.cfg['wrist'] else 0.05
                rows.append(np.hstack([jr * w, np.zeros((3, rail))]))
                res.append(np.cross(a, want) * w)
            for s in range(2):
                b = self.feet[s]
                mujoco.mj_jac(m, d, jp, jr, d.xpos[b], b)
                at = self.foot_pos[s] + np.array([-self.cfg['z'], 0, 0])
                at = at + p
                rows.append(np.hstack([jp, -np.eye(3)]) * 60)
                res.append(np.clip(at - d.xpos[b], -0.12, 0.12) * 60)
                E = self.foot_rot[s] @ d.xmat[b].reshape(3, 3).T
                rows.append(np.hstack([jr * 6, np.zeros((3, rail))]))
                res.append(0.5 * np.array([E[2, 1] - E[1, 2], E[0, 2] - E[2, 0], E[1, 0] - E[0, 1]]) * 6)
            # Stay near the relaxed pose.
            back = np.zeros(nv)
            mujoco.mj_differentiatePos(m, back, 1, q, self.home)
            rows.append(np.hstack([np.diag(self.weight), np.zeros((nv, rail))]))
            res.append(back * self.weight)
            rows.append(np.hstack([np.zeros((3, nv)), np.eye(3) * [2, 0.2, 0.4]]))
            res.append((np.array([0, 0, self.lift]) - p) * [2, 0.2, 0.4])
            J, r = np.vstack(rows), np.concatenate(res)
            A, g = J.T @ J + 0.02 * np.eye(nv + rail), J.T @ r
            # Joints pressing against a limit are held still, so the others make up for them.
            now = np.concatenate([q[7:], p])
            low = np.concatenate([self.lo[7:], self.p_lo])
            high = np.concatenate([self.hi[7:], self.p_hi])
            free = np.ones(nv + rail, bool)
            for _ in range(6):
                step = np.zeros(nv + rail)
                step[free] = np.linalg.solve(A[np.ix_(free, free)], g[free])
                stuck = np.zeros(nv + rail, bool)
                stuck[6:] = ((now <= low + 1e-6) & (step[6:] < 0)) | ((now >= high - 1e-6) & (step[6:] > 0))
                if not (stuck & free).any():
                    break
                free &= ~stuck
            step *= min(1, 0.35 / (np.abs(step).max() + 1e-9))
            mujoco.mj_integratePos(m, q, step[:nv], 1)
            q[7:] = np.clip(q[7:], self.lo[7:], self.hi[7:])
            p = np.clip(p + step[nv:], self.p_lo, self.p_hi)
            if np.abs(step).max() < 4e-4:
                break
        slip = 0
        d.qpos[:] = q
        mujoco.mj_kinematics(m, d)
        for s in range(2):
            at = self.foot_pos[s] + np.array([-self.cfg['z'], 0, 0]) + p
            slip = max(slip, np.linalg.norm(at - d.xpos[self.feet[s]]))
        return q, p, miss, slip


def solve_part(args):
    """Solves poses lo to hi for one robot. Parts do not depend on each other."""
    menagerie, name, data, lo, hi = args
    s = Solver(menagerie, name)
    rest = np.array([0, 0, s.lift])
    ready, ready_p, _, _ = s.solve(np.array([0.22, 1.05, 0.38, -0.24, 1.03, 0.4]), s.home, rest, True, 400)
    table, report, last = [], [], []
    for k in data['poses'][lo:hi]:
        two = k['both'] or k['phase'] in ('return', 'drop')
        best = None
        for start, at in ((ready, ready_p), *last, (s.home, rest)):
            got = s.solve(np.array(k['target']), start, at, two)
            bad = max(got[2][0], got[2][1] if two else 0) + 3 * got[3]
            if best is None or bad < best[0]:
                best = (bad, got)
            if best[0] < 0.02:
                break
        q, p, miss, slip = best[1]
        if best[0] < 0.03:
            last = [(q, p)]
        if s.neck is not None:
            q[s.neck] = np.clip(k['target'][10] + 0.15, s.lo[s.neck], s.hi[s.neck])
        if q[3] < 0:
            q[3:7] *= -1
        table.append(np.concatenate([q, p]))
        report.append((miss[0], miss[1] if two else 0, slip, data['tasks'][k['task']] + ' ' + k['phase']))
    return table, report


def run(args):
    menagerie, name, table, report, out = args
    s = Solver(menagerie, name)
    m = s.m
    table = np.array(table)
    np.round(table * 8000).astype('<i2').tofile(f'{out}/{name}.pose')
    bodies = []
    raw_v, raw_f, parts = [], [], []
    nv = nf = 0
    for b in range(1, m.nbody):
        j = m.body_jntadr[b]
        hinge = j >= 0 and m.jnt_type[j] == mujoco.mjtJoint.mjJNT_HINGE
        bodies.append(dict(name=m.body(b).name, parent=int(m.body_parentid[b]) - 1, pos=m.body_pos[b].round(5).tolist(), quat=m.body_quat[b].round(6).tolist(),
                           joint=int(m.jnt_qposadr[j]) if hinge else -1, axis=m.jnt_axis[j].round(5).tolist() if hinge else None))
        if hinge:
            assert np.allclose(m.jnt_pos[j], 0), 'joint not at the body origin'
    for g in visual_geoms(m):
        d = m.geom_dataid[g]
        v = geom_verts(m, g)
        f = m.mesh_face[m.mesh_faceadr[d]:m.mesh_faceadr[d] + m.mesh_facenum[d]]
        c = m.geom_rgba[g] if m.geom_matid[g] < 0 else m.mat_rgba[m.geom_matid[g]]
        parts.append(dict(link=int(m.geom_bodyid[g]) - 1, v=[nv, len(v)], f=[nf, len(f)], color=c[:3].round(3).tolist()))
        raw_v.append(v); raw_f.append(f); nv += len(v); nf += len(f)
    np.concatenate(raw_v).astype('<f4').tofile(f'{out}/{name}.verts')
    np.concatenate(raw_f).astype('<u4').tofile(f'{out}/{name}.faces')
    json.dump(dict(name=name, nq=int(m.nq), columns=int(table.shape[1]), lift=s.lift, footZ=s.cfg['z'], links=bodies, parts=parts,
                   hands=[dict(link=int(b) - 1, grip=g.round(4).tolist()) for b, g in zip(s.hands, s.grips)],
                   feet=[int(b) - 1 for b in s.feet]), open(f'{out}/{name}.json', 'w'))
    worst = np.array([[r[0], r[1], r[2]] for r in report])
    bad = {}
    for r in report:
        if max(r[0], r[1]) > 0.02:
            bad.setdefault(r[3], []).append(max(r[0], r[1]))
    lines = [f'{name}: {len(table)} poses, hand miss mean {worst[:, :2].max(1).mean() * 1000:.1f} mm, worst {worst[:, :2].max() * 1000:.0f} mm, foot slip worst {worst[:, 2].max() * 1000:.0f} mm']
    lines += [f'   {k}: {len(v)} over 20 mm, worst {max(v) * 1000:.0f} mm' for k, v in sorted(bad.items())]
    slips = {}
    for r in report:
        if r[2] > 0.03:
            slips.setdefault(r[3], []).append(r[2])
    lines += [f'   foot out of place, {k}: {len(v)}, worst {max(v) * 1000:.0f} mm' for k, v in slips.items()]
    lines.append(f'   platform side {table[:, -2].min():.2f}..{table[:, -2].max():.2f}, height {table[:, -1].min():.2f}..{table[:, -1].max():.2f}')
    return '\n'.join(lines)


if __name__ == '__main__':
    menagerie, poses, out, *names = sys.argv[1:]
    os.makedirs(out, exist_ok=True)
    data = json.load(open(poses))
    names = names or list(ROBOTS)
    n, parts = len(data['poses']), 3
    cuts = [n * i // parts for i in range(parts + 1)]
    with mp.Pool(min(12, mp.cpu_count())) as pool:
        jobs = {name: [pool.apply_async(solve_part, ((menagerie, name, data, a, b),)) for a, b in zip(cuts, cuts[1:])] for name in names}
        exports = []
        for name, waiting in jobs.items():
            done = [w.get() for w in waiting]
            exports.append(pool.apply_async(run, ((menagerie, name, sum((d[0] for d in done), []), sum((d[1] for d in done), []), out),)))
        for e in exports:
            print(e.get(), flush=True)
