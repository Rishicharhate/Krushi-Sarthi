import re


def normalize(raw: str) -> str:
    """Indian mobile -> +91XXXXXXXXXX. Raises ValueError otherwise."""
    digits = re.sub(r"[\s\-()]", "", raw or "")
    m = re.fullmatch(r"(?:\+91|0091|91|0)?([6-9]\d{9})", digits, re.ASCII)
    if m is None:
        raise ValueError("Enter a valid 10-digit Indian mobile number.")
    return "+91" + m.group(1)
