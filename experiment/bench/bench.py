"""The same measurement in Python (fewer steps, it is slower).   python3 bench.py FOLDER_WITH_drip.py"""
import sys, time
from math import sqrt
def player(s, hold):
    if hold > 0: return 1, hold - 1
    if s[5] != 1.0: return 0, 0
    P = [s[p:p + 8] for p in range(32, 128, 8)]
    A = next((p for p in P if s[2] + 14 > p[0] and s[2] - 14 < p[1] and p[2] == s[3]), None)
    B = A and min((p for p in P if p[0] >= A[1]), default=None)
    if not B: return 0, 0
    if A[3] == 1.0 and 0 < A[4] - s[2] < 0.3 * s[6]: return 1, 20
    reach = s[6] * (560 / 1200 + sqrt(2 * (560 * 560 / 2400 - (B[2] - A[2])) / 2200))
    return (1, 50) if s[2] >= A[1] - (reach - (B[0] - A[1])) / 2 else (0, 0)
def bench(drip, n=100_000, rounds=7):
    s = [0.0] * 320; held = []; hold = 0; want = 0; games = 0; seed = 1; drip.drip_init(s, seed, 0)
    for _ in range(n):
        h, hold = player(s, hold); held.append(h); drip.drip_step(s, h)
        if s[1] == 2.0 or s[0] > 200: want += s[9]; games += 1; hold = 0; seed += 1; drip.drip_init(s, seed, 0)
    r = []
    for _ in range(rounds):
        total = 0; seed = 1; drip.drip_init(s, seed, 0); t = time.perf_counter()
        for h in held:
            drip.drip_step(s, h)
            if s[1] == 2.0 or s[0] > 200: total += s[9]; seed += 1; drip.drip_init(s, seed, 0)
        r.append((time.perf_counter() - t) * 1e9 / n); assert total == want, "replay differs"
    r.sort(); return f"{r[0]:.0f} {r[len(r) // 2]:.0f} ns per step  ({games} games, {n // max(games, 1)} steps each, mean score {want / max(games, 1):.0f})"
if __name__ == "__main__":
    sys.dont_write_bytecode = True; sys.path.insert(0, sys.argv[1]); import drip; print(bench(drip))
