"""Bake courtyard irradiance and contact visibility from the browser's static geometry.

Coordinates are local metres around the entrance pier, Y up and +Z toward
the road. The runtime samples these fields in src/venue/courtyardLight.ts.
"""

import gzip
import json
import sys
import time
from pathlib import Path

import numpy as np
from embreex import rtcore_scene
from embreex.mesh_construction import TriangleMesh
from PIL import Image
from scipy.ndimage import gaussian_filter

MAPS = Path(__file__).resolve().parents[2] / "src" / "venue" / "maps"


def scene_data(source):
    data = json.loads(source.read_text())
    shapes = [
        (
            np.asarray(m["points"], dtype=np.float32),
            np.asarray(m["faces"]).reshape(-1, 3),
        )
        for m in data["meshes"]
    ]
    triangles = []
    ids = []
    props = []
    for i, batch in enumerate(data["batches"]):
        vertices, faces = shapes[batch["mesh"]]
        props.append(batch["albedo"])
        for transform in batch["transforms"]:
            matrix = np.asarray(transform, dtype=np.float32).reshape(4, 4)
            placed = vertices @ matrix[:3, :3] + matrix[3, :3]
            if np.min(abs(placed[:, 0])) > 74 or placed[:, 2].min() > 54:
                continue
            triangles.append(placed[faces])
            ids.append(np.full(len(faces), i, np.int32))
    return (
        np.ascontiguousarray(np.concatenate(triangles), dtype="f"),
        np.concatenate(ids),
        np.asarray(props, "f"),
    )


def visibility(scene, origins, normal, steps, rng, near, wide):
    phase = rng.random(len(origins), dtype="f") * 6.283185
    offset = rng.random(len(origins), dtype="f")
    acc = np.zeros(len(origins), "f")
    for i in range(steps):
        sample = (i + offset) / steps
        angle = phase + i * 2.39996323
        x, z = np.cos(angle) * np.sqrt(sample), np.sin(angle) * np.sqrt(sample)
        n = np.sqrt(1.0 - sample)
        if normal == "paving":
            components = x, n, z
        elif normal == "stair":
            components = -n, z, x
        else:
            components = x, z, n
        rays = np.column_stack(components).astype("f")
        distance = scene.run(origins, rays, np.full(len(origins), 7, "f"), output=1)["tfar"]
        for weight, length, exponent in [near, wide]:
            acc += weight * np.maximum(0.0, 1.0 - distance / length) ** exponent
    return np.clip(1 - acc / steps, 0.075, 1)


def write_srgb(path, field):
    values = np.rint(255 * (1.055 * np.power(field, 1 / 2.4) - 0.055)).clip(0, 255)
    Image.fromarray(values.astype("uint8")).convert("RGB").save(MAPS / path)


def paving(scene):
    rng = np.random.default_rng(20261219)
    width, height = 3072, 1536
    out = np.ones((height, width), "f")
    for j in range(0, height, 24):
        v, u = np.mgrid[j : j + 24, :width]
        x = ((u.ravel() + 0.5) * 64 / width - 32).astype("f")
        z = ((v.ravel() + 0.5) * 32 / height).astype("f")
        y = np.where(z < 2.464, np.where(abs(x) < 6.12, 0.009, 0.036), -0.034)
        y = np.where((x > 14.48) & (z > 5.62) & (z < 9.15), 0.035, y)
        y = np.where((x > 15.41) & (x < 19.0) & (z > 9.036) & (z < 19.2), 0.011, y)
        p = np.stack((x, y, z), axis=1).astype("f")
        vis = visibility(scene, p, "paving", 96, rng, (0.51, 0.58, 1.34), (0.76, 4.92, 1.93))
        out[j : j + 24] = vis.reshape(v.shape)
    write_srgb("court-contact.png", 0.14 * out + 0.86 * gaussian_filter(out, 1.11))


def walls(scene):
    output = np.ones((2048, 2048), "f")
    rng = np.random.default_rng(807)
    # Left and right halves above, long street elevation below.
    for normal, left, right, top, col, row, width, rows, offset in [
        ("portal", -6.48, 5.52, 7.12, 0, 0, 1024, 1024, 1.1002),
        ("stair", 8.1, 20.1, 11.78, 1024, 0, 1024, 1024, 18.784),
        ("wing", -25.72, 22.28, 11.862, 0, 1024, 2048, 512, 0.0291),
    ]:
        for j in range(0, rows, 32):
            yy, xx = np.mgrid[j : j + 32, :width]
            x = (xx.ravel() + 0.5) * (right - left) / width + left
            y = top - (yy.ravel() + 0.5) * 12 / rows
            z = np.full(len(x), offset)
            p = np.stack((z, y, x) if normal == "stair" else (x, y, z), axis=1).astype("f")
            vis = visibility(scene, p, normal, 88, rng, (0.91, 0.39, 1.8), (0.958, 4.25, 1.61))
            output[row + j : row + j + 32, col : col + width] = vis.reshape(yy.shape)
    output = gaussian_filter(output, 0.76)
    output[:1024, :1024] = np.clip(output[:1024, :1024], 0.285, 1.0)
    output[:1024, [0, 1023, 1024, 2047]] = 1.0
    output[[0, 1023, 1024, 1535], :] = 1.0
    write_srgb("wall-contact.png", output)


def unit(v):
    return v / np.sqrt(np.maximum(1e-12, np.einsum("ij,ij->i", v, v)))[:, None]


def cast(scene, p, dirs, maxDistance=115):
    return scene.run(p, dirs, np.full(len(p), maxDistance, "f"), output=1)


