"""
Turns a raw citizen report (English, Hindi or Odia) into a structured signal.

Two paths, same output shape:
  1. OpenAI (when OPENAI_API_KEY is set on the server): the model reads the text,
     translates it and fills the fields below.
  2. Rule-based fallback (no key, or the call fails): script detection + keyword
     rules. Less capable, always available, and labelled as such in the output.

The key is only ever read here, on the server. It is never sent to the browser.
"""
import json
import os
import re
import urllib.request

SIGNAL_TYPES = ["smell", "foam_discoloration", "dead_fish", "livestock_illness", "noise"]
LANGS = ["EN", "HI", "OR", "OTHER"]

SYSTEM_PROMPT = (
    "You read short citizen reports about the local environment (rivers, water, air) written in "
    "English, Hindi or Odia. Reply with one JSON object and nothing else, with keys: "
    '"language" (one of EN, HI, OR, OTHER), '
    '"signal_type" (one of smell, foam_discoloration, dead_fish, livestock_illness, noise), '
    '"severity" (integer 1 to 3: 1 minor, 2 notable, 3 serious such as dead animals), '
    '"summary_en" (one plain English sentence translating or summarising the report). '
    "Use noise for routine matters such as low water pressure, roadworks or cloudy tap water that "
    "clears. Never invent details that are not in the report."
)


def detect_language(text: str) -> str:
    odia = sum(1 for c in text if "଀" <= c <= "୿")
    deva = sum(1 for c in text if "ऀ" <= c <= "ॿ")
    letters = sum(1 for c in text if c.isalpha()) or 1
    if odia / letters > 0.3:
        return "OR"
    if deva / letters > 0.3:
        return "HI"
    return "EN"


_RULES = [
    ("dead_fish", 3, r"dead fish|fish kill|fish.{0,25}(dead|floating)|dead.{0,25}fish|(मरी|मरे|मृत).{0,15}मछ|मछ.{0,20}(मरी|मरे|मृत)|(ମରା|ମୃତ).{0,20}ମାଛ|ମାଛ.{0,20}(ମରା|ମୃତ|ମରି)"),
    ("livestock_illness", 3, r"(cow|cows|cattle|buffalo|goat|animals?).{0,40}(ill|sick|died|dead|unwell)|(ill|sick).{0,40}(cow|cattle)|गाय|गायें|मवेशी|ଗାଈ|ଗୋରୁ"),
    ("foam_discoloration", 2, r"foam|froth|scum|oily|sheen|discolou?r|grey|gray|black|dark|झाग|काला|काली|ଫେଣ|ଫେନ|କଳା"),
    ("smell", 2, r"smell|odou?r|stink|stench|chemical|बदबू|गंध|ଗନ୍ଧ"),
]
_SUMMARY = {
    "dead_fish": "Report of dead or dying fish at the river.",
    "livestock_illness": "Report of livestock falling ill, possibly after contact with river water.",
    "foam_discoloration": "Report of foamy, dark or discoloured water.",
    "smell": "Report of an unusual smell near the river or water.",
    "noise": "Routine report with no clear environmental warning sign.",
}


def extract_rules(text: str) -> dict:
    t = text.lower()
    lang = detect_language(text)
    sig, sev = "noise", 1
    for name, s, pat in _RULES:
        if re.search(pat, t):
            sig, sev = name, s
            break
    if sig == "smell" and re.search(r"strong|strange|chemical|much stronger|unusual|तेज|अजीब", t):
        sev = 2
    return {
        "language": lang,
        "signal_type": sig,
        "severity": sev if sig != "noise" else 1,
        "summary_en": _SUMMARY[sig] + (" (Rule-based summary, not a translation.)" if lang != "EN" else ""),
        "extractor": "rules",
        "extractor_note": "",
    }


def _clean(d: dict) -> dict:
    lang = d.get("language") if d.get("language") in LANGS else "OTHER"
    sig = d.get("signal_type") if d.get("signal_type") in SIGNAL_TYPES else "noise"
    try:
        sev = max(1, min(3, int(d.get("severity", 1))))
    except (TypeError, ValueError):
        sev = 1
    summary = str(d.get("summary_en", ""))[:300] or _SUMMARY[sig]
    return {"language": lang, "signal_type": sig, "severity": sev, "summary_en": summary}


def extract_openai(text: str) -> dict:
    key = os.getenv("OPENAI_API_KEY")
    if not key:
        raise RuntimeError("OPENAI_API_KEY not set")
    base = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    body = {
        "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
        "temperature": 0,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": text},
        ],
    }
    req = urllib.request.Request(
        f"{base}/chat/completions",
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    content = payload["choices"][0]["message"]["content"]
    out = _clean(json.loads(content))
    out["extractor"] = "openai"
    out["extractor_note"] = body["model"]
    return out


def extract_signal(text: str) -> dict:
    if os.getenv("OPENAI_API_KEY"):
        try:
            return extract_openai(text)
        except Exception as e:  # network, quota, bad JSON: never lose the report
            out = extract_rules(text)
            out["extractor_note"] = f"AI call failed ({type(e).__name__}); used rules"
            return out
    out = extract_rules(text)
    out["extractor_note"] = "no AI key configured on the server"
    return out
