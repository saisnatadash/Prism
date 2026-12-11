"""
AI-drafted possible causes.

Builds a small evidence bundle for one area (citizen reports, sensor breaches, unusual loaded readings),
then asks a language model to rank a FIXED list of possible causes and cite only that evidence.
If there is no API key, or the call fails, simple rules produce the same structure and the response
says "drafted by rules". Neither path declares an emergency. The output is a list of hypotheses for an
officer to test, each with what supports it, what argues against it, and the next check.
"""
import json
import os
import urllib.request

CAUSES = [
    ("discharge", "Industrial or sewage discharge upstream"),
    ("runoff", "Heavy rain washing waste into the river"),
    ("natural", "Natural or seasonal change (algae, low flow)"),
    ("sensor", "Sensor fault or miscalibration"),
]
HARM = {"dead_fish", "livestock_illness"}
VISUAL = {"foam_discoloration", "smell"}

SYSTEM = (
    "You help a pollution control officer weigh possible causes of an environmental warning. "
    "You are given EVIDENCE as JSON. Rank exactly these causes by how well the evidence fits them: "
    + "; ".join(f"{k} = {v}" for k, v in CAUSES)
    + ". Use ONLY the evidence given. Never invent readings, places or numbers. Never say an emergency is happening or certain. "
    'Return JSON: {"hypotheses":[{"id": one of the ids, "likelihood":"high|medium|low", '
    '"supports":[short strings citing evidence], "against":[short strings], "next_check":"one practical check"}]}. '
    "Return all four causes, most likely first. Keep each string under 140 characters."
)


def build_evidence(place: str, reports: list, breaches: list, anomalies: list) -> dict:
    return {
        "place": place,
        "citizen_reports": [{"type": r.signal_type, "severity": r.severity, "summary": r.summary_en} for r in reports][:12],
        "sensor_breaches": breaches[:8],
        "unusual_loaded_readings": anomalies[:6],
    }


def rule_hypotheses(ev: dict) -> list[dict]:
    types = [r["type"] for r in ev["citizen_reports"] if r["type"] != "noise"]
    tset = set(types)
    br = ev["sensor_breaches"]
    bparams = {b["parameter"] for b in br}
    rain = [a for a in ev["unusual_loaded_readings"] if a["parameter"] == "rainfall_mm"]
    out = {}

    s, a, score = [], [], 0
    if tset & HARM:
        s.append("People report physical harm (dead fish or sick livestock)"); score += 3
    if tset & VISUAL:
        s.append("Reports of foam, discolouration or unusual smell"); score += 1
    if bparams & {"dissolved_oxygen", "pH", "conductivity"}:
        s.append("Sensor out of range on " + ", ".join(sorted(bparams & {"dissolved_oxygen", "pH", "conductivity"}))); score += 2
    if not br:
        a.append("No sensor reading is out of range")
    if rain:
        a.append("An unusual rain spike is also in the loaded data, which could explain it instead")
    out["discharge"] = (score, s, a, "Inspect upstream outfalls and take an independent water sample for a lab.")

    s, a, score = [], [], 0
    if rain:
        s.append(f"Unusual rainfall at {rain[0]['station']} ({rain[0]['value']} mm in one hour)"); score += 3
    if "turbidity" in bparams:
        s.append("Turbidity sensor is above its limit"); score += 1
    if not rain:
        a.append("No unusual rainfall in the loaded data (load real data to check)")
    if tset & HARM:
        a.append("Dead fish or sick livestock is more than muddy water usually causes")
    out["runoff"] = (score, s, a, "Compare with the rain gauge for the last 48 hours and check drains upstream.")

    s, a, score = [], [], 0
    if tset and not (tset & HARM) and not br:
        s.append("Only mild signs, no harm reports and no sensor breach"); score += 2
    if len(tset) >= 2:
        a.append("More than one kind of sign at once is less typical of a natural change")
    if tset & HARM:
        a.append("Physical harm is reported")
    out["natural"] = (score, s, a, "Look for algae bloom or low flow, and compare with the same week last year.")

    s, a, score = [], [], 0
    if br and not tset:
        s.append("A sensor breached but nobody has reported anything"); score += 3
    if len(bparams) == 1 and len(br) <= 2:
        s.append("Only one sensor channel is affected"); score += 1
    if tset & (HARM | VISUAL):
        a.append("Citizens report real signs, which a faulty sensor would not cause")
    if len(bparams) >= 3:
        a.append("Several channels moved together")
    out["sensor"] = (score, s, a, "Take a manual reading at the sensor's spot and check its calibration log.")

    ranked = sorted(out.items(), key=lambda kv: -kv[1][0])
    names = dict(CAUSES)
    res = []
    for cid, (score, s, a, nxt) in ranked:
        res.append({"id": cid, "name": names[cid], "likelihood": "high" if score >= 4 else "medium" if score >= 2 else "low",
                    "supports": s or ["No direct evidence for this yet"], "against": a or ["Nothing in the evidence argues against it"],
                    "next_check": nxt})
    return res


def ai_hypotheses(ev: dict) -> list[dict]:
    key = os.getenv("OPENAI_API_KEY")
    if not key:
        raise RuntimeError("no key")
    base = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    body = {"model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"), "temperature": 0,
            "response_format": {"type": "json_object"},
            "messages": [{"role": "system", "content": SYSTEM}, {"role": "user", "content": json.dumps(ev)}]}
    req = urllib.request.Request(f"{base}/chat/completions", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
    with urllib.request.urlopen(req, timeout=25) as resp:
        content = json.loads(resp.read().decode())["choices"][0]["message"]["content"]
    names = dict(CAUSES)
    out, seen = [], set()
    for h in json.loads(content).get("hypotheses", []):
        cid = h.get("id")
        if cid not in names or cid in seen:
            continue
        seen.add(cid)
        lk = h.get("likelihood") if h.get("likelihood") in ("high", "medium", "low") else "low"
        out.append({"id": cid, "name": names[cid], "likelihood": lk,
                    "supports": [str(x)[:160] for x in (h.get("supports") or [])][:4] or ["No direct evidence for this yet"],
                    "against": [str(x)[:160] for x in (h.get("against") or [])][:4] or ["Nothing in the evidence argues against it"],
                    "next_check": str(h.get("next_check", ""))[:200]})
    if len(out) < 4:
        raise ValueError("incomplete answer")
    return out


def explain(ev: dict) -> dict:
    if os.getenv("OPENAI_API_KEY"):
        try:
            return {"drafted_by": "ai", "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"), "hypotheses": ai_hypotheses(ev)}
        except Exception as e:
            return {"drafted_by": "rules", "note": f"AI call failed ({type(e).__name__}); used rules", "hypotheses": rule_hypotheses(ev)}
    return {"drafted_by": "rules", "note": "no AI key configured on the server", "hypotheses": rule_hypotheses(ev)}
