from math import cos, pi, sin

import numpy as np
from body import (
    BLACKCHROME,
    GAP,
    INK,
    NICKEL,
    POLYMER,
    STEEL,
    TYRE,
    I,
    Model,
    X,
    circle,
    lin,
    vec,
)


class Wheel(Model):
    """One metre radius master wheel, outward face along +X."""

    def generate(self, kind):
        n = self.q(54, 24)

        def lathe(kind, segments, steps=n):
            profile = np.asarray(segments)
            u, v = circle(steps)
            x = profile[:, 0, None]
            radius = profile[:, 1, None]
            points = vec(x, radius * u, radius * v)
            # Increasing axial coordinate sweeps the tire toward the viewer.
            self.surface(kind, points)

        def cap(material, x, r, steps=n):
            u, v = circle(steps)
            points = vec(x, r * u, r * v)
            center = len(points)
            idx = np.arange(center - 1)
            p = np.vstack((points, [x, 0, 0]))
            self.insert(material, p, np.broadcast_to(X, p.shape), vec(idx, idx + 1, center))

        lathe(
            TYRE,
            [
                (-0.34, 0.46),
                (-0.356, 0.753),
                (-0.338, 0.91),
                (-0.291, 0.971),
                (-0.238, 0.997),
                (0.21, 1.0),
                (0.267, 0.987),
                (0.313, 0.952),
                (0.344, 0.888),
                (0.353, 0.814),
                (0.344, 0.759),
                (0.314, 0.701),
                (0.292, 0.682),
                (0.20, 0.659),
            ],
            self.q(58, 24),
        )
        if self.close:
            for x in [-0.191, -0.083, 0.046, 0.157]:
                lathe(INK, [(x - 0.012, 1.001), (x + 0.012, 1.002)])
            for r in [0.747, 0.898]:
                lathe(POLYMER, [(0.345, r + 0.011), (0.352, r + 0.006), (0.348, r)])
            for j in range(20):
                theta = 2 * pi * j / 20
                a = theta + lin(-0.088, 0.063, 3)
                self.tube(POLYMER, vec(0.355, 0.822 * np.cos(a), 0.822 * np.sin(a)), 0.006, 4)
        cap(INK, 0.069, 0.701)
        lathe(
            BLACKCHROME,
            [
                (0.068, 0.705),
                (0.249, 0.707),
                (0.312, 0.697),
                (0.319, 0.666),
                (0.311, 0.639),
                (0.169, 0.616),
            ],
        )
        lathe(NICKEL, [(0.316, 0.688), (0.325, 0.68), (0.322, 0.664)])
        cap(("Metal", "62666a"), 0.144, 0.534, self.q(41, 17))
        cap(GAP, 0.151, 0.313, self.q(21, 10))
        if self.close:
            lathe(("Metal", "858889"), [(0.155, 0.504), (0.155, 0.476)])
            self.box(("Matte", "6e4744"), [0.191, 0.01, -0.461], [0.094, 0.404, 0.198], 0.032)
            self.box(("Metal", "6c7277"), [0.232, 0.01, -0.467], [0.039, 0.293, 0.119], 0.012)
            for i in range(21):
                t = i * 2 * pi / 21.0
                self.ellipse(
                    GAP,
                    [0.144, 0.46 * cos(t), 0.46 * sin(t)],
                    [0.011, 0.018, 0.018],
                    I,
                    6,
                    3,
                )
            for s in [-1, 1]:
                for i in range(35):
                    a = i * 2 * pi / 35.0 + s * 0.01
                    self.tube(
                        INK,
                        [
                            vec(0.266 * s, 0.981 * np.cos(a), 0.981 * np.sin(a)),
                            vec(
                                0.212 * s,
                                0.997 * np.cos(a + 0.015),
                                0.997 * np.sin(a + 0.015),
                            ),
                        ],
                        0.0065,
                        3,
                    )
        count = [6, 5, 9][kind]
        for i in range(count):
            a = i * 2 * pi / count
            num = 2 if (self.close and kind != 2) else 1
            for j in range(num):
                offset = (j - 0.5) * 2 if num == 2 else 0
                t = lin(0, 1, self.q(5, 2))
                theta = a + offset * (0.055 + t * 0.083) + t * [0.023, 0.106, 0.241][kind]
                radius = 0.121 + t * 0.547
                half = (1.0 - t) * 0.052 + t * 0.068
                if num == 1 and kind != 2:
                    half *= 1.36
                angular = half / radius
                origin = 0.23 + 0.087 * np.sin(0.532 * pi * t)
                start = vec(
                    origin,
                    radius * np.cos(theta - angular),
                    radius * np.sin(theta - angular),
                )
                stop = vec(
                    origin,
                    radius * np.cos(theta + angular),
                    radius * np.sin(theta + angular),
                )
                ring = np.stack(
                    [
                        start - 0.051 * X,
                        start - 0.017 * X,
                        start * 0.982 + stop * 0.018 + 0.002 * X,
                        stop * 0.982 + start * 0.018 + 0.002 * X,
                        stop - 0.018 * X,
                        stop - 0.053 * X,
                    ],
                    axis=1,
                )
                if not self.close:
                    ring = ring[:, [0, 2, 3, 5], :]
                self.surface(
                    ("Metal", "bfc2c3") if kind != 2 else ("Metal", "9ea4a8"),
                    ring,
                    [1, 0, 0],
                )
                if self.close:
                    self.tube(NICKEL, start + 0.004 * X, 0.007, 4)
        cap(STEEL, 0.264, 0.226, 21)
        lathe(
            STEEL,
            [
                (0.183, 0.206),
                (0.227, 0.224),
                (0.263, 0.226),
                (0.274, 0.198),
                (0.282, 0.113),
            ],
            self.q(27, 11),
        )
        cap(BLACKCHROME, 0.286, 0.106, 16)
        if self.close:
            lathe(NICKEL, [(0.28, 0.116), (0.294, 0.112), (0.287, 0.102)], 22)
            for i in range(5):
                a = pi * 2 * i / 5
                p = vec(0.276, 0.158 * np.cos(a), 0.158 * np.sin(a))
                self.ellipse(GAP, p, [0.022, 0.039, 0.039], I, 8, 4)
                self.ellipse(STEEL, p + [0.016, 0, 0], [0.013, 0.025, 0.025], I, 6, 3)
            self.tube(
                NICKEL,
                [
                    [0.292, 0.036, -0.064],
                    [0.297, 0.009, -0.016],
                    [0.297, 0.039, 0.034],
                    [0.297, 0.023, 0.067],
                ],
                0.0081,
                4,
            )
            self.tube(
                STEEL,
                [
                    [0.298, -0.031, -0.066],
                    [0.295, -0.055, -0.013],
                    [0.298, -0.014, 0.043],
                    [0.298, -0.026, 0.067],
                ],
                0.009,
                4,
            )
