"""Translation layer.

Tries ``deep-translator`` (guarded import; needs network) and otherwise falls
back to :class:`OfflineTranslator`, a deterministic English->Hindi
word-substitution dictionary of ~75 government/scheme/UI terms with
``engine="offline-dictionary"``. Supported language codes: en, hi, ta, pa,
mr, gu, bn, kn, te, ml.
"""

from __future__ import annotations

import re

SUPPORTED_LANGUAGES = ("en", "hi", "ta", "pa", "mr", "gu", "bn", "kn", "te", "ml")

# English -> Hindi dictionary of government / scheme / UI terms.
DICTIONARY_EN_HI: dict[str, str] = {
    "government": "सरकार",
    "government of india": "भारत सरकार",
    "scheme": "योजना",
    "schemes": "योजनाएँ",
    "yojana": "योजना",
    "farmer": "किसान",
    "farmers": "किसान",
    "farming": "खेती",
    "income": "आय",
    "annual income": "वार्षिक आय",
    "certificate": "प्रमाण पत्र",
    "eligibility": "पात्रता",
    "eligible": "पात्र",
    "apply": "आवेदन करें",
    "application": "आवेदन",
    "form": "फॉर्म",
    "documents": "दस्तावेज़",
    "document": "दस्तावेज़",
    "aadhaar": "आधार",
    "pan": "पैन",
    "ration card": "राशन कार्ड",
    "pension": "पेंशन",
    "health": "स्वास्थ्य",
    "insurance": "बीमा",
    "subsidy": "सब्सिडी",
    "loan": "ऋण",
    "bank": "बैंक",
    "account": "खाता",
    "student": "छात्र",
    "students": "छात्र",
    "education": "शिक्षा",
    "scholarship": "छात्रवृत्ति",
    "house": "मकान",
    "housing": "आवास",
    "water": "पानी",
    "electricity": "बिजली",
    "village": "गाँव",
    "district": "जिला",
    "state": "राज्य",
    "caste": "जाति",
    "category": "श्रेणी",
    "disability": "दिव्यांगता",
    "age": "आयु",
    "date of birth": "जन्म तिथि",
    "name": "नाम",
    "address": "पता",
    "phone": "फ़ोन",
    "mobile": "मोबाइल",
    "help": "सहायता",
    "yes": "हाँ",
    "no": "नहीं",
    "please": "कृपया",
    "submit": "जमा करें",
    "download": "डाउनलोड",
    "status": "स्थिति",
    "check": "जाँचें",
    "benefits": "लाभ",
    "benefit": "लाभ",
    "rupees": "रुपये",
    "year": "वर्ष",
    "monthly": "मासिक",
    "family": "परिवार",
    "woman": "महिला",
    "women": "महिलाएँ",
    "man": "पुरुष",
    "child": "बच्चा",
    "children": "बच्चे",
    "land": "भूमि",
    "record": "अभिलेख",
    "job": "नौकरी",
    "work": "कार्य",
    "money": "पैसा",
    "free": "निःशुल्क",
    "portal": "पोर्टल",
    "login": "लॉगिन",
    "register": "पंजीकरण करें",
    "password": "पासवर्ड",
    "home": "मुख्य पृष्ठ",
    "welcome": "स्वागत है",
}

_SORTED_KEYS = sorted(DICTIONARY_EN_HI, key=len, reverse=True)


class OfflineTranslator:
    """Deterministic dictionary translator (English source, no network).

    Word/phrase-level substitution, longest keys first, case-insensitive.
    Only the English->Hindi dictionary is bundled; other target languages
    pass through unchanged so callers always get usable text back.
    """

    name = "offline-dictionary"

    def translate(self, text: str, target_lang: str, source_lang: str = "en") -> dict:
        translated = str(text or "")
        target = (target_lang or "en").lower()
        source = (source_lang or "en").lower()
        if source == "en" and target == "hi" and translated:
            for key in _SORTED_KEYS:
                translated = re.sub(
                    rf"\b{re.escape(key)}\b",
                    DICTIONARY_EN_HI[key],
                    translated,
                    flags=re.IGNORECASE,
                )
        return {"text": translated, "target_lang": target, "engine": self.name}


def translate_text(text: str, target_lang: str, source_lang: str = "en") -> dict:
    """Translate ``text`` -> ``target_lang``; returns ``{text, target_lang, engine}``."""
    target = (target_lang or "en").lower()
    source = (source_lang or "en").lower()
    text = str(text or "")
    if target == source:
        return {"text": text, "target_lang": target, "engine": "identity"}

    try:
        from deep_translator import GoogleTranslator  # guarded optional import

        translated = GoogleTranslator(source=source, target=target).translate(text)
        if translated and str(translated).strip():
            return {"text": str(translated), "target_lang": target, "engine": "deep-translator"}
    except Exception:
        pass

    return OfflineTranslator().translate(text, target, source)
