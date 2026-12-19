"""Parametric models of parked family cars in local metres, +Y up and +Z forward."""

from collections import defaultdict
from dataclasses import dataclass
from math import pi

import numpy as np
from embreex import rtcore_scene
from embreex.mesh_construction import TriangleMesh
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.spatial.transform import Rotation


def vec(x, y, z):
    return np.stack(np.broadcast_arrays(x, y, z), -1)


def unit(v):
    return v / np.maximum(1e-13, np.linalg.norm(v, axis=-1, keepdims=True))


def mat(axis, r):
    return Rotation.from_euler(axis.lower(), r).as_matrix()


def lin(a=0, b=1, n=6):
    return np.linspace(a, b, n + 1)


def mix(a, b, t):
    return a + (b - a) * t


def power(x, n):
    return np.sign(x) * abs(x) ** n


def mesh_faces(w, h):
    i = np.arange(w * h).reshape(h, w)[:-1, :-1].ravel()[:, None]
    return (i + np.array([0, 1, w + 1, 0, w + 1, w])).reshape(-1, 3)


def grid(a, b):
    return np.meshgrid(a, b)


def srgb(hex):
    c = np.array(list(bytes.fromhex(hex))) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def clean(p):
    return p[np.r_[True, np.linalg.norm(np.diff(p, axis=0), axis=1) > 1.0e-7]]


def circle(n):
    a = lin(0, 2 * pi, n)
    return np.cos(a), np.sin(a)


X, Y, Z = np.eye(3)
I = np.eye(3)


class Model:
    def __init__(self, close):
        self.parts = defaultdict(list)
        self.close = close

    def q(self, x, y):
        return x if self.close else y

    def insert(self, material, p, n, f, shade=1):
        if isinstance(material, str):
            material = (material, "ffffff")
        c = srgb(material[1])
        color = (np.broadcast_to(shade, p.shape[:-1])[..., None] * c).reshape((-1, 3))
        v = p.reshape((-1, 3))
        n = n.reshape((-1, 3))
        assert np.isfinite(v).all()
        self.parts[material[0]].append((v, n, f, color))

    def surface(self, material, p, facing=None, shade=1, n=None):
        h, w, _ = p.shape
        f = mesh_faces(w, h)
        dv, du = np.gradient(p, axis=(0, 1))
        normals = unit(np.cross(du, dv))
        if facing is not None and (normals * np.array(facing)).sum() < 0:
            f = f[:, ::-1]
            normals *= -1
        if n is not None:
            normals = n
        self.insert(material, p, normals, f, shade)
        return p

    def ellipse(self, kind, c, r, rotation=I, segments=12, rings=7, sharp=1, shade=1):
        if not self.close:
            segments = 8
            rings = 5
        u, v = grid(lin(0, 2 * pi, segments), lin(-pi / 2, pi / 2, rings))
        n = vec(np.cos(v) * np.cos(u), np.sin(v), np.cos(v) * np.sin(u))
        p = (power(n, sharp) * r) @ rotation.T + c
        norm = unit((power(n, 2 - sharp) / r) @ rotation.T)
        self.surface(kind, p, norm, shade, n=norm)

    def tube(self, kind, path, r, sides=5, shade=1):
        if not self.close:
            sides = 3 if r < 0.018 else 4
            if len(path) > 9 and r < 0.009:
                path = np.asarray(path)[np.unique(np.r_[np.arange(0, len(path), 2), len(path) - 1])]
        path = clean(np.asarray(path, float))
        if len(path) < 2:
            return
        dirs = unit(np.gradient(path, axis=0))
        t = unit(np.cross(dirs[0], I[np.argmin(abs(dirs[0]))]))
        axis = []
        for v in dirs:
            cross = t - v * v.dot(t)
            if np.linalg.norm(cross) < 0.001:
                cross = np.cross(v, I[np.argmin(abs(v))])
            t = unit(cross)
            axis.append(t)
        a, b = circle(sides)
        n = np.array(axis)[:, None] * a[:, None] + np.cross(dirs, axis)[:, None] * b[:, None]
        self.surface(kind, path[:, None] + n * r, n, shade, n=n)

    def box(self, kind, center, dims, r=0, rot=I, shade=1):
        dims = np.asarray(dims) * 0.5
        r = min(r, min(dims) * 0.984)
        for d in range(3):
            for s in [-1, 1]:
                u = (d + 1) % 3
                v = (d + 2) % 3

                def a(k):
                    return np.array([-k, -k + r, k - r, k]) if r > 0.0001 else np.array([-k, k])

                x, y = grid(a(dims[u]) * s, a(dims[v]))
                p = np.zeros(x.shape + (3,))
                p[..., d] = s * dims[d]
                p[..., u] = x
                p[..., v] = y
                if r > 0.0001:
                    mid = np.clip(p, -dims + r, dims - r)
                    n = unit(p - mid)
                    p = mid + n * r
                else:
                    n = np.broadcast_to(I[d] * s, p.shape)
                self.surface(kind, p @ rot.T + center, n @ rot.T, shade, n=n @ rot.T)

    def bake(self, steps):
        # Characteristic contact darkening in intakes, arches, rims and seams.
        packed = {}
        for key, items in self.parts.items():
            vs, ns, fs, cs = zip(*items)
            ids = np.cumsum([0] + [len(a) for a in vs[:-1]])
            v = np.concatenate(vs)
            n = np.concatenate(ns)
            c = np.concatenate(cs)
            f = np.concatenate([a + i for a, i in zip(fs, ids)])
            a, b, d = v[f].transpose(1, 0, 2)
            keep = np.linalg.norm(np.cross(b - a, d - a), axis=1) > 1.0e-10
            packed[key] = (v, n, f[keep], c)
        if not steps:
            return packed
        scene = rtcore_scene.EmbreeScene()
        solids = np.concatenate(
            [
                v[f]
                for k, (v, n, f, c) in packed.items()
                if k not in ["Glass", "Cover", "Lens", "Shine"]
            ]
        )
        _geometry = TriangleMesh(scene, np.ascontiguousarray(solids, dtype="f"))
        rng = np.random.default_rng(102)
        for key, (v, n, f, c) in packed.items():
            if key in ["Glass", "Cover", "Lens", "Shine"]:
                continue
            p = (v + n * 0.00118).astype("f")
            n = n.astype("f")
            axis = I[np.argmin(abs(n), axis=1)].astype("f")
            tangent = unit(np.cross(n, axis))
            bitangent = unit(np.cross(n, tangent))
            t = rng.random((len(p), 1), dtype="f") * 6.283
            score = np.zeros(len(p), "f")
            for step in range(steps):
                s = (step + 0.45) / steps
                a = t + 2.399963 * step
                vec = (tangent * np.cos(a) + bitangent * np.sin(a)) * np.sqrt(s) + n * np.sqrt(
                    1 - s
                )
                ds = scene.run(
                    p,
                    np.ascontiguousarray(vec, dtype="f"),
                    np.full(len(p), 0.92, "f"),
                    output=1,
                )["tfar"]
                score += (
                    0.86 * np.maximum(0.0, 1.0 - ds / 0.21) ** 1.5
                    + 0.38 * np.maximum(0.0, 1.0 - ds / 0.92) ** 1.55
                )
            visibility = np.clip(1.0 - score / steps, 0.195, 1)
            # A small amount of vertex diffusion avoids isolated specks on painted panels.
            if key == "Paint":
                count = np.bincount(f.ravel(), minlength=len(p))
                totals = np.bincount(
                    f.ravel(),
                    np.roll(visibility[f], 1, axis=1).ravel(),
                    minlength=len(p),
                )
                visibility = np.clip(
                    0.51 * visibility + 0.49 * totals / np.maximum(1, count), 0.31, 1
                )
            c *= visibility[:, None]
        return packed


