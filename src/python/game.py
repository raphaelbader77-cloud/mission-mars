"""One Game owns a chapter, a player state and the story characters."""
from domain import Character, Chapter, GameState, Mission


class Game:
    def __init__(self, definitions, reader, saved=None):
        self.chapter = Chapter(definitions, reader)
        self.total = len(self.chapter.missions)
        self.state = GameState.restore(saved, self.total) if saved else GameState()
        people = [
            ("morgan","Dr. Elena Morgan","Mission Director"), ("nova","NOVA","Onboard Intelligence"),
            ("player","Player","Mission Systems Officer"), ("miller","Sarah Miller","Engineer"),
            ("chen","Alex Chen","Engineer"), ("reyes","Maya Reyes","Scientist"),
            ("kim","Daniel Kim","Doctor"), ("brown","Oliver Brown","Pilot"), ("wilson","James Wilson","Pilot")]
        self.people = {p[0]: Character(*p) for p in people}

    def snapshot(self):
        state = self.state
        crew = ["player"] + [{1:"chen",2:"miller",4:"reyes",6:"kim",11:"brown"}[i] for i in state.crew_ids]
        return dict(state.pack()["state"], crew=[vars(self.people[k]) for k in crew],
                    learned=list(range(1, state.completed + 1)), total=self.total,
                    characters={k: vars(person) for k, person in self.people.items()})

    async def command(self, action, value=None):
        s = self.state
        if action in ("new","reset"):
            self.state = GameState(started=action == "new", sound=s.sound, motion=s.motion, volume=s.volume)
        elif action == "intro":
            if not s.started:
                raise ValueError("Start a game first.")
            s.intro_seen = True
        elif action == "tour-done":
            if s.intro_seen:
                s.tour_seen = True
        elif action == "frame":
            if not s.started or s.intro_seen or type(value) != int or not 0 <= value <= 6:
                raise ValueError("Invalid archive frame.")
            s.intro_frame = value
        elif action == "film-done":
            if not s.pending_film:
                raise ValueError("No transmission is pending.")
            s.current = min(self.total, s.pending_film + 1)
            s.pending_film = 0
        elif action == "volume":
            if type(value) != int or not 0 <= value <= 100:
                raise ValueError("Invalid music volume.")
            s.volume = value
        elif action == "select":
            if type(value) != int or not s.started or not 1 <= value <= min(self.total, s.completed + 1):
                raise ValueError("Complete the preceding assignment to open this mission.")
            if s.pending_film and value > s.pending_film:
                raise ValueError("Open the pending transmission before the next operation.")
            s.current = value
        elif action == "restart-reports":
            if s.current != self.total:
                raise ValueError("No active crew challenge.")
            s.final_reports = 0
        elif action == "attempt":
            if not s.started or not s.intro_seen:
                raise ValueError("Complete the briefing first.")
            mission = self.chapter.missions[s.current]
            if mission.data.get("reports"):
                reports = mission.data["reports"]
                report_id = value.get("report") if isinstance(value, dict) else None
                index = next((i for i, r in enumerate(reports) if r["id"] == report_id), None)
                if index is None or (index == 2 and s.final_reports & 3 != 3):
                    raise ValueError("Complete the two crew reports before signing the manifest.")
                objective = Mission(dict(mission.data, **reports[index]), mission.reader)
                answer = await objective.attempt(value["sql"])
                if index < 2 and answer["status"] == "pass":
                    s.final_reports |= 1 << index
                    return dict(answer, status="partial", message="Report filed with the director.")
                if index == 2 and answer["status"] == "pass":
                    s.final_reports |= 4
            else:
                sql = value.get("sql") if isinstance(value, dict) else value
                answer = await mission.attempt(sql)
            if answer["status"] == "pass" and s.current == s.completed + 1:
                s.completed += 1
                if s.completed in (3, 6, self.total):
                    s.pending_film = s.completed
                if s.completed == self.total:
                    ids = {person.name: key for key, person in
                           [(1,self.people["chen"]), (2,self.people["miller"]), (4,self.people["reyes"]),
                            (6,self.people["kim"]), (11,self.people["brown"])]}
                    rows = answer["preview"]["rows"]
                    selected = sorted(ids[row[0]] for row in rows if row[0] in ids)
                    if selected != sorted(ids.values()) or len(rows) != 5:
                        raise ValueError("Invalid crew selection.")
                    s.crew_ids = selected
                    s.pilot = "brown"
            return answer
        elif action == "settings":
            if not isinstance(value, dict) or not set(value) <= {"sound","motion"} or any(type(v) != bool for v in value.values()):
                raise ValueError("Unknown setting.")
            for key, enabled in value.items():
                setattr(s, key, enabled)
        elif action == "import":
            self.state = GameState.restore(value, self.total)
        elif action == "export":
            return self.state.pack()
        elif action != "status":
            raise ValueError("Unknown flight command.")
        return None

