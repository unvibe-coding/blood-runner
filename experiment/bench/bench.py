"""The same work in Python (fewer steps, it is slower).   python3 bench.py FOLDER_WITH_drip.py"""
import sys, time
def bench(drip, n=100_000, rounds=7):
    s = [0.0] * 320; r = []; total = 0; games = 0
    for _ in range(rounds):
        seed = 1; drip.drip_init(s, seed, 0); t = time.perf_counter()
        for i in range(n):
            drip.drip_step(s, 1 if i % 97 < 45 else 0)
            if s[1] == 2.0: total += s[9]; games += 1; seed += 1; drip.drip_init(s, seed, 0)
        r.append((time.perf_counter() - t) * 1e9 / n)
    r.sort(); return f"{r[0]:.0f} {r[len(r) // 2]:.0f}  (checksum {total:.0f}, {games // rounds} games)"
if __name__ == "__main__":
    sys.path.insert(0, sys.argv[1]); import drip; print(bench(drip))