@dataclass(frozen=True)
class Profile:
    slug: str
    width: float
    length: float
    height: float
    axleBack: float
    axleFront: float
    radius: float
    lower: float
    belt: float
    nose: float
    rear: float
    cowl: float
    roofA: float
    roofB: float
    boot: float
    roofWidth: float
    frontSweep: float
    rearSweep: float
    roofRail: bool = False


CONFIG = [
    Profile(
        "tourer",
        0.927,
        2.335,
        1.642,
        -1.435,
        1.363,
        0.361,
        0.184,
        1.017,
        0.861,
        1.073,
        1.047,
        0.338,
        -1.427,
        -2.022,
        0.656,
        0.36,
        0.237,
        True,
    ),
    Profile(
        "saloon",
        0.920,
        2.415,
        1.466,
        -1.40,
        1.515,
        0.335,
        0.149,
        0.906,
        0.744,
        0.994,
        0.959,
        0.055,
        -0.897,
        -1.867,
        0.611,
        0.422,
        0.285,
    ),
    Profile(
        "ev",
        0.925,
        2.245,
        1.526,
        -1.363,
        1.427,
        0.344,
        0.161,
        0.937,
        0.769,
        1.019,
        1.207,
        0.258,
        -1.195,
        -1.958,
        0.636,
        0.349,
        0.256,
    ),
    Profile(
        "fastback",
        0.927,
        2.39,
        1.586,
        -1.401,
        1.414,
        0.355,
        0.179,
        0.941,
        0.802,
        1.058,
        1.122,
        0.231,
        -0.938,
        -2.065,
        0.642,
        0.397,
        0.275,
    ),
    Profile(
        "executive",
        0.925,
        2.44,
        1.453,
        -1.36,
        1.513,
        0.334,
        0.153,
        0.913,
        0.756,
        0.998,
        0.954,
        0.078,
        -0.996,
        -1.937,
        0.605,
        0.367,
        0.284,
    ),
]
PAINT = "Paint"
GAP = ("Matte", "171b20")
POLYMER = ("Matte", "26292b")
INK = ("Matte", "07090b")
TYRE = ("Rubber", "37393c")
NICKEL = ("Metal", "c9ced2")
STEEL = ("Metal", "8a9297")
BLACKCHROME = ("Metal", "363c40")
RED = ("Optic", "8e1018")
REDLIGHT = ("Shine", "bc2731")
DRL = ("Shine", "ccd4d6")
LENS = ("Lens", "95a5ae")
WINDOW = "Glass"
TINT = ("Optic", "151d21")


