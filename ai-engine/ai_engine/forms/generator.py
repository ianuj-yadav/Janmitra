"""Deterministic application-form generator for government schemes.

:func:`build_questions` derives a question set from a scheme dict — a fixed
personal core (name, age, gender, address, state, district, income, phone)
plus conditional questions driven by the scheme's ``criteria`` and
``documents`` (occupation for farmer/occupation schemes, category for
category-restricted schemes, bank/land details from the document list, and a
mandatory truthfulness-consent checkbox at the end).

:func:`generate_application` maps submitted answers to an applicant record and
renders a formal application letter (addressee inferred from the scheme
category), ready to print and submit with the scheme's document checklist.
"""

from __future__ import annotations

from datetime import datetime, timezone

INDIAN_STATES: tuple[str, ...] = (
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
    "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
    "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala",
    "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
    "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim",
    "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand",
    "West Bengal",
)

GENDER_OPTIONS = ("Male", "Female", "Other")
CATEGORY_OPTIONS = ("GEN", "SC", "ST", "OBC", "EWS")

# Scheme category (lower-cased keyword) -> addressing department.
_DEPARTMENTS: tuple[tuple[tuple[str, ...], str], ...] = (
    (("agriculture", "farmer", "kisan"), "The District Agriculture Officer,\nDepartment of Agriculture"),
    (("health", "medical", "ayushman"), "The Chief Medical Officer,\nDistrict Health Office"),
    (("education", "scholarship", "student"), "The District Education Officer,\nDepartment of School Education"),
    (("housing", "awas"), "The District Program Manager,\nPradhan Mantri Awas Yojana"),
    (("finance", "loan", "credit", "mudra"), "The Lead District Manager,\nDepartment of Financial Services"),
    (("skill", "employment", "labour"), "The District Employment Officer,\nDepartment of Skill Development and Entrepreneurship"),
    (("social", "welfare", "pension", "senior"), "The District Social Welfare Officer,\nDepartment of Social Justice and Empowerment"),
    (("women", "child"), "The District Programme Officer,\nWomen and Child Development Department"),
)


def _question(qid: str, label: str, qtype: str, required: bool = True, **extra) -> dict:
    question = {"id": qid, "label": label, "type": qtype, "required": required}
    question.update({key: value for key, value in extra.items() if value is not None})
    return question


def _documents_contain(documents: list, needle: str) -> bool:
    return any(needle.lower() in str(doc).lower() for doc in documents or [])


def _department(scheme: dict) -> str:
    category = str(scheme.get("category") or "").lower()
    blob = " ".join([category] + [str(t) for t in scheme.get("tags") or []]).lower()
    for keywords, addressee in _DEPARTMENTS:
        if any(keyword in blob for keyword in keywords):
            return addressee
    return "The District Magistrate"


def build_questions(scheme: dict) -> list[dict]:
    """Deterministic question set for ``scheme`` (see module docstring).

    Each question is ``{id, label, type: text|number|select|checkbox,
    options?, required, help?}``.
    """
    scheme = scheme or {}
    criteria: dict = scheme.get("criteria") or {}
    documents: list = scheme.get("documents") or []
    questions: list[dict] = [
        _question("full_name", "Full Name", "text", help="As printed on your Aadhaar card"),
        _question("age", "Age (years)", "number"),
        _question("gender", "Gender", "select", options=list(GENDER_OPTIONS)),
        _question("address", "Address", "text", help="House / street / village"),
        _question("state", "State", "select", options=list(INDIAN_STATES)),
        _question("district", "District", "text"),
        _question("annual_income", "Annual Income (Rs)", "number"),
        _question("phone", "Mobile Number", "text"),
    ]

    occupations = [str(o) for o in criteria.get("occupations") or []]
    if occupations:
        questions.append(_question("occupation", "Occupation", "select", options=occupations))
    elif criteria.get("farmer_only"):
        questions.append(_question("occupation", "Occupation", "select", options=["Farmer"], help="This scheme is for farmers"))

    categories = [str(c) for c in criteria.get("categories") or []]
    if categories:
        options = [c for c in CATEGORY_OPTIONS if c.upper() in {x.upper() for x in categories}] or categories
        questions.append(_question("category", "Category", "select", options=options))

    if criteria.get("student_only"):
        questions.append(_question("education", "Education / Current Course", "text", help="This scheme is for students"))

    if _documents_contain(documents, "Bank"):
        questions.append(_question("bank_account", "Bank Account Number", "text"))
        questions.append(_question("ifsc", "Bank IFSC Code", "text"))

    if _documents_contain(documents, "Land Record"):
        questions.append(_question("land_details", "Land Details", "text", help="Khasra / survey number, village, area"))

    if criteria.get("disability_only"):
        questions.append(_question("disability_percent", "Disability Percentage", "number", help="As certified by a medical board"))

    questions.append(
        _question(
            "consent",
            "I confirm the information provided is true",
            "checkbox",
            help="Your Aadhaar / ration card details may be used to verify eligibility and benefits",
        )
    )
    return questions


