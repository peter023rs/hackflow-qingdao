"""Generate static PBR parts and a compact, quantized GLB for Three.js."""

import json
import struct
import sys
from pathlib import Path

import numpy as np
from body import CONFIG, Coachwork, unit
from wheels import Wheel


class Export:
    def __init__(self):
        self.data = bytearray()
        self.gltf = {
            "asset": {
                "version": "2.0",
                "generator": "Qingdao courtyard vehicle surfaces",
            },
            "scene": 0,
            "scenes": [{"nodes": []}],
            "nodes": [],
            "meshes": [],
            "buffers": [],
            "bufferViews": [],
            "accessors": [],
            "extensionsUsed": ["KHR_mesh_quantization"],
            "extensionsRequired": ["KHR_mesh_quantization"],
        }

    def add(self, key, item):
        target = self.gltf[key]
        target.append(item)
        return len(target) - 1

    def buffer(self, d, component, size, count, kind, normalized=False, stride=0, bounds=None):
        assert len(self.data) % 4 == 0
        start = len(self.data)
        self.data.extend(d.tobytes())
        view = {
            "buffer": 0,
            "byteOffset": start,
            "byteLength": len(self.data) - start,
            "target": 34963 if kind == "SCALAR" else 34962,
        }
        self.data.extend(b"\x00" * (-len(self.data) % 4))
        if stride:
            view["byteStride"] = stride
        val = {
            "bufferView": self.add("bufferViews", view),
            "componentType": component,
            "count": count,
            "type": kind,
        }
        if normalized:
            val["normalized"] = True
        if bounds is not None:
            val["min"] = bounds.min(0).tolist()
            val["max"] = bounds.max(0).tolist()
        return self.add("accessors", val)

    def pack(self, name, model, ao):
        total = 0
        for kind, (pos, normal, tri, color) in model.bake(ao).items():
            # 90 micron position units preserve trim and seals under glancing light.
            assert np.max(abs(pos)) < 3.0, (name, kind)
            normal = unit(normal)
            normal[np.linalg.norm(normal, axis=1) < 1.0e-7] = [0, 1, 0]
            v = np.rint(pos * (32767 / 3)).astype("i2")
            n = np.rint(normal * 32767).astype("i2")
            c = np.rint(np.clip(color, 0.0, 1.0) * 255).astype("u1")
            _, keepers, reverse = np.unique(
                np.column_stack((v, n, c)),
                axis=0,
                return_index=True,
                return_inverse=True,
            )
            reverse = reverse.ravel()
            v = v[keepers]
            n = n[keepers]
            c = c[keepers]
            k = len(v)
            assert k < 65535
            f = reverse[tri].astype("u2")
            f = f[(f[:, 0] != f[:, 1]) & (f[:, 0] != f[:, 2]) & (f[:, 1] != f[:, 2])]
            total += len(f)
            pad = np.zeros((k, 1), "i2")
            attrs = {
                "POSITION": self.buffer(np.hstack((v, pad)), 5122, 3, k, "VEC3", True, 8, v),
                "NORMAL": self.buffer(np.hstack((n, pad)), 5122, 3, k, "VEC3", True, 8),
                "COLOR_0": self.buffer(
                    np.hstack((c, np.full((k, 1), 255, "u1"))),
                    5121,
                    3,
                    k,
                    "VEC3",
                    True,
                    4,
                ),
            }
            indices = self.buffer(f, 5123, 1, f.size, "SCALAR")
            label = name + "_" + kind
            mesh = self.add(
                "meshes",
                {
                    "name": label,
                    "primitives": [{"attributes": attrs, "indices": indices}],
                },
            )
            self.gltf["scenes"][0]["nodes"].append(
                self.add("nodes", {"name": label, "mesh": mesh, "scale": [3.0, 3.0, 3.0]})
            )
        print(name, total, round(len(self.data) / 1.0e6, 3), flush=True)

    def save(self, name):
        self.gltf["buffers"].append({"byteLength": len(self.data)})
        packed = json.dumps(self.gltf, separators=(",", ":")).encode()
        packed += b" " * (-len(packed) % 4)
        out = (
            struct.pack(
                "<4sIIII",
                b"glTF",
                2,
                len(packed) + len(self.data) + 28,
                len(packed),
                0x4E4F534A,
            )
            + packed
            + struct.pack("<II", len(self.data), 0x4E4942)
            + self.data
        )
        (
            Path(__file__).resolve().parents[2] / "src" / "venue" / "vehicles" / (name + ".glb")
        ).write_bytes(out)


if __name__ == "__main__":
    exp = Export()
    steps = int(sys.argv[1]) if len(sys.argv) > 1 else 72
    for c in CONFIG:
        for hi in [True, False]:
            car = Coachwork(c, hi)
            car.generate()
            exp.pack(c.slug + ("_near" if hi else "_far"), car, steps)
    for index in range(3):
        for hi in [True, False]:
            wheel = Wheel(hi)
            wheel.generate(index)
            exp.pack("rims" + str(index) + ("_near" if hi else "_far"), wheel, steps)
    exp.save("parked")