def cosine(n, rng):
    z = rng.random(len(n), dtype="f")
    a = rng.random(len(n), dtype="f") * np.float32(2 * np.pi)
    r = np.sqrt(1 - z * z)
    random = np.stack((np.cos(a) * r, np.sin(a) * r, z), axis=1)
    random[:, 2] *= np.sign(rng.random(len(n), dtype="f") - 0.5)
    return unit(n + random)


def dot(a, b):
    return np.sum(a * b, axis=-1)


suns = unit(
    np.array(
        [
            [-30.6, 11.5, 18.86],
            [0.964, 0.21, -0.412],
            [0.04, 0.81, -0.85],
            [-0.938, 0.325, -0.504],
        ],
        "f",
    )
)


def bounce(scene, ids, albedos, pts, dirs, rng):
    sky = np.full((len(pts), 3), 1, "f")
    direct = np.zeros((len(pts), 4, 3), "f")
    throughput = np.ones_like(sky)
    ix = np.arange(len(pts))
    p = pts
    v = dirs
    for interaction in range(3):
        hit = cast(scene, p, v)
        mask = hit["primID"] >= 0
        # Radiance from the overcast dome is brighter overhead than at the horizon.
        sky[ix] *= (0.704 + 0.296 * np.clip(v[:, 1], 0, 1))[:, None]
        sky[ix[v[:, 1] < 0]] *= 0.15
        ix = ix[mask]
        if not len(ix):
            break
        index = hit["primID"][mask]
        n = unit(hit["Ng"][mask])
        vec = v[mask]
        n *= np.where(dot(vec, n) > 0, -1.0, 1.0).astype("f")[:, None]
        p = p[mask] + vec * hit["tfar"][mask, None] + 0.003 * n
        colors = albedos[ids[index]]
        throughput[ix] *= colors
        if interaction == 2:
            sky[ix] = 0.31 * throughput[ix]
            break
        sky[ix] = throughput[ix]
        for j, L in enumerate(suns):
            cost = dot(n, L)
            keep = cost > 0.025
            if not keep.any():
                continue
            starts = p[keep]
            rays = np.broadcast_to(L, starts.shape).copy()
            light = cast(scene, starts, rays, maxDistance=65)
            vis = (light["primID"] < 0) * cost[keep]
            direct[ix[keep], j] += throughput[ix[keep]] * vis[:, None]
        v = cosine(n, rng)
    return sky, direct


def transport(scene, ids, albedos):
    # 0.4 m cells extend from local (-20,-0.12,-1.2) to (28,9.48,27.6).
    W, H, D = 120, 24, 72
    N = 192
    rng = np.random.default_rng(461)
    arr = np.zeros((D, H, W, 6, 4), "f")
    ss = np.arange(N, dtype="f")
    for k in range(D):
        y, x = np.mgrid[:H, :W]
        z = np.full_like(x, k)
        origin = np.stack([x, y, z], axis=-1).reshape(-1, 3).astype("f") * 0.4 + np.array(
            [-19.8, 0.08, -1.0], "f"
        )
        idx = rng.random((len(origin), 1), dtype="f")
        a = ss * 2.39996323 + idx * 6.2831853
        v = (ss + rng.random(idx.shape, dtype="f")) * (2 / N) - 1
        f = np.sqrt(np.clip(1 - v * v, 0.0, 1.0))
        directions = np.stack((np.cos(a) * f, v, np.sin(a) * f), axis=2).reshape(-1, 3).astype("f")
        start = origin.repeat(N, axis=0)
        # A tiny Monte Carlo footprint makes beams and occluder edges stable over motion.
        start += (rng.random(start.shape, dtype="f") - 0.5) * 0.091
        sky, light = bounce(scene, ids, albedos, start, directions, rng)
        lum = sky.mean(axis=1)
        coeff = arr[k].reshape(-1, 6, 4)
        coeff[:, 0, :3] = sky.reshape(-1, N, 3).mean(axis=1)
        coeff[:, 1, :3] = 2 * (directions * lum[:, None]).reshape(-1, N, 3).mean(axis=1)
        coeff[:, 2:, :3] = light.reshape(-1, N, 4, 3).mean(axis=1)
        if k % 6 == 0:
            print("Radiance slice", k, "of", D, flush=True)
    filtered = gaussian_filter(arr, (0.57, 0.43, 0.57, 0, 0))
    filtered[..., 1, :3] = 0.5 + 0.319 * filtered[..., 1, :3] / np.maximum(
        0.095, filtered[..., 0, :3].mean(axis=-1, keepdims=True)
    )
    filtered[..., 0, :3] = np.sqrt(filtered[..., 0, :3])
    filtered[..., 2:, :3] = np.sqrt(np.maximum(0, filtered[..., 2:, :3] * 2.5))
    src = np.round(np.clip(filtered.transpose(0, 3, 1, 2, 4), 0, 1) * 255).astype("uint8")
    binary = src.tobytes()
    dest = MAPS / "courtyard.bin"
    dest.write_bytes(gzip.compress(binary, compresslevel=6, mtime=0))


if __name__ == "__main__":
    start = time.time()
    triangles, mat_ids, colors = scene_data(Path(sys.argv[1]))
    print(len(triangles), "triangles", flush=True)
    courtyard = rtcore_scene.EmbreeScene()
    mesh = TriangleMesh(courtyard, triangles)
    for bake in (paving, walls):
        bake(courtyard)
        print(bake.__name__, round(time.time() - start, 2), flush=True)
    transport(courtyard, mat_ids, colors)
    print("Done", round(time.time() - start, 2))