class Coachwork(Model):
    def __init__(self, cfg, close=True):
        super().__init__(close)
        self.p = cfg
        self.suv = cfg.slug == "tourer"
        self.ev = cfg.slug == "ev"
        self.fast = cfg.slug == "fastback"
        self.formal = cfg.slug == "executive"
        self.front = cfg.length - cfg.frontSweep
        self.back = -cfg.length + cfg.rearSweep
        self.archR = cfg.radius + (0.045 if self.suv else 0.037)
        self.axles = [cfg.axleBack, cfg.axleFront]
        self.belt = CubicSpline(
            [self.back, cfg.boot, -0.87, 0.18, cfg.cowl, self.front],
            [
                cfg.rear,
                cfg.rear + 0.012,
                cfg.belt + 0.026,
                cfg.belt,
                cfg.belt - 0.009,
                cfg.nose,
            ],
            bc_type=((1, 0.12), (1, -0.265)),
        )
        self.relief = PchipInterpolator(
            [
                0,
                0.041,
                0.12,
                0.21,
                0.27,
                0.34,
                0.492,
                0.69,
                0.765,
                0.794,
                0.81,
                0.849,
                0.908,
                0.946,
                0.97,
                0.987,
                0.997,
                1,
            ],
            [
                -0.102,
                -0.066,
                -0.04,
                -0.038,
                -0.043,
                -0.043,
                -0.036,
                -0.021,
                -0.017,
                -0.014,
                -0.006,
                -0.009,
                -0.013,
                -0.024,
                -0.039,
                -0.054,
                -0.073,
                -0.087,
            ],
        )
        self.sideSamples = self.q(36, 14)
        self.ribs = (
            np.array(
                [
                    0,
                    0.041,
                    0.072,
                    0.113,
                    0.185,
                    0.237,
                    0.322,
                    0.353,
                    0.399,
                    0.479,
                    0.548,
                    0.68,
                    0.727,
                    0.778,
                    0.793,
                    0.809,
                    0.846,
                    0.883,
                    0.915,
                    0.943,
                    0.968,
                    0.979,
                    0.992,
                    0.997,
                    1,
                ]
            )
            if close
            else np.array(
                [
                    0,
                    0.06,
                    0.17,
                    0.329,
                    0.398,
                    0.483,
                    0.557,
                    0.731,
                    0.81,
                    0.873,
                    0.944,
                    0.979,
                    0.994,
                    1,
                ]
            )
        )

    def sideX(self, z, y):
        p = self.p
        t = np.clip((y - p.lower) / (self.belt(z) - p.lower), 0.0, 1.0)
        flare = np.zeros_like(t)
        for axle in self.axles:
            d = np.hypot(axle - z, np.maximum(0.0, y - p.radius))
            flare += np.exp(-(((d - self.archR) / 0.169) ** 2)) * 0.025
        roll = 0.017 * (z / self.front) ** 4
        return (
            p.width
            + self.relief(t)
            + flare * (0.5 + 0.5 * np.cos(np.clip((t - 0.61) / 0.342, 0, 1) * pi))
            - roll
        )

    def skin(self, s, z, y, off=0):
        return vec((self.sideX(z, y) + off) * s, y, z)

    def sideN(self, s, z, y):
        e = 0.00008
        dv = (self.sideX(z, y + e) - self.sideX(z, y - e)) / (2 * e)
        du = (self.sideX(z + e, y) - self.sideX(z - e, y)) / (2 * e)
        n = unit(vec(s, -dv, -du))
        at = abs(y - self.belt(z)) < 1.0e-5
        if np.any(at):
            db = (self.belt(z + e) - self.belt(z - e)) / (2 * e)
            n = np.where(at[..., None], unit(vec(s * 0.083, 1.0, -db)), n)
        return n

    def sides(self, s):
        p = self.p
        a = self.archR
        arch = [(z - a, z + a) for z in self.axles]
        # Cut wheel openings out of both side sheets. No side panel spans a tire.
        segs = [
            (self.back, arch[0][0]),
            (arch[0][1], arch[1][0]),
            (arch[1][1], self.front),
        ]
        heights = self.ribs
        infill = self.q(17, 7)
        for start, stop in segs:
            u = lin(start, stop, max(4, int((stop - start) * infill)))
            z, v = grid(u, heights)
            y = mix(p.lower, self.belt(z), v)
            q = self.skin(s, z, y)
            self.surface(PAINT, q, [s, 0, 0], n=self.sideN(s, z, y))
        for axle in self.axles:
            a0 = lin(-pi / 2, pi / 2, self.sideSamples)
            zz = axle + a * np.sin(a0)
            yy = p.radius + a * np.cos(a0)
            # Compress along the opening with explicit shoulder samples.
            z, v = grid(zz, heights)
            y = np.maximum(yy, mix(p.lower, self.belt(z), v))
            self.surface(PAINT, self.skin(s, z, y), [s, 0, 0], n=self.sideN(s, z, y))

            def arc(radius, axle=axle, a0=a0):
                lower = lin(p.lower, p.radius, self.q(6, 2))[:-1]
                z = np.r_[
                    axle - radius + lower * 0,
                    axle + radius * np.sin(a0),
                    axle + radius + lower * 0,
                ]
                y = np.r_[lower, p.radius + radius * np.cos(a0), lower[::-1]]
                return z, y

            z, y = arc(a)
            e = self.skin(s, z, y)
            liner = self.skin(s, z, y)
            liner[:, 0] = s * (p.width - 0.344)
            self.surface(INK, np.stack([e, liner]), [0, -1, 0])
            self.surface(INK, np.stack([liner, liner * [1, 0, 1] + [0, 0.147, 0]]), [s, 0, 0])
            lip = []
            for extra, off in (
                [
                    (-0.009, -0.015),
                    (-0.005, 0.005),
                    (0.002, 0.012),
                    (0.017, 0.014),
                    (0.034, 0.006),
                    (0.037, 0.001),
                ]
                if self.close
                else [(-0.009, -0.015), (0.004, 0.014), (0.037, 0.005)]
            ):
                z, y = arc(a + extra)
                lip.append(self.skin(s, z, y, off))
            self.surface(POLYMER if self.suv or self.ev else PAINT, np.stack(lip), [s, 0, 0])
            if self.close:
                self.tube(GAP, lip[-1], 0.0025, 4)
        # Provide an opaque backing anywhere a paint seam meets the arch.
        z = lin(self.back, self.front, 20)
        skin = self.skin(s, z, self.belt(z) - 0.044, -0.172)
        self.surface(INK, np.stack([skin, skin * [1, 0, 1] + [0, 0.199, 0]]), [s, 0, 0])
        # Gentle sill extrusion with the shadowed ABS return underneath.
        lo, hi = self.axles[0] + a + 0.004, self.axles[1] - a - 0.004
        z = lin(lo, hi, self.q(19, 8))
        tracks = []
        for y, off in [
            (0.102, 0.003),
            (0.076, 0.012),
            (0.062, 0.021),
            (0.026, 0.046),
            (0.006, 0.054),
            (-0.007, 0.031),
        ]:
            tracks.append(self.skin(s, z, p.lower + max(0, y), off) + [0, min(0, y), 0])
        self.surface(POLYMER if self.suv or self.ev else PAINT, np.stack(tracks), [s, 0, 0])
        self.tube(NICKEL if self.suv else BLACKCHROME, tracks[2] + [0.004 * s, 0, 0], 0.006, 5)

    def crown(self, t, v):
        p = self.p
        rz = mix(p.boot, p.roofB, v) - 0.033 * np.sin(v * pi)
        fz = mix(p.cowl, p.roofA, v) - 0.058 * np.sin(v * pi)
        z = mix(rz, fz, t)
        base = self.belt(z)
        h = p.height - 0.042 - 0.046 * (2 * t - 1) ** 2
        y = mix(base, h, v) + 0.017 * np.sin(pi * v)
        x0 = self.sideX(z, base)
        x1 = p.roofWidth - 0.038 * (2 * t - 1) ** 2
        x = mix(x0, x1, v) + 0.028 * np.sin(pi * v)
        return vec(x, y, z)

    def wind(self, d, x, v):
        w = self.crown(1 if d == 1 else 0, v)
        step = mix(0.201 if d == 1 else 0.115, 0.089, v)
        z = w[..., 2] + d * (1 - x * x) * step
        y = w[..., 1] + (1 - x * x) * mix(0.035, 0.062, v)
        return vec(w[..., 0] * x, y, z)

    def roof(self, x, t):
        rear = self.wind(-1, x, 1.0)
        front = self.wind(1, x, 1.0)
        w = self.crown(t, 1.0)
        z = mix(rear[..., 2], front[..., 2], t)
        y = w[..., 1] + (1 - x * x) * 0.042 + 0.02 * (1 - x * x) * (2 * t - 1) ** 2
        return vec(w[..., 0] * x, y, z)

    def nose(self, d, u, y):
        p = self.p
        corner = self.front if d > 0 else self.back
        span = p.frontSweep if d > 0 else p.rearSweep
        roll = np.maximum(0, 1.0 - np.abs(u) ** (4.36 if self.suv else 3.51)) ** 0.488
        t = (y - p.lower) / (self.belt(corner) - p.lower)
        # Rolled edges over bumper and valance with a double break below the grille.
        zprofile = PchipInterpolator(
            [
                0,
                0.062,
                0.104,
                0.296,
                0.354,
                0.398,
                0.481,
                0.544,
                0.697,
                0.879,
                0.941,
                0.967,
                0.988,
                1,
            ],
            [
                -0.058,
                -0.011,
                -0.023,
                -0.004,
                0.0,
                -0.005,
                -0.039,
                -0.035,
                -0.021,
                -0.045,
                -0.051,
                -0.057,
                -0.063,
                -0.094,
            ]
            if d > 0
            else [
                -0.064,
                -0.035,
                -0.051,
                -0.051,
                -0.008,
                -0.001,
                -0.006,
                -0.022,
                -0.055,
                -0.048,
                -0.041,
                -0.055,
                -0.077,
                -0.113,
            ],
        )
        recessed = (
            -0.017
            * np.exp(-(((abs(u) - 0.686) / 0.121) ** 2))
            * np.exp(-(((t - 0.384) / 0.23) ** 2))
        )
        z = corner + d * (span + zprofile(t) + recessed) * roll
        return vec(u * self.sideX(corner, y), y, z)

    def face(self, d, u, t, depth=0):
        corner = self.front if d == 1 else self.back
        y = mix(self.p.lower, self.belt(corner), t)
        pos = self.nose(d, u, y)
        pos[..., 1] += 0.023 * np.minimum(1, np.maximum(0, t)) ** 8 * (1 - u * u)
        return pos + [0, 0, d * depth]

    def bonnet(self, d, x, t):
        p = self.p
        start = p.cowl if d == 1 else p.boot
        end = self.front if d == 1 else self.back
        z = mix(start, end, t)
        base = self.belt(z)
        fw = self.wind(d, x, 0.0)
        lip = self.face(d, x, 1.0)
        zz = mix(fw[..., 2], lip[..., 2], t)
        y = base + (1 - x * x) * mix(0.035, 0.023, t)
        crease = 0.566 + (1.0 - t) * 0.148
        sculpt = 0.014 * np.exp(-(((np.abs(x) - crease) / 0.066) ** 2)) - 0.008 * np.exp(
            -(((np.abs(x) - 0.84) / 0.079) ** 2)
        )
        y += sculpt * np.sin(t * pi) ** 0.81 * (1 if d > 0 else 0.22)
        return vec(self.sideX(z, base) * x, y, zz)

    def ends(self, d):
        faceAt = lambda u, t, dz=0: self.face(d, u, t, dz)
        bias = np.array([0, 0, d])
        height = self.ribs
        us = np.sin(lin(-pi / 2, pi / 2, self.q(60, 25)))
        u, v = grid(us, height)
        cap = faceAt(u, v)
        normals = unit(np.cross(np.gradient(cap, axis=1), np.gradient(cap, axis=0))) * d
        for i, s in [(0, -1), (-1, 1)]:
            normals[:, i] = self.sideN(s, self.front if d > 0 else self.back, cap[:, i, 1])
        self.surface(PAINT, cap, bias, n=normals)
        self.surface(INK, np.stack((cap[0], cap[0] - bias * 0.14 + [0, -0.029, 0])), [0, -1, 0])
        # Thin, wrapped front or back splitter.
        lip = []
        for level, offset in [
            (0.084, 0.006),
            (0.061, 0.023),
            (0.043, 0.03),
            (0.014, 0.023),
            (0.005, -0.003),
        ]:
            lip.append(
                faceAt(us, np.full_like(us, level), 0) + vec(0.0, -0.01, offset * d * (1.0 - us**8))
            )
        self.surface(POLYMER, np.stack(lip), bias)
        if self.close:
            for s in [-1, 1]:
                u = s * np.linspace(0.91, 0.99, 11)
                y = 0.143 + 0.055 * np.linspace(0, 1, 11)
                self.tube(
                    ("Optic", "a14e17") if d == 1 else RED,
                    self.face(d, u, y, 0.008),
                    0.0067,
                    4,
                )
        self.tube(NICKEL if self.suv else BLACKCHROME, lip[1], 0.006, 5)
        if self.p.slug == "tourer" and d < 0:
            samples = 4
        else:
            samples = self.q(14, 7)
        u, v = grid(us, lin(0.0, 1.0, samples))
        bonnet = self.bonnet(d, u, v)
        self.surface(PAINT, bonnet, [0, 1, 0])
        # Match the hood and boot crease line across both flanks.
        self.tube(GAP, self.face(d, us, 0.956, 0.003), 0.0025, 5)
        for s in [-1, 1]:
            t = lin(0, 1, samples)
            x0 = 0.91 if d > 0 else 0.793
            xEnd = 0.958 if d > 0 else 0.756
            path = self.bonnet(d, s * mix(x0, xEnd, t), t) + [0, 0.0018, 0]
            corner = faceAt(xEnd * s, np.array([0.987, 0.966, 0.954]), 0.004)
            self.tube(GAP, np.concatenate((path, corner)), 0.0025, 5)
            if d < 0:
                z = lin(0.968, 0.395, self.q(14, 7))
                self.tube(GAP, faceAt(xEnd * s, z, 0.0036), 0.0028, 5)
        self.glaze(d)

    def glaze(self, d):
        # Roof, cowl and painted A/C pillars are tangent to the windshield patch.
        X = lin(-1.0, 1.0, self.q(26, 12))
        y = lin(0.0, 1.0, self.q(12, 7))
        side = np.array([0, 0.466, d])
        trim = 0.923 if d > 0 else 0.884
        a, b = (0.038, 0.926) if d > 0 else (0.133, 0.87)

        def panel(x, y, mat, shade=1):
            q = self.wind(d, *grid(x, y))
            self.surface(mat, q, side, shade)
            if self.close and mat == PAINT:
                self.surface(GAP, q - 0.006 * side, -side, shade)
            return q

        fill = WINDOW if self.close else TINT
        panel(trim * X, a + (b - a) * y, fill)
        for q in [lin(-1, -trim, 3), lin(trim, 1, 3)]:
            panel(q, y, PAINT)
        for x1, x2 in [(0.0, a), (b, 1.0)]:
            panel(trim * X, lin(x1, x2, 3), PAINT)
        # Bonded glass frit on all four edges.
        for sign in [-1, 1]:
            self.tube(GAP, self.wind(d, sign * trim, y), 0.016, 6)
            self.tube(GAP, self.wind(d, sign * 0.995, y), 0.004, 4)
        for v in (a, b):
            self.tube(GAP, self.wind(d, X * trim, v), 0.012, 6)
        if self.close and d < 0 and (self.suv or self.fast or self.ev):
            # Liftgate spoiler, centre brake light and rear wiper.
            t = lin(-0.89, 0.89, 20)
            edge = self.wind(d, t, 0.966)
            q = np.stack(
                [
                    edge + [0, -0.016, 0],
                    edge + [0, -0.012, -0.104],
                    edge + [0, 0.021, -0.143],
                    edge + [0, 0.033, 0],
                ]
            )
            self.surface(PAINT, q, [0, 0, -1])
            self.tube(("Optic", "71151c"), edge[5:-5] + [0, 0.007, -0.137], 0.011, 5)
            axis = self.wind(d, np.linspace(-0.525, 0.21, 13), 0.259) + [
                0,
                0.008,
                -0.016,
            ]
            self.tube(GAP, axis, 0.012, 5)
            self.tube(POLYMER, [self.wind(d, 0.164, 0.176) + [0, 0, -0.023], axis[8]], 0.014)
            c = self.wind(d, 0.164, 0.174) + [0, 0, -0.017]
            self.ellipse(GAP, c, [0.035, 0.025, 0.023], I, 8, 5)
        if d > 0:
            self.tube(BLACKCHROME, self.wind(d, X, 0.0), 0.009, 6)
            if self.close:
                for s in [-1, 1]:
                    u = lin(-0.329, 0.329, 8)
                    x = u + 0.393 * s
                    v = 0.106 + 0.044 * u - 0.35 * np.square(u)
                    q = self.wind(d, x, v) + [0, 0.0095, 0.011]
                    self.tube(GAP, q, 0.0063, 6)
                    self.tube(INK, q - [0, 0.004, 0.008], 0.004, 4)
                    self.ellipse(BLACKCHROME, q[4], [0.026, 0.01, 0.009], I, 8, 4)
                    self.tube(
                        INK,
                        np.stack([self.wind(d, 0.57 * s, 0.046), q[4] + [0, 0.006, 0.006]]),
                        0.007,
                        6,
                    )
                self.box(
                    INK,
                    [0, self.p.height - 0.156, self.p.roofA + 0.167],
                    [0.094, 0.084, 0.091],
                    0.013,
                )
                self.box(
                    GAP,
                    [0, self.p.height - 0.22, self.p.roofA + 0.012],
                    [0.226, 0.071, 0.041],
                    0.017,
                )
        elif self.close:
            for yy in lin(0.199, 0.832, 11):
                self.tube(
                    ("Matte", "624739"),
                    self.wind(-1, X * trim, yy) + [0, -0.004, 0.003],
                    0.00065,
                    3,
                )

    def windows(self, s):
        assert s in (1, -1)

        def side(t, v, off=0):
            q = self.crown(t, v)
            q[..., 0] = s * (q[..., 0] + off)
            return q

        lower = 0.054 if self.suv else 0.044
        upper = 0.909

        # Curved polyline starts at the C pillar and tapers into the A pillar.
        def edges(v):
            k = np.clip((v - lower) / (upper - lower), 0.0, 1.0)
            left = (
                (0.079 if self.suv else 0.054)
                + (0.045 if self.suv else 0.072) * np.power(1 - k, 3)
                + 0.044 * k**7
            )
            right = 0.965 - 0.026 * (1 - k) ** 4 - 0.028 * k**6
            return left, right

        heights = lin(lower, upper, self.q(14, 7))
        h = np.r_[0, heights, 1]
        left, right = edges(h)
        v = lin(0.0, 1.0, self.q(22, 10))
        for a, b in [(0.0, lower), (upper, 1.0)]:
            z, y = grid(v, lin(a, b, 3))
            self.surface(PAINT, side(z, y), [s, 0, 0])
        left, right = edges(heights)
        for a, b in [(0, left), (right, 1)]:
            z, y = grid(lin(0.0, 1.0, 3), heights)
            pillar = side(
                mix(
                    np.broadcast_to(a, heights.shape)[:, None],
                    np.broadcast_to(b, heights.shape)[:, None],
                    z,
                ),
                y,
            )
            self.surface(PAINT, pillar, [s, 0, 0])
            if self.close:
                self.surface(GAP, pillar - [s * 0.009, 0, 0], [-s, 0, 0])
        # Use a nearly upright B pillar even on a raked windshield.
        zold = side(0.0, heights)[:, 2]
        znew = side(1.0, heights)[:, 2]
        pillar = (-0.182 - 0.071 * heights - zold) / (znew - zold)
        sections = [
            (left, pillar - 0.027),
            (pillar - 0.027, pillar + 0.026),
            (pillar + 0.026, right),
        ]
        for i, (a, b) in enumerate(sections):
            z, y = grid(lin(0.0, 1.0, self.q(10, 5) if i != 1 else 2), heights)
            m = TINT if i == 1 or not self.close else WINDOW
            self.surface(m, side(mix(a[:, None], b[:, None], z), y), [s, 0, 0])
        for z, rr, m in [
            (left, 0.016, GAP),
            (right, 0.016, GAP),
            (pillar - 0.027, 0.009, GAP),
            (pillar + 0.026, 0.009, GAP),
            (pillar, 0.0045, GAP),
        ]:
            self.tube(m, side(z, heights, 0.004), rr, 6)
        for v1 in [lower, upper]:
            l, r = edges(v1)
            t = mix(l, r, v)
            self.tube(GAP, side(t, v1, 0.005), 0.016, 6)
            self.tube(
                NICKEL if not self.ev else BLACKCHROME,
                side(t, v1 - 0.009 if v1 == lower else v1 + 0.009, 0.018),
                0.0055,
                5,
            )
        if self.suv:
            self.tube(NICKEL, side(left - 0.01, heights, 0.012), 0.0052, 5)
        if self.close:
            h = lin(lower, upper, 9)
            self.tube(
                GAP,
                side(mix(0.256 if self.suv else 0.219, 0.224, h), h, 0.004),
                0.017,
                6,
            )
            self.tube(GAP, side(0.903 - 0.018 * h, h, 0.004), 0.009, 5)
            # A thin black extrusion at the joint with the roof rain gutter.
            self.tube(POLYMER, side(v, 0.984, 0.001), 0.006, 5)

    def top(self):
        p = self.p
        a = lin(-1.0, 1.0, self.q(18, 9))
        t = lin(0.0, 1.0, self.q(21, 9))
        roof = self.roof(*grid(a, t))
        self.surface(PAINT, roof, [0, 1, 0])
        if self.close:
            self.surface(GAP, roof - [0, 0.018, 0], [0, -1, 0])
        if self.ev or self.suv or p.slug == "executive":
            u, v = grid(a * 0.829, 0.148 + t * 0.782)
            solar = self.roof(u, v) + [0, 0.006, 0]
            self.surface(TINT, solar, [0, 1, 0])
            self.tube(GAP, solar[0], 0.006, 5)
            self.tube(GAP, solar[-1], 0.006, 5)
            for edge in (0, -1):
                self.tube(GAP, solar[:, edge], 0.005, 5)
        if p.roofRail:
            for s in (-1, 1):
                t = lin(0.048, 0.975, 23)
                rail = self.roof(0.911 * s, t)
                h = 1.0 - np.exp(-np.minimum(t - 0.048, 0.975 - t) * 22.0)
                rail[:, 1] += 0.062 * h
                self.tube(STEEL, rail, 0.019, 9)
                self.tube(NICKEL, rail + [s * 0.005, 0.0065, 0], 0.017, 11)
                for k in [1, -2]:
                    self.box(GAP, rail[k] - [0, 0.029, 0], [0.047, 0.043, 0.136], 0.014)
        if self.close:
            y = p.height - 0.015
            self.ellipse(
                BLACKCHROME,
                [0, y, p.roofB + 0.227],
                [0.029, 0.039, 0.097],
                mat("x", 0.227),
                12,
                6,
                0.68,
            )

    def doors(self, s):
        p = self.p
        # Side shadow line on the press and the sill.
        corner = self.back + 0.21
        z = lin(corner, self.front - 0.133, self.q(46, 16))
        y = self.belt(z) - 0.157
        if self.close:
            self.tube(
                ("Metal", "9d9fa1") if self.suv else TINT,
                self.skin(s, z, y, 0.0027),
                0.0027,
                5,
            )
        h = np.r_[lin(0.0, 0.941, self.q(22, 10)), 0.967, 0.984, 0.993, 0.998, 1.0]
        rear = self.axles[0]
        for zl, zh in [
            (rear + self.archR + 0.074, -1.274),
            (-0.104, -0.19),
            (0.839, 0.91),
        ]:
            z = mix(zl, zh, h) + 0.041 * np.sin(h * pi)
            y = mix(p.lower + 0.084, self.belt(z), h)
            if zh < -0.8:
                hh = h
                z1 = zl - 0.406 * hh**3.14
                yy = mix(p.lower + 0.084, self.belt(z1), hh)
                r = np.sqrt(
                    np.maximum(0, (self.archR + 0.049) ** 2 - np.maximum(0, yy - p.radius) ** 2)
                )
                z = np.maximum(rear + r, z1)
                y = yy
            path = self.skin(s, z, y, 0.0032)
            # Bridge the rounded belt line into the window seal.
            shoulder = np.stack(
                [
                    self.skin(s, z[-1], self.belt(z[-1]), 0.0015) + [0, d, 0]
                    for d in [0.009, 0.017, 0.027]
                ]
            )
            self.tube(("Matte", "2f3132"), np.concatenate((path, shoulder)), 0.00277, 5)
        if self.close:
            for z in [-1.042, -0.025]:
                y = self.belt(z) - 0.107
                x = self.sideX(z, y)
                self.ellipse(
                    ("Matte", "393734"),
                    [s * (x + 0.002), y, z],
                    [0.006, 0.024, 0.079],
                    I,
                    12,
                    6,
                    0.77,
                )
                for dz in [-0.062, 0.064]:
                    self.box(
                        PAINT,
                        [s * (x + 0.013), y + 0.008, z + dz],
                        [0.024, 0.026, 0.028],
                        0.006,
                    )
                self.box(PAINT, [s * (x + 0.024), y + 0.011, z], [0.023, 0.027, 0.157], 0.01)
                self.box(
                    NICKEL if not self.ev else BLACKCHROME,
                    [s * (x + 0.033), y + 0.014, z],
                    [0.004, 0.01, 0.145],
                    0.001,
                )
                self.box(
                    BLACKCHROME,
                    [s * (x + 0.0358), y + 0.011, z + 0.051],
                    [0.0018, 0.018, 0.0025],
                )
                self.ellipse(
                    BLACKCHROME,
                    [s * (x + 0.036), y + 0.008, z - 0.041],
                    [0.002, 0.003, 0.007],
                    I,
                    6,
                    4,
                )
            if s == 1:
                y = self.belt(-1.63) - 0.188
                a, b = circle(20)
                z = -1.62 + 0.081 * power(a, 0.46)
                y = y + 0.069 * power(b, 0.46)
                self.tube(GAP, self.skin(s, z, y, 0.003), 0.0021, 5)
        # Separate arm, lower shell, cap, inset mirror glass and indicator lens.
        z = p.cowl - 0.21
        y = self.belt(z) + 0.067
        mount = self.crown(0.93, 0.14)
        mount[0] *= s
        self.tube(
            POLYMER,
            [
                mount,
                [s * 0.894, y - 0.035, z - 0.036],
                [s * 0.956, y + 0.017, z - 0.09],
            ],
            0.029,
            8,
        )
        c = np.array([s * (p.width + 0.047), y + 0.039, z - 0.109])
        self.ellipse(GAP, c, [0.127, 0.067, 0.091], mat("y", -0.13 * s), 20, 11, 0.76)
        self.ellipse(
            PAINT if not self.ev else TINT,
            c + [0, 0.023, 0.016],
            [0.126, 0.048, 0.079],
            mat("y", -0.13 * s),
            20,
            10,
            0.76,
        )
        self.ellipse(
            NICKEL,
            c + [0, -0.001, -0.084],
            [0.094, 0.051, 0.009],
            mat("y", -0.13 * s),
            18,
            8,
            0.66,
        )
        self.tube(
            GAP,
            [c + [-s * 0.066, -0.026, 0.019], c + [-s * 0.127, -0.045, 0.081], mount],
            0.025,
            7,
        )
        self.tube(
            DRL,
            [
                c + [s * 0.111, -0.007, 0.068],
                c + [s * 0.069, -0.009, 0.091],
                c + [s * 0.003, -0.01, 0.097],
            ],
            0.0039,
            5,
        )

    def inlay(self, mat, d, u, v, depth=0.008, bead=0, bezel=NICKEL):
        # A curved inlay follows the actual bumper cross-section.
        q = self.face(d, u, v, depth)
        self.surface(mat, q, [0, 0, d])
        contour = np.concatenate([q[0], q[1:, -1], q[-1, -2::-1], q[-2::-1, 0]])
        if depth > 0.005:
            r = contour - [0, 0, d * (depth + 0.008)]
            self.surface(GAP, np.stack([r, contour]), [0.0, 1.0, 0.0])
        if bead:
            self.tube(bezel, contour, bead, 5)
        return q

    def frontTrim(self):
        u, t = grid(lin(-1, 1, self.q(26, 12)), lin(0, 1, 6))
        # Recess the intake area behind a stepped surround and grille elements.
        q = u * (0.548 + 0.049 * t - 0.062 * (1 - t) ** 5)
        y = 0.078 + 0.194 * t + 0.037 * u * u
        self.inlay(INK, 1, q, y, 0.013, 0.006, BLACKCHROME)
        if self.close:
            for i in [1, 2, 3, 4, 5]:
                self.tube(POLYMER, self.face(1, q[i], y[i], 0.023), 0.0065, 4)
            for col in lin(-0.472, 0.472, 14):
                self.tube(
                    GAP,
                    self.face(1, col, lin(0.094, 0.258, 4) + 0.036 * (col / 0.548) ** 2, 0.019),
                    0.0045,
                    4,
                )
        if self.ev:
            # Flush front panel with a continuous dark brow and slim lamps.
            v = u * 0.931
            z = 0.633 + 0.098 * t + 0.174 * np.abs(u) ** 4 + 0.026 * np.abs(u) ** 1.5
            self.inlay(TINT, 1, v, z, 0.009, 0.004, GAP)
            self.tube(DRL, self.face(1, v[1], z[1], 0.013), 0.0075, 4)
            for j in [-1, 1]:
                t0 = lin(0.574, 0.901, 14) * j
                y0 = 0.678 + 0.174 * (abs(t0) / 0.931) ** 4 + 0.026 * (abs(t0) / 0.931) ** 1.5
                self.tube(LENS, self.face(1, t0, y0, 0.017), 0.017, 5)
                for ii in range(1, len(t0), 3):
                    self.tube(
                        BLACKCHROME,
                        self.face(1, t0[ii], np.array([y0[ii] - 0.021, y0[ii] + 0.041]), 0.031),
                        0.004,
                        4,
                    )
            self.tube(NICKEL, self.face(1, v[0], z[0], 0.013), 0.0035, 4)
        elif self.fast:
            # Curved black perforated grille with diagonal bright edges.
            x = u * (0.487 + 0.062 * t - 0.095 * (1 - t) ** 4)
            z = 0.465 + 0.415 * t + 0.048 * u * u
            self.inlay(GAP, 1, x, z, 0.013, 0.012, BLACKCHROME)
            for j in [1, 4]:
                self.tube(STEEL, self.face(1, x[j], z[j], 0.023), 0.006, 5)
            if self.close:
                for col in lin(-0.342, 0.342, 16):
                    l = lin(0.03, 0.98, 6)
                    for skew in (-1, 1):
                        xx = col + 0.067 * skew * (l - 0.51)
                        self.tube(
                            BLACKCHROME,
                            self.face(1, xx, 0.465 + 0.415 * l + 0.061 * xx * xx, 0.024),
                            0.0055,
                            4,
                        )
        elif self.formal:
            x = u * (0.477 + 0.019 * t - 0.037 * (2 * t - 1) ** 6)
            y = 0.51 + 0.394 * t + 0.028 * u**2
            self.inlay(INK, 1, x, y, 0.014, 0.009, STEEL)
            for i in range(1, 6):
                self.tube(NICKEL, self.face(1, x[i], y[i], 0.023), 0.0067, 6)
            if self.close:
                for col in lin(-0.38, 0.38, 7):
                    self.tube(POLYMER, self.face(1, col, lin(0.538, 0.9, 7), 0.018), 0.005, 4)
        elif self.suv:
            z = 0.477 + 0.433 * t + 0.072 * u**2 - 0.041 * t * u * u
            q = u * (0.433 + 0.146 * t)
            self.inlay(INK, 1, q, z, 0.015, 0.0125, STEEL)
            for i in [1, 3, 5]:
                self.tube(
                    NICKEL,
                    self.face(1, q[i], z[i], 0.03),
                    0.012 if self.suv else 0.007,
                    6,
                )
            if self.close:
                for col in lin(-0.927, 0.927, 22):
                    tt = lin(0.021, 0.982, 8)
                    self.tube(
                        POLYMER,
                        self.face(
                            1,
                            col * (0.433 + 0.146 * tt),
                            0.477 + 0.433 * tt + 0.072 * col**2 - 0.041 * tt * col**2,
                            0.02,
                        ),
                        0.007,
                        4,
                    )
        else:
            for s in [-1, 1]:
                q = s * (0.222 + u * (0.204 - 0.029 * (2 * t - 1) ** 6))
                y = 0.542 + 0.338 * t + 0.011 * u**2
                self.inlay(INK, 1, q, y, 0.021, 0.009, NICKEL)
                if self.close:
                    for xi in lin(0.057, 0.387, 11):
                        self.tube(
                            BLACKCHROME,
                            self.face(1, s * xi, lin(0.559, 0.87, 6), 0.035),
                            0.007,
                            5,
                        )
        for s in [-1, 1]:
            # Black side scoops, polished edges and louvered interiors.
            u, v = grid(lin(0, 1, self.q(13, 7)), lin(0, 1, 6))
            if self.ev:
                x = s * (0.785 + 0.041 * u - 0.027 * np.sin(v * pi) + 0.021 * (2 * v - 1) ** 3)
                y = 0.182 + 0.407 * v + 0.017 * u
                self.inlay(GAP, 1, x, y, 0.031, 0.004, BLACKCHROME)
                continue
            x = s * (0.642 + 0.218 * u - 0.019 * v + 0.018 * (1 - 2 * u) * np.abs(2 * v - 1) ** 5)
            y = 0.141 + 0.284 * v + 0.026 * u * (1.0 - v) + 0.081 * u * v
            self.inlay(GAP, 1, x, y, 0.014, 0.01, STEEL if self.suv else BLACKCHROME)
            for i in [1, 3, 5]:
                self.tube(BLACKCHROME, self.face(1, x[i], y[i], 0.021), 0.008, 5)
            if self.close:
                self.tube(DRL, self.face(1, x[4, 2:-1], y[4, 2:-1], 0.024), 0.006, 5)
            # Layered optical assembly under a single polished lens.
            start = 0.542 if self.suv or self.fast else 0.492 if self.formal else 0.426

            def cluster(s, u, v, depth, start=start):
                x = s * (start + (0.954 - start) * u + (v - 0.5) * 0.062 - 0.009 * u**5)
                y = 0.643 + 0.225 * v + 0.184 * u**1.6 - 0.106 * u * v + 0.009 * np.sin(u * 2 * pi)
                if self.fast:
                    y = 0.703 + 0.172 * v + 0.131 * u**1.4 - 0.065 * u * v
                if self.formal:
                    y = 0.665 + 0.198 * v + 0.103 * u - 0.048 * u * v
                return self.face(1, x, y, depth)

            q = cluster(s, u, v, 0.017)
            self.surface(TINT, q, [0, 0, 1])
            contour = np.concatenate([q[0], q[1:, -1], q[-1, -2::-1], q[-2::-1, 0]])
            self.tube(INK, contour, 0.008, 5)
            self.surface(INK, np.stack([contour, contour - [0.0, 0.0, 0.023]]), [0, 1, 0])
            self.tube(NICKEL, q[0] + [0, 0, 0.007], 0.0037, 4)
            self.tube(DRL, q[-1] + [0, 0, 0.007], 0.0061, 5)
            if self.close and (self.fast or self.formal):
                for j in range(4):
                    a, b = grid(
                        lin(0.076 + j * 0.201, 0.227 + j * 0.201, 3),
                        lin(0.264, 0.776, 2),
                    )
                    block = cluster(s, a, b, 0.027)
                    self.surface(LENS, block, [0, 0, 1])
                    self.tube(DRL, block[0] + [0, 0, 0.003], 0.0054, 5)
                self.surface("Cover", cluster(s, u, v, 0.036), [0, 0, 1])
            elif self.close:
                for k in range(2):
                    u1, v1 = grid(
                        lin(0.114 + 0.348 * k, 0.42 + 0.348 * k, 7),
                        lin(0.166, 0.769, 5),
                    )
                    frame = cluster(s, u1, v1, 0.022)
                    self.surface(BLACKCHROME, frame, [0, 0, 1])
                    self.tube(NICKEL, frame[0] + [0, 0, 0.004], 0.0061, 5)
                    self.tube(STEEL, frame[:, 0] + [0, 0, 0.005], 0.005, 5)
                    self.tube(DRL, frame[:, -1] + [0, 0, 0.003], 0.006, 5)
                    self.tube(NICKEL, frame[-1] + [0, 0, 0.006], 0.005, 5)
                    mid = 0.276 + 0.348 * k
                    c = cluster(s, mid, 0.489, 0.03)
                    R = mat("y", s * (0.077 + 0.661 * mid))
                    self.ellipse(LENS, c, [0.036, 0.027, 0.014], R, 10, 5, 0.76)
                    self.ellipse(
                        ("Optic", "394b5f"),
                        c + R[:, 2] * 0.008,
                        [0.026, 0.021, 0.011],
                        R,
                        10,
                        5,
                        0.61,
                    )
                    self.tube(DRL, frame[2] + [0, 0, 0.015], 0.0024, 4)
                for j in [0.815, 0.889]:
                    self.tube(
                        ("Optic", "ca7333"),
                        cluster(s, j, lin(0.226, 0.767, 5), 0.025),
                        0.006,
                        4,
                    )
                self.surface("Cover", cluster(s, u, v, 0.043), [0, 0, 1])
            else:
                self.tube(LENS, q[3] + [0, 0, 0.007], 0.015, 5)
        # Original unbranded emblem.
        if not self.ev:
            c = self.face(1, 0, 0.704, 0.049)
            r = 0.072 if self.suv else 0.046
            self.ellipse(TINT, c, [r, r, 0.019], I, 18, 9)
            u, v = circle(30)
            self.tube(NICKEL, c + vec(u * r, v * r, 0.0), 0.0063, 5)
            for y in [-0.28, 0.28]:
                a = lin(-0.77, 0.77, 9)
                self.tube(
                    STEEL,
                    c + vec(a * r, y * r - 0.005 * np.cos(a * pi * 1.65), 0.022),
                    0.0038,
                    5,
                )

    def tail(self):
        p = self.p
        for s in [-1, 1]:
            a, b = grid(lin(0, 1, self.q(18, 9)), lin(0, 1, 7))
            x = s * (
                (0.026 if self.ev else 0.298)
                + (0.941 - (0.026 if self.ev else 0.298)) * a
                + 0.021 * (1 - b) ** 2
                - 0.022 * a**6
            )
            y = 0.665 + 0.166 * b + 0.046 * a - 0.026 * np.sin(a * pi)
            if self.ev:
                y = 0.707 + 0.075 * b + 0.067 * a**3
            elif self.fast:
                y = 0.688 + 0.088 * b + 0.119 * a**2 - 0.039 * a
            elif self.formal:
                y = 0.694 + 0.129 * b + 0.039 * a
            elif not self.suv:
                y = 0.617 + 0.128 * b + 0.172 * a**2 - 0.031 * a * b
            self.inlay(RED, -1, x, y, 0.014, 0.004, GAP)
            for j in [1, 5]:
                self.tube(REDLIGHT, self.face(-1, x[j], y[j], 0.024), 0.0075, 4)
            if not self.ev:
                self.tube(
                    ("Optic", "ded8d5"),
                    self.face(-1, x[3, : x.shape[1] // 2], y[3, : y.shape[1] // 2], 0.024),
                    0.011,
                    4,
                )
            lensX, lensY = x, y
            x = s * (0.627 + 0.254 * a)
            y = 0.131 + 0.043 * b
            self.inlay(RED, -1, x, y, 0.012)
            if self.close and not self.ev:
                for zz in range(4):
                    xi = s * (0.337 + zz * 0.032)
                    c = self.face(-1, xi, 0.562, 0.009)
                    self.box(NICKEL, c, [0.021, 0.004, 0.006], rot=mat("y", -0.122 * s))
                    self.box(STEEL, c + [0.007, -0.007, 0], [0.005, 0.013, 0.006])
                    self.box(NICKEL, c + [0, -0.013, 0], [0.018, 0.003, 0.004])
                for xi in [0.343, 0.719]:
                    aa, bb = circle(11)
                    self.tube(
                        POLYMER,
                        self.face(-1, s * xi + 0.013 * aa, 0.286 + 0.015 * bb, 0.0029),
                        0.00179,
                        5,
                    )
            if self.close:
                self.surface("Cover", self.face(-1, lensX, lensY, 0.036), [0, 0, -1])
                for k in range(12):
                    col = 2 + k
                    self.tube(
                        ("Optic", "b03337"),
                        self.face(-1, lensX[2:5, col], lensY[2:5, col], 0.017),
                        0.0037,
                        4,
                    )
                self.tube(INK, self.face(-1, lensX[:, 2], lensY[:, 2], 0.023), 0.004, 5)
            if self.suv:
                x = s * (0.553 + 0.327 * a)
                y = 0.041 + 0.081 * b
                self.inlay(INK, -1, x, y, 0.041, 0.006, NICKEL)
        self.tube(BLACKCHROME, self.face(-1, lin(-0.76, 0.76, 23), 0.678, 0.015), 0.004, 4)
        if self.close:
            self.box(PAINT, [0, 0.615, -p.length + 0.019], [0.514, 0.037, 0.079], 0.014)
            self.box(GAP, [0, 0.601, -p.length + 0.003], [0.421, 0.014, 0.037], 0.006)
            for sx in [-0.155, 0.155]:
                self.box(STEEL, [sx, 0.594, -p.length + 0.006], [0.072, 0.014, 0.035], 0.005)
            self.ellipse(
                GAP,
                [0, 0.609, -p.length - 0.017],
                [0.022, 0.011, 0.014],
                I,
                10,
                6,
                0.74,
            )
            self.ellipse(LENS, [0, 0.609, -p.length - 0.027], [0.008, 0.008, 0.004], I, 10, 4)
        base = np.linspace(-0.758, 0.758, self.q(34, 16))
        self.tube(GAP, self.face(-1, base, 0.398, 0.003), 0.0028, 5)
        self.tube(
            NICKEL if self.suv else BLACKCHROME,
            self.face(-1, base, 0.236, 0.006),
            0.0065,
            5,
        )
        c = self.face(-1, 0.0, 0.82, 0.012)
        self.ellipse(STEEL, c, [0.053, 0.044, 0.009], I, 12, 7)
        self.ellipse(GAP, c - [0, 0, 0.006], [0.042, 0.037, 0.007], I, 12, 7)
        self.tube(NICKEL, [c + [-0.037, 0, -0.015], c + [0.037, 0, -0.015]], 0.0035, 6)

    def interior(self):
        p = self.p
        self.box(INK, [0, p.lower + 0.113, -0.03], [1.367, 0.225, p.length * 2 - 0.399])
        for s in [-1, 1]:
            self.box(INK, [0, 0.333, s * (p.length - 0.288)], [1.224, 0.298, 0.211])
        if not self.close:
            return
        seat = ("Matte", "635a4d") if self.suv else ("Matte", "363939")
        upholstery = ("Matte", "5b6060") if self.ev else ("Matte", "272727")
        self.box(GAP, [0, 0.558, -0.214], [1.417, 0.421, 2.47], 0.046)
        for j in [-1, 1]:
            self.box(INK, [0.616 * j, p.belt + 0.147, -0.213], [0.067, 0.351, 0.113], 0.017)
            self.box(INK, [0.668 * j, p.belt + 0.012, -0.17], [0.094, 0.039, 2.329], 0.008)

        for sign in [-1, 1]:
            self.box(
                GAP,
                [sign * 0.333, p.height - 0.145, p.roofA - 0.075],
                [0.368, 0.039, 0.173],
                0.016,
                mat("x", 0.144),
            )
            self.box(
                POLYMER,
                [sign * 0.354, p.height - 0.171, p.roofA - 0.023],
                [0.151, 0.013, 0.074],
                0.006,
                mat("x", 0.144),
            )

            self.box(GAP, [sign * 0.655, p.belt - 0.067, -0.12], [0.136, 0.211, 2.17], 0.047)
            self.box(
                POLYMER,
                [sign * 0.597, p.belt + 0.121, -0.261],
                [0.056, 0.434, 0.066],
                0.017,
                mat("x", -0.09),
            )
            self.tube(
                BLACKCHROME,
                [
                    [0.616 * sign, p.belt + 0.223, -0.272],
                    [0.574 * sign, p.belt - 0.106, -0.16],
                ],
                0.016,
            )
        self.box(
            ("Matte", "66676b"),
            [0, p.height - 0.115, p.roofA - 0.24],
            [0.112, 0.028, 0.162],
            0.014,
        )
        self.box(GAP, [0, p.belt - 0.136, p.cowl - 0.143], [1.487, 0.222, 0.627], 0.086)
        self.box(GAP, [0, p.belt - 0.187, p.boot + 0.216], [1.397, 0.317, 0.659], 0.061)
        for s in [-1, 1]:
            self.box(POLYMER, [s * 0.719, p.belt - 0.19, -0.295], [0.107, 0.326, 2.41], 0.036)
            for row, z in enumerate([-0.194, -1.195]):
                x = s * 0.385
                self.box(
                    upholstery,
                    [x, p.belt - 0.112, z],
                    [0.488, 0.636, 0.172],
                    0.08,
                    mat("x", -0.172),
                )
                self.box(
                    seat,
                    [x, p.belt - 0.034, z + 0.067],
                    [0.328, 0.405, 0.066],
                    0.032,
                    mat("x", -0.17),
                )
                self.box(
                    seat,
                    [x, p.belt - 0.131, z - 0.071],
                    [0.355, 0.381, 0.073],
                    0.028,
                    mat("x", -0.17),
                )
                self.ellipse(
                    upholstery,
                    [x, p.belt - 0.261, z + 0.215],
                    [0.235, 0.085, 0.221],
                    mat("x", -0.095),
                    10,
                    5,
                    0.63,
                )
                for d in [-1, 1]:
                    self.ellipse(
                        upholstery,
                        [x + 0.187 * d, p.belt - 0.111, z + 0.099],
                        [0.064, 0.275, 0.063],
                        mat("x", -0.247),
                        11,
                        6,
                        0.69,
                    )
                    self.tube(
                        ("Matte", "928478"),
                        [
                            [x + 0.154 * d, p.belt - 0.234, z + 0.146],
                            [x + 0.149 * d, p.belt - 0.037, z + 0.107],
                            [x + 0.126 * d, p.belt + 0.158, z + 0.089],
                        ],
                        0.0023,
                    )
                for yi in [-0.165, -0.091, -0.017, 0.057]:
                    self.tube(
                        upholstery,
                        [
                            [x - 0.149, p.belt + yi, z + 0.097 - yi * 0.159],
                            [x, p.belt + yi - 0.012, z + 0.105 - yi * 0.172],
                            [x + 0.147, p.belt + yi, z + 0.098 - yi * 0.16],
                        ],
                        0.0037,
                        4,
                    )
                for d in [-1, 1]:
                    self.tube(
                        STEEL,
                        [
                            [x + d * 0.075, p.belt + 0.166, z - 0.042],
                            [x + d * 0.075, p.belt + 0.26, z - 0.05],
                        ],
                        0.008,
                        6,
                    )
                self.ellipse(
                    seat,
                    [x, p.belt + 0.302 - row * 0.035, z - 0.06],
                    [0.128, 0.101, 0.084],
                    mat("x", 0.105),
                    12,
                    7,
                    0.45,
                )
                for d in [-1, 1]:
                    self.tube(
                        upholstery,
                        [
                            [x + 0.109 * d, p.belt + 0.251 - row * 0.035, z + 0.026],
                            [x + 0.108 * d, p.belt + 0.362 - row * 0.035, z + 0.021],
                            [x + 0.108 * d, p.belt + 0.395 - row * 0.035, z - 0.041],
                        ],
                        0.0022,
                        4,
                    )
        x, y, z = 0.378, p.belt - 0.042, p.cowl - 0.57
        a, b = circle(19)
        self.tube(INK, vec(x + 0.19 * a, y + 0.15 * b, z + 0.073 * b), 0.021, 6)
        for s in [-1, 1]:
            self.tube(GAP, [[x + s * 0.17, y, z], [x, y, z]], 0.024, 6)
        self.box(POLYMER, [0, p.belt + 0.026, p.cowl - 0.319], [0.27, 0.148, 0.027], 0.01)
        self.ellipse(GAP, [x, p.belt - 0.025, p.cowl - 0.333], [0.196, 0.083, 0.096], I, 12, 6)
        self.box(TINT, [0, p.belt + 0.026, p.cowl - 0.333], [0.253, 0.122, 0.009], 0.004)
        self.box(POLYMER, [0, p.belt - 0.156, 0.077], [0.246, 0.211, 0.794], 0.063)
        self.box(BLACKCHROME, [0, p.belt - 0.038, 0.301], [0.109, 0.054, 0.116], 0.015)
        self.box(POLYMER, [x, y, z], [0.136, 0.107, 0.085], 0.03, mat("x", 0.285))
        for s in [-1, 1]:
            self.tube(
                POLYMER,
                [[x + s * 0.031, y - 0.023, z], [x + s * 0.061, y - 0.134, z - 0.068]],
                0.014,
            )
            self.box(BLACKCHROME, [x + s * 0.118, y, z - 0.014], [0.056, 0.041, 0.019], 0.008)
            self.box(
                BLACKCHROME,
                [x + s * 0.127, p.belt - 0.013, p.cowl - 0.337],
                [0.071, 0.031, 0.029],
                0.009,
            )

    def generate(self):
        for s in [-1, 1]:
            self.sides(s)
            self.windows(s)
            self.doors(s)
            self.ends(s)
        self.top()
        self.interior()
        self.frontTrim()
        if self.close:
            for side in (-1, 1):
                d = self.p.length + 0.025
                y = 0.511 if side < 0 else 0.417 if self.suv else 0.381
                for x in [-0.161, 0.161]:
                    for dy in [-0.052, 0.052]:
                        self.ellipse(
                            STEEL,
                            [x, y + dy, side * d],
                            [0.0062, 0.0062, 0.0031],
                            I,
                            9,
                            5,
                        )
                        self.ellipse(
                            GAP,
                            [x, y + dy, side * (d + 0.0027)],
                            [0.0023, 0.0023, 0.0012],
                            I,
                            6,
                            4,
                        )
        self.tail()


if __name__ == "__main__":
    for profile in CONFIG:
        for hi in [True, False]:
            car = Coachwork(profile, hi)
            car.generate()
            packed = car.bake(0)
            print(
                profile.slug,
                hi,
                sum(len(f) for v, n, f, c in packed.values()),
                {k: len(v) for k, (v, n, f, c) in packed.items()},
            )
