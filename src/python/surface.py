"""Surface progress is derived from validated SQL evidence and scene cursors."""
import json


class Surface:
    gates = {1: "landing", 5: "workshop", 7: "sheltered", 11: "sprout", 15: "home"}
    last = {"valley": 0, "landing": 1, "sheltered": 0, "storm": 0, "sprout": 0, "workshop": 0, "home": 4}

    @staticmethod
    def enter(s, chapter, trip):
        if chapter == 4 and not s and trip["done"] and trip["beacon"] and len(trip["crew"]) == 6:
            s = dict(reports=[], seen=[], crew=trip["crew"], beacon=trip["beacon"])
        elif chapter != 5 or not s or s["chapter"] != 4 or not s["done"] or not s.get("base"):
            raise ValueError("invalid")
        s.update(chapter=chapter, mission=1, slot=0 if chapter == 4 else 8,
                 scene="valley" if chapter == 4 else "storm",
                 done=False, passed=False, frame=0, high=0)
        return s

    @classmethod
    def scene(cls, s, gate, high, frame, ack):
        if (not gate or gate != s["scene"] or type(ack) is not bool
                or type(frame) is not int or type(high) is not int
                or not 0 <= frame <= high <= cls.last[gate] or high < s["high"]
                or (ack and frame != cls.last[gate]) or (not ack and not high)):
            raise ValueError("invalid")
        s.update(frame=frame, high=high)
        if ack:
            s["seen"].append(gate)
            s.update(scene=None, frame=0, high=0, done=gate in ("home", "sheltered"))

    @staticmethod
    def report(s, preview):
        i = s["slot"]
        rows = preview["rows"]
        if s["scene"] or s["passed"] or not rows or i != len(s["reports"]):
            raise ValueError("invalid")
        if i == 1:
            s["site"] = rows[0]
        elif i == 7:
            s["base"] = rows[0]
        elif i == 9:
            s["budget"] = int(rows[0][0])
        elif i == 11:
            s["trials"] = [name for name, energy in rows if int(energy) <= s["budget"]]
            if len(s["trials"]) != len(rows):
                raise ValueError("invalid")
        elif i == 15:
            name, food, water = rows[0]
            if name not in s["trials"] or int(food) < len(s["crew"]) or int(water) < 2 * len(s["crew"]):
                raise ValueError("invalid")
            s["harvest"] = rows[0]
        s["reports"].append(preview)
        s["passed"] = True

    @classmethod
    def advance(cls, s):
        if s["scene"] or not s["passed"]:
            raise ValueError("invalid")
        i = s["slot"]
        s["scene"] = cls.gates.get(i)
        if i not in (7, 15):
            s.update(mission=s["mission"]+1, slot=i+1, passed=False)


def surface_decision(payload):
    state, action, *args = json.loads(payload)
    if action == "match":
        rows = args[0]
        return json.dumps(RecipeBook(rows["recipes"]).match(
            rows["crafting"], Inventory.stock(rows["inventory"])))
    if action == "enter":
        state = Surface.enter(state, *args)
    elif state and not state["done"]:
        {"scene": Surface.scene, "pass": Surface.report, "next": Surface.advance}[action](state, *args)
    else:
        raise ValueError("invalid")
    return json.dumps(state)
