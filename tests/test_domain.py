import copy
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src/python"))
from domain import GameState, Mission, SolutionValidator
from game import Game

MISSIONS = json.loads((ROOT / "content/missions.json").read_text())


class DomainTests(unittest.IsolatedAsyncioTestCase):
    def test_save_contract(self):
        state = GameState(started=True, completed=9, current=4, pilot="brown", crew_ids=[1,2,4,6,11], intro_seen=True)
        self.assertEqual(GameState.restore(state.pack(), 9), state)
        for changes in [{"completed": 11}, {"current": False}, {"pilot":"chen"}, {"started":False}, {"intro_seen":False}]:
            changed = state.pack()
            changed["state"].update(changes)
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                GameState.restore(changed,9)

    def test_migrate_legacy_saves(self):
        for completed in range(11):
            current = min(completed + 1, 10)
            state = GameState(started=True, completed=completed,current=current,
                              intro_seen=True,pilot="wilson" if completed == 10 else "")
            payload = state.pack()
            payload["version"] = 1
            payload["roster"] = "ares-13-v1"
            del payload["state"]["crew_ids"]
            for key in ("tour_seen", "intro_frame", "pending_film", "volume"):
                del payload["state"][key]
            new = GameState.restore(payload,9)
            self.assertEqual((new.completed,new.current,new.pilot),
                             (max(0,completed-1),max(1,current-1),"brown" if completed==10 else ""))
            self.assertEqual(GameState.restore(new.pack(),9),new)

    def test_version_two_and_cinematic_saves(self):
        state = GameState(started=True, current=4, completed=3, intro_seen=True, tour_seen=True)
        old = state.pack()
        old["version"] = 2
        for key in ("intro_frame", "pending_film", "volume"):
            del old["state"][key]
        self.assertEqual(GameState.restore(old, 9), state)
        unfinished = copy.deepcopy(old)
        unfinished["state"].update(current=1, completed=0, intro_seen=False)
        self.assertFalse(GameState.restore(unfinished, 9).tour_seen)
        state.current, state.pending_film = 3, 3
        self.assertEqual(GameState.restore(state.pack(), 9), state)
        for changes in ({"pending_film": 6}, {"intro_frame": 7}, {"volume": 101}):
            bad = state.pack()
            bad["state"].update(changes)
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                GameState.restore(bad, 9)

    async def test_locked_missions_and_invalid_import(self):
        game = Game(MISSIONS,None)
        await game.command("new")
        with self.assertRaises(ValueError):
            await game.command("select",2)
        before = game.state.pack()
        with self.assertRaises(ValueError):
            await game.command("import",{"format":"other"})
        self.assertEqual(before,game.state.pack())

    def test_validator_multiplicity_null_types_and_order(self):
        mission = Mission(MISSIONS[1],None)
        columns = [["role",25]]
        data = {"columns":columns,"rows":[[None],["Pilot"],["Pilot"]]}
        report = {"sources":["role"],"distinct":False,"sets":[{"expected":data,"actual":copy.deepcopy(data)}]}
        actual = report["sets"][0]["actual"]
        actual["rows"].reverse()
        validator = SolutionValidator()
        self.assertEqual(validator.assess(mission,report)["status"],"pass")
        mission.data = dict(mission.data, ordered=True)
        self.assertEqual(validator.assess(mission,report)["status"],"review")
        mission.data["ordered"] = False
        actual["rows"] = [[None],[None],["Pilot"]]
        self.assertEqual(validator.assess(mission,report)["status"],"review")
        actual["rows"] = data["rows"]
        actual["columns"] = [["role",23]]
        self.assertEqual(validator.assess(mission,report)["status"],"review")

    def test_applicant_selection_and_warehouse_edges(self):
        from collections import Counter
        applicants = json.loads((ROOT / "content/roster.json").read_text())
        self.assertEqual(Counter(r[2] for r in applicants), {
            "Engineer":5,"Pilot":4,"Scientist":4,"Doctor":3,"Architect":2,
            "Teacher":2,"Journalist":1,"Biologist":2,"Cook":2})
        eligible = [r for r in applicants if r[3]>=8 and r[4] and r[5]=="cleared"]
        flight = [r[1] for r in eligible if r[2] in ("Engineer","Scientist","Doctor","Pilot")]
        self.assertEqual(set(flight),{"Alex Chen","Sarah Miller","Oliver Brown","Maya Reyes","Daniel Kim"})
        self.assertGreater(len(eligible),len(flight))
        self.assertEqual({r[5] for r in applicants},{"cleared","pending","rejected"})
        items = json.loads((ROOT / "content/engineering.json").read_text())["warehouse"]
        self.assertTrue({0,29,30,84,85,95,96,100} <= {r[2] for r in items})
        self.assertTrue({"NS","NS2","NS7","NS12"} <= {r[3] for r in items})
        self.assertTrue(any("Solar" in row[0][1:] for row in items))
        for name,_,_,_ in items:
            if name != "Circuit Board":
                self.assertTrue((ROOT / "public/art/equipment" / (name.lower().replace(" ","-")+".png")).is_file())

    def test_ambiguous_recipes_do_not_produce_stock(self):
        from engineering import RecipeBook
        recipes = [dict(product=part,material="Glass",quantity=n) for part,n in [("Lens",1),("Window",2)]]
        product, quantity, message = RecipeBook(recipes).match([dict(material="Glass",quantity=2)],{"Glass":2})
        self.assertEqual((product,quantity),(None,0))
        self.assertIn("more than one recipe",message)

    def test_content_references(self):
        guide = json.loads((ROOT / "content/guide.json").read_text())
        self.assertEqual([m["id"] for m in MISSIONS],list(range(1,10)))
        for m in MISSIONS:
            self.assertTrue((ROOT / "public/art" / (m["scene"]+".png")).is_file())
            self.assertTrue((ROOT / "public/art" / (m["speaker"]+".png")).is_file())
            self.assertEqual(guide[m["guide"]-1]["id"],m["guide"])
            if m["solution"]:
                self.assertEqual(len(m["hints"]),3)
                self.assertNotIn(m["solution"], m["hints"])
                self.assertTrue(guide[m["guide"]-1]["result"])
                self.assertNotEqual(guide[m["guide"]-1]["example"],m["solution"])

        engineering = json.loads((ROOT / "content/engineering.json").read_text())
        for mission in engineering["missions"]:
            with self.subTest(mission=mission["title"]):
                hints = mission["hints"]
                steps = hints if isinstance(hints[0], list) else [hints]
                self.assertEqual(len(steps), len(mission["objectives"]))
                for group in steps:
                    self.assertEqual(len(group), 3)
                    self.assertTrue(all(group))
                for field in ("explanation", "syntax", "example", "result"):
                    self.assertTrue(mission[field])
