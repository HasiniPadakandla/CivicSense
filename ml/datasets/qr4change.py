"""One-time CC BY 4.0 QR4Change subset acquisition using bounded ZIP ranges."""
import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
import csv
from hashlib import sha256
from io import BytesIO, RawIOBase
from pathlib import Path, PurePosixPath
from random import Random
import ssl
from struct import unpack_from
from time import time_ns
from zipfile import ZipFile
import zlib

import cv2
import httpx
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

ORIGIN = "https://data.mendeley.com/public-api/zip/zndzygc3p3/download/2"
SOURCE = "https://doi.org/10.17632/zndzygc3p3.2"
LICENSE = "CC BY 4.0"
GROUPS = {
    ("garbage", "yes"): ("Garbage Accumulation", 1),
    ("pothole", "yes"): ("Road Damage", 1),
    ("garbage", "no"): ("No supported issue", 0.5),
    ("pothole", "no"): ("No supported issue", 0.5),
}
MAX_BYTES = 750_000


class Archive(RawIOBase):
    def __init__(self, client):
        self.client = client
        response = client.get(ORIGIN, params={"fresh": time_ns()}, headers={"Range": "bytes=0-0"})
        if response.status_code != 206:
            raise RuntimeError(f"Dataset archive access returned {response.status_code}.")
        self.url = response.url
        self.length = int(response.headers["content-range"].rsplit("/", 1)[1])
        self.position = 0

    def seekable(self):
        return True

    def seek(self, offset, whence=0):
        self.position = (0 if whence == 0 else self.position if whence == 1 else self.length) + offset
        return self.position

    def tell(self):
        return self.position

    def range(self, start, size):
        size = min(size, self.length - start)
        if size <= 0:
            return b""
        if size > 12_000_000:
            raise RuntimeError("Archive range exceeded the configured size limit.")
        end = start + size - 1
        response = self.client.get(self.url, headers={"Range": f"bytes={start}-{end}"})
        if response.status_code != 206 or response.headers.get("content-range") != f"bytes {start}-{end}/{self.length}":
            raise RuntimeError(f"Dataset byte range failed with status {response.status_code}.")
        if len(response.content) != size:
            raise RuntimeError("Dataset byte range was incomplete.")
        return response.content

    def read(self, size=-1):
        data = self.range(self.position, self.length - self.position if size < 0 else size)
        self.position += len(data)
        return data

    def image(self, entry):
        data = self.range(entry.header_offset, entry.compress_size + 1024)
        if data[:4] != b"PK\x03\x04":
            raise RuntimeError("Invalid ZIP image header.")
        name_size, extra_size = unpack_from("<HH", data, 26)
        start = 30 + name_size + extra_size
        compressed = data[start:start + entry.compress_size]
        if len(compressed) != entry.compress_size:
            return None
        raw = zlib.decompress(compressed, -15) if entry.compress_type == 8 else compressed
        if len(raw) != entry.file_size or zlib.crc32(raw) != entry.CRC:
            raise RuntimeError("Dataset image CRC validation failed.")
        try:
            with Image.open(BytesIO(raw)) as original:
                if original.width * original.height > 25_000_000:
                    return None
                image = ImageOps.exif_transpose(original).convert("RGB")
                image.thumbnail((512, 512), Image.Resampling.LANCZOS)
                small = np.asarray(image.convert("L").resize((32, 32)), dtype=np.float32)
                coeff = cv2.dct(small)[:8, :8].flatten()[1:]
                mask = int.from_bytes(np.packbits(coeff > np.median(coeff)).tobytes(), "big")
                blob = BytesIO()
                image.save(blob, "JPEG", quality=90)
                return blob.getvalue(), mask
        except (OSError, UnidentifiedImageError, Image.DecompressionBombError):
            return None


def prepare(args):
    rng = Random(args.seed)
    with httpx.Client(verify=ssl.create_default_context(), follow_redirects=True, timeout=35) as client:
        archive = Archive(client)
        with ZipFile(archive) as zipped:
            entries = defaultdict(list)
            for entry in zipped.infolist():
                path = PurePosixPath(entry.filename)
                group = tuple(part.lower() for part in path.parts[-3:-1])
                byte_limit = 3_500_000 if group == ("garbage", "yes") else MAX_BYTES
                if group in GROUPS and len(path.parts) >= 4 and path.suffix.lower() in {".jpg", ".jpeg", ".png"} and (
                    5000 <= entry.compress_size <= byte_limit and entry.file_size <= 6_000_000
                    and entry.compress_type in {0, 8}
                ):
                    entries[group].append(entry)
        requests = [(entry, label) for group, (label, share) in GROUPS.items()
                    for entry in rng.sample(entries[group], min(len(entries[group]), int(args.per_class * share)))]
        print(f"Selected {len(requests)} images, about {sum(item.compress_size for item, _ in requests)/1_000_000:.0f} MB.", flush=True)


        def acquire(task):
            entry, label = task
            result = archive.image(entry)
            return (entry.filename, label, *result) if result else None

        with ThreadPoolExecutor(max_workers=10) as pool:
            samples = [row for row in pool.map(acquire, requests) if row]

    # Coalesce perceptual near duplicates before splitting and discard clusters
    # with conflicting labels. The source does not publish scene identifiers.
    parents = list(range(len(samples)))

    def root(index):
        while index != parents[index]:
            parents[index] = parents[parents[index]]
            index = parents[index]
        return index

    for i, first in enumerate(samples):
        for j in range(i):
            if (first[3] ^ samples[j][3]).bit_count() <= 6:
                parents[root(i)] = root(j)
    groups = defaultdict(list)
    for i, row in enumerate(samples):
        groups[root(i)].append(row)
    by_label = defaultdict(list)
    for group, rows in groups.items():
        if len(set(row[1] for row in rows)) == 1:
            by_label[rows[0][1]].append((group, rows))
    if len(by_label) != 3 or any(len(rows) < 12 for rows in by_label.values()):
        raise RuntimeError(f"Too few eligible archive images: {dict(Counter(row[1] for row in samples))}")
    args.output.mkdir(parents=True, exist_ok=True)
    manifest = []
    for label, groups in sorted(by_label.items()):
        rng.shuffle(groups)
        cutoff = round(len(groups) * .70)
        end_validation = round(len(groups) * .85)
        for index, (group, rows) in enumerate(groups):
            split = "train" if index < cutoff else "validation" if index < end_validation else "test"
            for original, _, blob, _ in rows:
                digest = sha256(blob).hexdigest()
                name = digest[:24] + ".jpg"
                if any(row[0] == name for row in manifest):
                    continue
                (args.output / name).write_bytes(blob)
                manifest.append((name, label, f"qr4change-{group}", split, f"{SOURCE} | {original}", LICENSE))
    with (args.output / "manifest.csv").open("w", encoding="utf8", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["path", "category", "group", "split", "source", "license"])
        writer.writerows(manifest)
    print(f"Wrote {len(manifest)} resized images to {args.output}.")
    print("Split counts:", dict(Counter((row[1], row[3]) for row in manifest)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("ml/datasets/local/qr4change"))
    parser.add_argument("--per-class", type=int, default=80, choices=range(20, 161), metavar="20..160")
    parser.add_argument("--seed", type=int, default=23)
    prepare(parser.parse_args())


if __name__ == "__main__":
    main()
