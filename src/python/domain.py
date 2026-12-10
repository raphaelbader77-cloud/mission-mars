"""Python domain objects. These classes also run in the team's desktop Python."""
from collections import Counter
from dataclasses import dataclass, fields, field
import json


@dataclass(frozen=True)
class Character:
    key: str
    name: str
    role: str


class Mission:
    def __init__(self, definition, reader):
        self.data = definition
        self.number = definition["id"]
        self.reader = reader

    def validate_focus(self, inspection):
        if self.data["requiresDistinct"] and not inspection["distinct"]:
            return "Use DISTINCT in this lesson so repeated roles collapse to one record."
        return ""

    async def attempt(self, input_sql):
        target = self.data["solution"]
        report = await self.reader(input_sql, target)
        return SolutionValidator().assess(self, report)


class Chapter:
    def __init__(self, definitions, reader):
        self.missions = {}
        for item in definitions:
            self.missions[item["id"]] = Mission(item, reader)


class SolutionValidator:
    @staticmethod
    def records(rows):
        # The encoding distinguishes true from 1, preserves NULL and duplicate rows.
        return [json.dumps(row, separators=(",", ":"), ensure_ascii=False) for row in rows]

    def assess(self, mission, report):
        if "error" in report:
            return {"status": report["kind"], "message": report["error"], "help": report.get("help", "")}
        explanation = mission.validate_focus(report)
        preview = report["sets"][0]["actual"]
        for dataset in report["sets"]:
            actual, expected = dataset["actual"], dataset["expected"]
            expected_cols = [name for name, _ in expected["columns"]]
            if report["sources"] != expected_cols:
                explanation = "Check the fields you selected and their order. The roster transmission needs " + ", ".join(expected_cols) + "."
                break
            if [x[1] for x in actual["columns"]] != [x[1] for x in expected["columns"]]:
                explanation = "The returned field types differ from the expected roster types."
                break
            a, b = self.records(actual["rows"]), self.records(expected["rows"])
            if len(a) != len(b) or (a != b if mission.data["ordered"] else Counter(a) != Counter(b)):
                if dataset is report["sets"][0]:
                    explanation = f"Your query ran and returned {len(a)} rows. The mission needs {len(b)}. Check each condition, including its boundary."
                    if len(a) == len(b):
                        explanation = "The row count matches, but some candidates differ. Check which people your filter includes."
                else:
                    explanation = "The roster matches today, but the rule fails on a second training roster. Check the requested conditions, not candidate IDs."
                break
        return {"status": "review" if explanation else "pass",
                "message": explanation or mission.data["reward"], "preview": preview}


@dataclass
class GameState:
    started: bool = False
    current: int = 1
    completed: int = 0
    pilot: str = ""
    sound: bool = True
    motion: bool = True
    intro_seen: bool = False
    tour_seen: bool = False

    intro_frame: int = 0
    pending_film: int = 0
    volume: int = 40

    crew_ids: list = field(default_factory=list)
    final_reports: int = 0

    def pack(self):
        return {"format": "mission-mars", "version": 3, "roster": "ares-25-v2",
                "state": {f.name: getattr(self, f.name) for f in fields(self)
                          if f.name != "final_reports" or self.final_reports}}

    @classmethod
    def restore(cls, payload, total):
        if not isinstance(payload, dict) or payload.get("format") != "mission-mars" or type(payload.get("version")) is not int or payload["version"] not in (1, 2, 3) or payload.get("roster") not in ("ares-13-v1", "ares-25-v2"):
            raise ValueError("This file is not a supported Mission Mars save.")
        raw = payload.get("state")
        legacy = payload["version"] == 1
        if legacy and isinstance(raw, dict):
            raw = dict(raw, tour_seen=raw.get("intro_seen", False))
        if payload["version"] < 3 and isinstance(raw, dict):
            raw = dict(raw, intro_frame=0, pending_film=0, volume=40)
            # Older games could inherit a tutorial flag from a previous playthrough.
            if raw.get("intro_seen") is False and "tour_seen" in raw:
                raw["tour_seen"] = False
        if isinstance(raw, dict):
            raw = {"final_reports": 0, "crew_ids": [], **raw}
            if payload["roster"] == "ares-13-v1":
                raw["final_reports"] = 0
        defaults = cls()
        if not isinstance(raw, dict) or set(raw) != {f.name for f in fields(cls)}:
            raise ValueError("The save is incomplete.")
        for f in fields(cls):
            if type(raw[f.name]) is not type(getattr(defaults, f.name)):
                raise ValueError("The save contains an invalid field.")
        state = cls(**raw)
        if state.final_reports not in (0, 1, 2, 3, 7) or (state.final_reports and state.completed < total - 1) or (state.final_reports == 7 and state.completed != total):
            raise ValueError("Invalid crew reports.")
        if not 0 <= state.intro_frame <= 6 or not 0 <= state.volume <= 100:
            raise ValueError("Invalid cinematic settings.")
        if state.pending_film and (state.pending_film not in (3, 6, total) or state.pending_film != state.completed or state.current > state.pending_film):
            raise ValueError("Invalid pending transmission.")
        if legacy:
            if not (0 <= state.completed <= total+1 and 1 <= state.current <= min(total+1,state.completed+1)):
                raise ValueError("Invalid legacy mission sequence.")
            state.current = max(1,state.current-1)
            state.completed = max(0,state.completed-1)
        if not (0 <= state.completed <= total and 1 <= state.current <= min(total, state.completed + 1)):
            raise ValueError("The save contains an invalid mission sequence.")
        if not state.started and (state.completed or state.intro_seen or state.intro_frame):
            raise ValueError("The save contains inconsistent progress.")
        if state.completed and not state.intro_seen:
            raise ValueError("The briefing flag is inconsistent.")
        if state.pilot not in (["brown", "wilson"] if state.completed == total else [""]):
            raise ValueError("The flight crew is inconsistent with the mission log.")
        canonical = [1, 2, 4, 6, 11]
        if payload["roster"] == "ares-13-v1" and state.completed == total:
            state.crew_ids, state.pilot = canonical, "brown"
        if any(type(i) is not int for i in state.crew_ids) or state.crew_ids != (canonical if state.completed == total else []):
            raise ValueError("Invalid crew selection.")
        if state.completed == total and state.pilot != "brown":
            raise ValueError("Invalid crew selection.")
        return state

