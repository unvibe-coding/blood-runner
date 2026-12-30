"""Lets the Node tests call drip.py. Reads: command, a, b, 320 f64. Answers: 320 f64."""
import struct, sys
from array import array
import drip

def main(inp, out):
    head = struct.Struct("<III")
    while True:
        h = inp.read(12)
        if len(h) < 12:
            return
        cmd, a, b = head.unpack(h)
        state = array("d", inp.read(2560)).tolist()
        if cmd == 0:
            drip.drip_init(state, a, b)
        else:
            drip.drip_step(state, a)
        if len(state) != 320:
            raise SystemExit("state must keep its 320 numbers")
        out.write(array("d", state).tobytes())
        out.flush()

with open(sys.argv[1], "rb") as i, open(sys.argv[2], "wb") as o:
    main(i, o)
