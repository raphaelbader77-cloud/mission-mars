"""Pure chapter rules. PGlite executes SQL and commits these decisions with the save."""
import json
from collections import Counter


class Inventory:
    @staticmethod
    def stock(rows):
        return {r["material"]: r["quantity"] for r in rows}

    @staticmethod
    def delivery(before, after, material, quantity, category):
        added = [r for r in after if r not in before]
        return (len(after) == len(before) + 1 and all(r in after for r in before)
                and len(added) == 1 and {k: added[0][k] for k in ("material","quantity","category")}
                == dict(material=material, quantity=quantity, category=category))


class RecipeBook:
    def __init__(self, rows):
        self.recipes = {}
        for row in rows:
            self.recipes.setdefault(row["product"], {})[row["material"]] = row["quantity"]

    def match(self, tray, stock, batches=True):
        staged = Counter()
        for row in tray:
            amount = row["quantity"]
            if type(amount) is not int or amount <= 0:
                raise ValueError("Use a positive whole number for every ingredient.")
            staged[row["material"]] += amount
        if not staged:
            return None, 0, "Tray cleared. No inventory consumed."
        matches, possible = [], []
        for product, recipe in self.recipes.items():
            if not staged.keys() <= recipe.keys():
                continue
            possible.append(product)
            if staged.keys() != recipe.keys():
                continue
            amount = min(staged[k] // n for k, n in recipe.items())
            if amount and (batches or amount == 1) and all(staged[k] == n * amount for k,n in recipe.items()):
                matches.append((product, amount))
        if len(matches) > 1:
            return None, 0, "These ingredients match more than one recipe. Check the Recipe Book."
        if matches:
            product, amount = matches[0]
            missing = [f"{n-stock.get(k,0)} more {k}" for k,n in staged.items() if stock.get(k,0) < n]
            if missing:
                return None, 0, "Insufficient stock. You need " + ", ".join(missing) + ". Edit or clear the tray."
            return product, amount, f"{product} × {amount} manufactured."
        if possible:
            return None, 0, "Check the ingredient quantities for " + " / ".join(possible) + ". Stock is unchanged."
        return None, 0, "No matching recipe. Stock is untouched. Correct the tray with UPDATE or DELETE."


class SpacecraftAssembly:
    @staticmethod
    def install(before, after, stock, made, mission):
        changed = []
        for old, new in zip(before, after, strict=True):
            if old == new:
                continue
            system = old["system"]
            if (new != dict(old, installed=True) or old["installed"]
                    or (mission == 10 and system != "Power Module")
                    or stock.get(system, 0) < 1 or made.get(system, 0) < 1):
                raise ValueError("Installation requires the matching manufactured system in inventory.")
            changed.append(system)
        if not changed:
            raise ValueError("No new system selected for installation.")
        return changed

    @staticmethod
    def released(rows, made, systems):
        return ({r["system"] for r in rows} == set(systems)
                and all(r["installed"] and r["verified"] and made.get(r["system"], 0) for r in rows))


class EngineeringChapter:
    def __init__(self, data):
        self.data = data

    def assess(self, s, stmt, before, after, report):
        m, step = s["mission"], s["step"]
        op, name = stmt["type"], stmt["name"]
        lesson = self.data["missions"][m-1]
        inspection = m == 12 and s.get("inspection")
        airlock = m == 12 and s.get("airlock")
        if inspection:
            lesson = self.data["archivedInspection"]
        elif m == 12 and not airlock:
            lesson = self.data["legacyInspection"]
        result = dict(message="", stock=[], clear=False, advance=False, changed=False)
        def advance():
            result.update(advance=True, changed=True)
            if inspection and step < 3:
                checked = s.setdefault("inspections", [])
                checked.append(step)
                s["step"] = next((i for i in range(3) if i not in checked), 3)
            elif step + 1 == len(lesson["objectives"]):
                s["passed"] = True
            else:
                s["step"] += 1

        if op == "select":
            result["message"] = f"Inspection returned {len(report['preview']['rows'])} rows."
            if m == 11 and name in ("recipes", "inventory") and name not in s["inspected"]:
                s["inspected"].append(name)
                result["changed"] = True
            if step < len(lesson["queries"]) and lesson["queries"][step]:
                ready = not (inspection and step == 8) or (
                    SpacecraftAssembly.released(after["spacecraft"], s["made"], self.data["systems"])
                    and Inventory.stock(after["inventory"]).get("Hatch Seal", 0) >= 1
                    and s["made"].get("Hatch Seal", 0) >= 1)
                if report["match"] and ready:
                    advance()
                    result["message"] = "Inspection confirmed. Report sent to Alex."
                else:
                    result["message"] += " Check the requested table, columns and filter, including its boundaries."
        elif name == "crafting" and (m in (9, 10, 11) or ((inspection and step == 6) or (airlock and step == 2))):
            book = RecipeBook(after["recipes"])
            product, count, result["message"] = book.match(after["crafting"], Inventory.stock(after["inventory"]), s.get("modern", False))
            result["changed"] = True
            if product:
                if (inspection or airlock) and product != "Hatch Seal":
                    raise ValueError("The launch crew needs a hatch seal. Stock is untouched.")
                category = "System" if product in self.data["systems"] else "Component"
                result["stock"] = [[k,-n*count,None] for k,n in book.recipes[product].items()] + [[product,count,category]]
                result.update(clear=True, product=product, amount=count)
                s["made"][product] = s["made"].get(product, 0) + count
                if (m == 9 and product == "Battery") or inspection or airlock:
                    if airlock:
                        if count != 1 or s.get("repaired"):
                            raise ValueError("Only one replacement seal is needed.")
                        result["stock"].append([product,-1,None])
                        s["repaired"] = s["pressurePassed"] = True
                    advance()
        elif name == "spacecraft" and op == "update" and m in (10, 11):
            installed = SpacecraftAssembly.install(before[name], after[name], Inventory.stock(before["inventory"]), s["made"], m)
            result.update(changed=True, message="Installed " + " and ".join(installed) + ".",
                          stock=[[item,-1,None] for item in installed])
            if m == 10:
                advance()
        else:
            valid = False
            if airlock and step == 1 and name == "inventory" and op == "insert":
                valid = Inventory.delivery(before[name], after[name], "Seal Kit", 2, "Supply")
            elif airlock and step == 3 and name == "spacecraft" and op == "update":
                valid = (s.get("repaired") and s.get("pressurePassed") and s["made"].get("Hatch Seal") == 1
                         and SpacecraftAssembly.released(after[name], s["made"], self.data["systems"]))
            elif (m == 6 or (m == 12 and step == 3)) and name == "inventory" and op == "insert":
                item = ("Nickel",15,"Metal") if m == 6 else ("Seal Kit",4,"Supply")
                valid = Inventory.delivery(before[name], after[name], *item)
            elif inspection and step == 4 and name == "inventory" and op == "update":
                valid = after[name] == [dict(r, quantity=5) if r["material"] == "Seal Kit" else r for r in before[name]]
            elif m == 7 and name == "inventory" and op == "update":
                expected = [dict(r,quantity=r["quantity"]+10) if r["material"] == "Copper" else r for r in before[name]]
                valid = after[name] == expected
            elif (m == 8 or (inspection and step == 5)) and name == "warehouse" and op == "delete":
                valid = after[name] == [r for r in before[name] if r["quality"] >= 30]
            elif m == 12 and step == (7 if inspection else 4) and name == "spacecraft" and op == "update":
                valid = SpacecraftAssembly.released(after[name], s["made"], self.data["systems"])
            if not valid:
                raise ValueError("That operation does not match the work order. All changes were rolled back.")
            result["message"] = "Work order recorded. Review the changes below."
            advance()
        if m == 11 and all(r["installed"] for r in after["spacecraft"]):
            if s.get("modern") or set(s["inspected"]) == {"inventory", "recipes"}:
                advance()
            else:
                result["message"] += " Check Stock on hand and Crafting Recipes in Inventory to confirm the manifest."
        return result


def engineering_decision(data_json, arguments):
    state, stmt, before, after, report = json.loads(arguments)
    decision = EngineeringChapter(json.loads(data_json)).assess(state, stmt, before, after, report)
    return json.dumps([state, decision])