def generate_application(answers: dict, scheme: dict) -> dict:
    """Render the submitted ``answers`` into an application for ``scheme``.

    Returns ``{applicant, generated_text, checklist, submitted_at}``.
    """
    answers = answers or {}
    scheme = scheme or {}

    applicant_fields = (
        "full_name", "age", "gender", "address", "state", "district",
        "annual_income", "phone", "occupation", "category", "education",
        "bank_account", "ifsc", "land_details", "disability_percent",
    )
    applicant = {key: answers.get(key) for key in applicant_fields if answers.get(key) not in (None, "")}

    name = applicant.get("full_name") or "________________"
    scheme_name = scheme.get("name") or scheme.get("id") or "the scheme"
    state, district = applicant.get("state") or "________", applicant.get("district") or "________"
    age = applicant.get("age") or "____"

    details: list[str] = []
    if applicant.get("gender"):
        details.append(f"Gender: {applicant['gender']}")
    if applicant.get("annual_income") is not None:
        details.append(f"Annual family income: Rs {applicant['annual_income']:,.0f}")
    if applicant.get("occupation"):
        details.append(f"Occupation: {applicant['occupation']}")
    if applicant.get("category"):
        details.append(f"Category: {applicant['category']}")
    if applicant.get("education"):
        details.append(f"Education: {applicant['education']}")
    if applicant.get("bank_account"):
        ifsc = f" (IFSC: {applicant['ifsc']})" if applicant.get("ifsc") else ""
        details.append(f"Bank account: {applicant['bank_account']}{ifsc}")
    if applicant.get("land_details"):
        details.append(f"Land held: {applicant['land_details']}")
    if applicant.get("disability_percent") is not None:
        details.append(f"Disability: {applicant['disability_percent']}% (certified)")
    details_block = ("Additional particulars:\n  - " + "\n  - ".join(details)) if details else ""

    benefits = scheme.get("benefits")
    benefits_line = f" The scheme provides {benefits}." if benefits else ""

    lines = [
        f"To,\n{_department(scheme)},\n{district}, {state}",
        "",
        f"Date: {datetime.now(timezone.utc).strftime('%d/%m/%Y')}",
        "",
        f"Subject: Application for {scheme_name}",
        "",
        "Respected Sir/Madam,",
        "",
        f"I, {name}, aged {age} years, a resident of {applicant.get('address') or '________'}, "
        f"{district}, {state}, respectfully submit this application for enrollment under "
        f"{scheme_name}.{benefits_line}",
        "",
    ]
    if details_block:
        lines.extend([details_block, ""])
    lines.extend(
        [
            "I request you to kindly consider my application and sanction the benefits "
            "available under the scheme. The required documents are enclosed for verification.",
            "",
            "Declaration: I hereby declare that the information provided above is true and "
            "correct to the best of my knowledge. If any information is found to be false, "
            "my application may be rejected and benefits withdrawn.",
            "",
            "Yours faithfully,",
            name,
            f"Mobile: {applicant.get('phone') or '________'}",
            f"{district}, {state}",
        ]
    )

    return {
        "applicant": applicant,
        "generated_text": "\n".join(lines),
        "checklist": list(scheme.get("documents") or []),
        "submitted_at": datetime.now(timezone.utc).isoformat(),
    }
