"""Liftoff rules. Only the worker supplies evidence from successful SQL."""
import json
from decimal import Decimal


class Transit:
    last = {"opening": 2, "departure": 0, "crossing": 0, "approach": 0, "ending": 1}
    gates = {2: "departure", 5: "crossing", 6: "approach", 7: "ending"}

    @staticmethod
    def launch(crew, yard, ship):
        if (len(crew) != 6 or not yard or not yard["done"] or not yard["passed"]
                or yard["mission"] != 12 or len(ship) != 3
                or not all(r["installed"] and r["verified"] for r in ship)
                or (yard.get("airlock") and not yard.get("pressurePassed"))):
            raise ValueError("invalid")
        return dict(mission=1, slot=0, passed=False, done=False, stage=-1,
                    scene="opening", frame=0, high=0, seen=[], reports=[],
                    crew=crew, systems=[r["system"] for r in ship], receiverReady=False)

    @classmethod
    def film(cls, s, gate, high, frame, ack):
        if (not s["scene"] or gate != s["scene"] or type(ack) is not bool
                or type(high) is not int or type(frame) is not int
                or not 0 <= frame <= high <= cls.last[gate] or high < s["high"]
                or (not ack and not high)
                or (ack and frame != cls.last[gate])):
            raise ValueError("invalid")
        s.update(high=high, frame=frame)
        if gate == "opening" and high == 2:
            s["stage"] = 0
        if gate == "ending" and high == 1:
            if not s.get("beacon") or not s["receiverReady"]:
                raise ValueError("invalid")
            s["stage"] = 3
        if ack:
            if gate == "departure":
                s["stage"] = 1
            s["seen"].append(gate)
            s.update(scene=None, frame=0, high=0, done=gate == "ending")

    @staticmethod
    def report(s, rows):
        i = s["slot"]
        if s["scene"] or s["passed"] or i != len(s["reports"]) or not rows:
            raise ValueError("invalid")
        if i in (5, 6):
            rows.sort(key=lambda r: int(r[0]))
        s["reports"].append(rows)
        if i == 2:
            s["link"] = int(rows[0][0]) >= 2
        if i == 3:
            s["powered"] = int(rows[0][0]) >= 16
        if i == 4:
            _, low, high = map(Decimal, rows[0])
            s["receiverReady"] = s["link"] and s["powered"] and 15 <= low <= high <= 25
        if i == 7:
            if not s["receiverReady"] or s["stage"] != 2:
                raise ValueError("invalid")
            s["beacon"] = rows[0]
        if i == 5:
            s["slot"] += 1
        else:
            s["passed"] = True

    @classmethod
    def advance(cls, s):
        if not s["passed"] or s["scene"] or s["done"]:
            raise ValueError("invalid")
        n = s["mission"]
        if n >= 5 and not s["receiverReady"]:
            raise ValueError("invalid")
        if n == 6:
            s["stage"] = 2
        s["scene"] = cls.gates.get(n)
        if n != 7:
            s.update(mission=n+1, slot=s["slot"]+1, passed=False)


def transit_decision(payload):
    state, action, *args = json.loads(payload)
    if action == "start" and not state:
        state = Transit.launch(*args)
    elif state and not state["done"]:
        {"scene": Transit.film, "pass": Transit.report, "next": Transit.advance}[action](state, *args)
    else:
        raise ValueError("invalid")
    return json.dumps(state)
