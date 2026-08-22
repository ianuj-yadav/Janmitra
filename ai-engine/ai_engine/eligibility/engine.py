"""Deterministic scheme-eligibility rules engine (no LLM).

Evaluates a citizen profile against each scheme's criteria and returns a
verdict per scheme: eligible flag, 0-1 match score, human-readable reasons,
missing documents, benefits, apply URL and deadline.

Profile keys understood: ``age`` (int), ``gender``, ``annual_income`` (float),
``occupation``, ``state``, ``category`` (GEN/SC/ST/OBC/EWS), ``education``,
``disability`` (bool), ``disability_percent`` (float), ``is_farmer`` (bool),
``is_student`` (bool). Optionally ``available_documents`` (list of document
names the citizen already has) — documents required by the scheme but absent
from that list are reported as ``missing_documents``.

Scheme criteria keys (all optional): ``min_age``, ``max_age``,
``max_income``, ``genders`` (list), ``categories`` (list), ``states`` (list),
``occupations`` (list), ``farmer_only`` (bool), ``student_only`` (bool),
``disability_only`` (bool), ``min_disability_percent`` (float).
"""

from __future__ import annotations

from typing import Any


def _lower(value: Any) -> str:
    return str(value).strip().lower() if value is not None else ""


def _in_list(value: Any, allowed: list) -> bool:
    if value is None:
        return False
    needle = _lower(value)
    return any(_lower(item) == needle for item in allowed)


def _check(
    passed: bool,
    ok_reason: str,
    fail_reason: str,
    checks: list[dict],
) -> None:
    checks.append({"passed": passed, "reason": ok_reason if passed else fail_reason})


def _evaluate_scheme(profile: dict, scheme: dict) -> dict:
    criteria: dict = scheme.get("criteria") or {}
    checks: list[dict] = []

    age = profile.get("age")
    if criteria.get("min_age") is not None:
        minimum = criteria["min_age"]
        ok = age is not None and age >= minimum
        _check(
            ok,
            f"Age {age} meets the minimum age of {minimum} years",
            f"Age is below the minimum of {minimum} years"
            if age is not None
            else f"Age not provided; minimum age is {minimum} years",
            checks,
        )
    if criteria.get("max_age") is not None:
        maximum = criteria["max_age"]
        ok = age is not None and age <= maximum
        _check(
            ok,
            f"Age {age} is within the maximum age of {maximum} years",
            f"Age {age if age is not None else 'not provided'} exceeds the maximum of {maximum} years",
            checks,
        )

    income = profile.get("annual_income")
    if criteria.get("max_income") is not None:
        cap = criteria["max_income"]
        if income is not None:
            _check(
                income <= cap,
                f"Annual income Rs {income:,.0f} is within the limit of Rs {cap:,.0f}",
                f"Annual income Rs {income:,.0f} exceeds the limit of Rs {cap:,.0f}",
                checks,
            )
        else:
            _check(
                False,
                "",
                f"Annual income not provided; limit is Rs {cap:,.0f}",
                checks,
            )

    gender = profile.get("gender")
    if criteria.get("genders"):
        allowed = criteria["genders"]
        _check(
            _in_list(gender, allowed),
            f"Gender {gender} is covered by the scheme",
            f"Scheme is limited to {' / '.join(str(g) for g in allowed)} applicants"
            + (f"; profile says {gender}" if gender else ""),
            checks,
        )

    category = profile.get("category")
    if criteria.get("categories"):
        allowed = criteria["categories"]
        _check(
            _in_list(category, allowed),
            f"Category {category} is covered by the scheme",
            f"Scheme is open to {' / '.join(str(c) for c in allowed)} categories"
            + (f"; profile says {category}" if category else ""),
            checks,
        )

    state = profile.get("state")
    if criteria.get("states"):
        allowed = criteria["states"]
        _check(
            _in_list(state, allowed),
            f"State {state} is covered by the scheme",
            f"Scheme is available only in {' / '.join(str(s) for s in allowed)}"
            + (f"; profile says {state}" if state else ""),
            checks,
        )

    occupation = profile.get("occupation")
    if criteria.get("occupations"):
        allowed = criteria["occupations"]
        _check(
            _in_list(occupation, allowed),
            f"Occupation {occupation} is covered by the scheme",
            f"Scheme is limited to {' / '.join(str(o) for o in allowed)}"
            + (f"; profile says {occupation}" if occupation else ""),
            checks,
        )

    if criteria.get("farmer_only"):
        is_farmer = bool(profile.get("is_farmer"))
        _check(
            is_farmer,
            "Applicant is a farmer",
            "Scheme is available only to farmers",
            checks,
        )

    if criteria.get("student_only"):
        is_student = bool(profile.get("is_student"))
        _check(
            is_student,
            "Applicant is a student",
            "Scheme is available only to students",
            checks,
        )

    disability = bool(profile.get("disability"))
    if criteria.get("disability_only"):
        _check(
            disability,
            "Applicant has a disability",
            "Scheme is reserved for persons with disabilities",
            checks,
        )

    if criteria.get("min_disability_percent") is not None:
        minimum = criteria["min_disability_percent"]
        percent = profile.get("disability_percent")
        ok = disability and percent is not None and percent >= minimum
        _check(
            ok,
            f"Disability {percent}% meets the minimum of {minimum}%",
            f"Disability percentage must be at least {minimum}%"
            + (f"; profile says {percent}%" if percent is not None else ""),
            checks,
        )

    passed = sum(1 for c in checks if c["passed"])
    total = len(checks)
    eligible = total > 0 and passed == total
    if total == 0:  # no criteria specified -> universally eligible
        eligible = True
        match_score = 1.0
    else:
        match_score = round(passed / total, 2)

    failures = [c["reason"] for c in checks if not c["passed"]]
    passes = [c["reason"] for c in checks if c["passed"]]
    reasons = failures + passes if not eligible else passes

    required_documents: list = scheme.get("documents") or []
    owned: list = (
        profile.get("available_documents")
        or profile.get("documents_uploaded")
        or []
    )
    owned_lower = {_lower(item) for item in owned}
    missing = [doc for doc in required_documents if _lower(doc) not in owned_lower]

    return {
        "scheme_id": scheme.get("id"),
        "scheme_name": scheme.get("name"),
        "eligible": eligible,
        "match_score": match_score,
        "reasons": reasons,
        "missing_documents": missing,
        "benefits": scheme.get("benefits"),
        "apply_url": scheme.get("apply_url"),
        "deadline": scheme.get("deadline"),
    }


def check_eligibility(profile: dict, schemes: list[dict]) -> list[dict]:
    """Evaluate ``profile`` against every scheme; deterministic, no LLM.

    Results are sorted eligible-first, then by descending match score (stable
    for ties).
    """
    results = [_evaluate_scheme(profile or {}, scheme or {}) for scheme in schemes or []]
    results.sort(key=lambda r: (not r["eligible"], -r["match_score"]))
    return results
