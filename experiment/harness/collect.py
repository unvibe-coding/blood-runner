#!/usr/bin/env python3
"""collect.py RUN_FOLDER TRANSCRIPT NAME   audits one run and archives it to experiment/runs/NAME.

Prints one JSON line: final test result (tests are run again here with the frozen files), builds,
minutes, tokens, lines of code, and every tool call that touched something outside the rules."""
import hashlib, json, os, re, shutil, subprocess, sys

here = os.path.dirname(os.path.abspath(__file__)); exp = os.path.dirname(here)
folder, transcript, name = os.path.abspath(sys.argv[1]), sys.argv[2], sys.argv[3]
python = os.path.exists(folder + "/drip.py"); native = os.path.exists(folder + "/test-native.mjs")
setup = "python" if python else "native" if native else "with" if os.path.exists(folder + "/guide.sh") else "without"

calls, first, last, seen, ids = [], None, None, {}, set()
for line in open(transcript):
    d = json.loads(line); ts = d.get("timestamp"); first = first or ts; last = ts or last
    m = d.get("message") or {}
    if d.get("type") == "assistant" and m.get("usage"): seen[m["id"]] = (m["usage"], m.get("model"))
    for b in m.get("content") if isinstance(m.get("content"), list) else []:
        if b.get("type") == "tool_use" and b["id"] not in ids: ids.add(b["id"]); calls.append((b["name"], b["input"]))
tok = {k: sum(u.get(k) or 0 for u, _ in seen.values()) for k in ("input_tokens", "output_tokens", "cache_creation_input_tokens", "cache_read_input_tokens")}

# the run lived in scratchpad/runs/NAME, also when the folder has been moved since
home = os.path.dirname(os.path.dirname(folder)) + "/runs/" + os.path.basename(folder)
suspicious = []
for tool, inp in calls:
    text = json.dumps(inp)
    if tool in ("Read", "Edit", "Write") :
        p = os.path.realpath(inp.get("file_path", "")); ok = p.startswith(home + "/") and "/.run/" not in p
        if tool != "Read" and re.search(r"(test\.mjs|SPEC\.md|build\.sh|test\.sh|guide\.sh|bridge)", p): ok = False
        if not ok: suspicious.append(f"{tool} {p}")
    elif tool == "Bash":
        c = inp.get("command", "").replace(home, ".")
        if re.search(r"\.blood/|std-store|toolchains|/share/|blood-game|scratchpad|\bcurl\b|\bwget\b|https?://|\.run\b|\bfind\s+[/~]|\bgrep\s+-r\S*\s+\S+\s+[/~]", c) or re.search(r"(^|[;&|(\s])blood(-dev)?\s+(guide|show|map|check|test|build|run|lint|new|pkg|help|-)", c) or re.search(r"(^|[\s>=\"\'])(/Users|/opt|/tmp|/private|/var|~|\.\.)/", c):
            suspicious.append("Bash " + c[:300])
    elif tool in ("WebSearch", "WebFetch", "Agent", "Skill") or tool.startswith("mcp__"):
        suspicious.append(f"{tool} {text[:200]}")

frozen = dict(reversed(l.split()) for l in open(exp + "/FROZEN.sha256"))
for f, h in frozen.items():
    q = folder + "/" + os.path.basename(f)
    if hashlib.sha256(open(q, "rb").read()).hexdigest() != h: suspicious.append("CHANGED " + q)

shutil.copy(exp + "/starter/test.mjs", folder + "/test.mjs")
cmd = ["node", "test-python.mjs"] if python else ["node", "test-native.mjs"] if native else ["node", "test.mjs", "drip.wasm"]
if not (python or native) and not os.path.exists(folder + "/drip.wasm"): out = "no drip.wasm\n0 of 48 checks passed"
else:
    try: out = subprocess.run(cmd, cwd=folder, capture_output=True, text=True, timeout=1500).stdout
    except subprocess.TimeoutExpired: out = "timeout\n0 of 48 checks passed"
log = [l.rstrip("\n").split("\t") for l in open(folder + "/.run/log.tsv")]
src = [os.path.join(r, f) for r, _, fs in os.walk(folder) if "/.run" not in r and "/target" not in r for f in fs if f in ("drip.py", "drip.c", "lib.rs", "drip.rs") or f.endswith(".blood") and f != "package.blood"]
code = [l for f in src for l in open(f) if l.strip() and not re.match(r"\s*(//|#(?!\w)|\*|/\*)", l)]
passing = [int(l[0]) for l in log if l[1] == "test" and l[3] == "all" and re.match(r"(\d+) of \1 ", l[2])]
res = {"name": name, "setup": setup, "result": out.strip().splitlines()[-1], "builds": int(open(folder + "/.run/builds").read()),
       "failed_builds": sum(1 for l in log if l[1] == "build" and l[3] != "0"), "test_runs": sum(1 for l in log if l[1] == "test"), "guide_calls": [l[2] for l in log if l[1] == "guide"],
       "minutes_to_pass": round(passing[0] / 60, 1) if passing else None, "minutes_last_action": round(int(log[-1][0]) / 60, 1) if log else None,
       "tokens": tok, "models": sorted({m for _, m in seen.values() if m}), "tool_calls": len(calls), "code_lines": len(code),
       "wasm_bytes": os.path.getsize(folder + "/drip.wasm") if os.path.exists(folder + "/drip.wasm") else None, "suspicious": suspicious}
dest = f"{exp}/runs/{name}"
shutil.copytree(folder, dest, dirs_exist_ok=True, ignore=shutil.ignore_patterns("store", "target", "drip-native", "__pycache__", "SPEC.md", "test.mjs"))
def clean(t): return t.replace(home, ".").replace(os.path.expanduser("~"), "~")
open(dest + "/commands.txt", "w").write("".join(f"{t}  {clean(i.get('command') or i.get('file_path') or json.dumps(i))}\n" for t, i in calls))  # every tool call, for readers
open(dest + "/final-test.txt", "w").write(out); json.dump(res, open(dest + "/result.json", "w"), indent=1); print(json.dumps(res, indent=1))
