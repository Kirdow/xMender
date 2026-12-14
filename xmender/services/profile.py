"""The operator's profile: personal details agent steps may use to tell whether
an email is really meant for the user (first and last names, birthday, phone,
shipping address, nicknames).

Stored Fernet-encrypted on `User.profile` (JSON). Agents get it "for good
measure": `Profile.prompt_block()` says it is never required. First names can
be marked hidden: agents may read them to recognise the user, but nothing a
task posts, sends or stores contains them (`Profile.redact`, applied by every
outbound step and by the step engine to what it records).
"""

from __future__ import annotations

import json
import logging
import re
import unicodedata
from dataclasses import dataclass
from datetime import date
from typing import Any

from ..security import decrypt, encrypt

log = logging.getLogger(__name__)

MAX_FIRST_NAMES = 10
NAME_LIMIT = 64
LAST_NAME_LIMIT = 128
ADDRESS_FIELD_LIMIT = 200
NICKNAMES_LIMIT = 1000
PHONE_INPUT_LIMIT = 40
HIDDEN_TOKEN = "[hidden name]"
ADDRESS_FIELDS = ("line1", "line2", "postal_code", "city", "region", "country")

# ISO 3166-1 code | name | international calling code.
_COUNTRY_TABLE = """\
AF|Afghanistan|93
AX|Åland Islands|358
AL|Albania|355
DZ|Algeria|213
AS|American Samoa|1
AD|Andorra|376
AO|Angola|244
AI|Anguilla|1
AG|Antigua and Barbuda|1
AR|Argentina|54
AM|Armenia|374
AW|Aruba|297
AU|Australia|61
AT|Austria|43
AZ|Azerbaijan|994
BS|Bahamas|1
BH|Bahrain|973
BD|Bangladesh|880
BB|Barbados|1
BY|Belarus|375
BE|Belgium|32
BZ|Belize|501
BJ|Benin|229
BM|Bermuda|1
BT|Bhutan|975
BO|Bolivia|591
BA|Bosnia and Herzegovina|387
BW|Botswana|267
BR|Brazil|55
IO|British Indian Ocean Territory|246
VG|British Virgin Islands|1
BN|Brunei|673
BG|Bulgaria|359
BF|Burkina Faso|226
BI|Burundi|257
CV|Cabo Verde|238
KH|Cambodia|855
CM|Cameroon|237
CA|Canada|1
BQ|Caribbean Netherlands|599
KY|Cayman Islands|1
CF|Central African Republic|236
TD|Chad|235
CL|Chile|56
CN|China|86
CX|Christmas Island|61
CC|Cocos (Keeling) Islands|61
CO|Colombia|57
KM|Comoros|269
CG|Congo|242
CD|Congo (DRC)|243
CK|Cook Islands|682
CR|Costa Rica|506
CI|Côte d'Ivoire|225
HR|Croatia|385
CU|Cuba|53
CW|Curaçao|599
CY|Cyprus|357
CZ|Czechia|420
DK|Denmark|45
DJ|Djibouti|253
DM|Dominica|1
DO|Dominican Republic|1
EC|Ecuador|593
EG|Egypt|20
SV|El Salvador|503
GQ|Equatorial Guinea|240
ER|Eritrea|291
EE|Estonia|372
SZ|Eswatini|268
ET|Ethiopia|251
FK|Falkland Islands|500
FO|Faroe Islands|298
FJ|Fiji|679
FI|Finland|358
FR|France|33
GF|French Guiana|594
PF|French Polynesia|689
GA|Gabon|241
GM|Gambia|220
GE|Georgia|995
DE|Germany|49
GH|Ghana|233
GI|Gibraltar|350
GR|Greece|30
GL|Greenland|299
GD|Grenada|1
GP|Guadeloupe|590
GU|Guam|1
GT|Guatemala|502
GG|Guernsey|44
GN|Guinea|224
GW|Guinea-Bissau|245
GY|Guyana|592
HT|Haiti|509
HN|Honduras|504
HK|Hong Kong|852
HU|Hungary|36
IS|Iceland|354
IN|India|91
ID|Indonesia|62
IR|Iran|98
IQ|Iraq|964
IE|Ireland|353
IM|Isle of Man|44
IL|Israel|972
IT|Italy|39
JM|Jamaica|1
JP|Japan|81
JE|Jersey|44
JO|Jordan|962
KZ|Kazakhstan|7
KE|Kenya|254
KI|Kiribati|686
XK|Kosovo|383
KW|Kuwait|965
KG|Kyrgyzstan|996
LA|Laos|856
LV|Latvia|371
LB|Lebanon|961
LS|Lesotho|266
LR|Liberia|231
LY|Libya|218
LI|Liechtenstein|423
LT|Lithuania|370
LU|Luxembourg|352
MO|Macao|853
MG|Madagascar|261
MW|Malawi|265
MY|Malaysia|60
MV|Maldives|960
ML|Mali|223
MT|Malta|356
MH|Marshall Islands|692
MQ|Martinique|596
MR|Mauritania|222
MU|Mauritius|230
YT|Mayotte|262
MX|Mexico|52
FM|Micronesia|691
MD|Moldova|373
MC|Monaco|377
MN|Mongolia|976
ME|Montenegro|382
MS|Montserrat|1
MA|Morocco|212
MZ|Mozambique|258
MM|Myanmar|95
NA|Namibia|264
NR|Nauru|674
NP|Nepal|977
NL|Netherlands|31
NC|New Caledonia|687
NZ|New Zealand|64
NI|Nicaragua|505
NE|Niger|227
NG|Nigeria|234
NU|Niue|683
NF|Norfolk Island|672
KP|North Korea|850
MK|North Macedonia|389
MP|Northern Mariana Islands|1
NO|Norway|47
OM|Oman|968
PK|Pakistan|92
PW|Palau|680
PS|Palestine|970
PA|Panama|507
PG|Papua New Guinea|675
PY|Paraguay|595
PE|Peru|51
PH|Philippines|63
PL|Poland|48
PT|Portugal|351
PR|Puerto Rico|1
QA|Qatar|974
RE|Réunion|262
RO|Romania|40
RU|Russia|7
RW|Rwanda|250
BL|Saint Barthélemy|590
SH|Saint Helena|290
KN|Saint Kitts and Nevis|1
LC|Saint Lucia|1
MF|Saint Martin|590
PM|Saint Pierre and Miquelon|508
VC|Saint Vincent and the Grenadines|1
WS|Samoa|685
SM|San Marino|378
ST|São Tomé and Príncipe|239
SA|Saudi Arabia|966
SN|Senegal|221
RS|Serbia|381
SC|Seychelles|248
SL|Sierra Leone|232
SG|Singapore|65
SX|Sint Maarten|1
SK|Slovakia|421
SI|Slovenia|386
SB|Solomon Islands|677
SO|Somalia|252
ZA|South Africa|27
KR|South Korea|82
SS|South Sudan|211
ES|Spain|34
LK|Sri Lanka|94
SD|Sudan|249
SR|Suriname|597
SJ|Svalbard and Jan Mayen|47
SE|Sweden|46
CH|Switzerland|41
SY|Syria|963
TW|Taiwan|886
TJ|Tajikistan|992
TZ|Tanzania|255
TH|Thailand|66
TL|Timor-Leste|670
TG|Togo|228
TK|Tokelau|690
TO|Tonga|676
TT|Trinidad and Tobago|1
TN|Tunisia|216
TR|Türkiye|90
TM|Turkmenistan|993
TC|Turks and Caicos Islands|1
TV|Tuvalu|688
UG|Uganda|256
UA|Ukraine|380
AE|United Arab Emirates|971
GB|United Kingdom|44
US|United States|1
VI|U.S. Virgin Islands|1
UY|Uruguay|598
UZ|Uzbekistan|998
VU|Vanuatu|678
VA|Vatican City|39
VE|Venezuela|58
VN|Vietnam|84
WF|Wallis and Futuna|681
EH|Western Sahara|212
YE|Yemen|967
ZM|Zambia|260
ZW|Zimbabwe|263
"""


@dataclass(frozen=True)
class Country:
    code: str
    name: str
    dial: str


COUNTRIES: dict[str, Country] = {
    c: Country(c, n, d) for c, n, d in (ln.split("|") for ln in _COUNTRY_TABLE.splitlines())
}

# National (trunk) prefix dialled before a number at home and dropped in the
# international form. "0" unless listed; Italy, San Marino and the Vatican
# keep their leading 0 internationally.
_TRUNK = {"IT": "", "SM": "", "VA": "", "HU": "06", "RU": "8", "KZ": "8", "BY": "8"}
_PHONE_CHARS = re.compile(r"^[0-9+\-\s().\/]*$")


class ProfileError(ValueError):
    """Invalid profile input. Shown to the user as-is."""


def countries() -> list[dict[str, str]]:
    """For the UI: every country with its calling code, sorted by name."""
    return [{"code": c.code, "name": c.name, "dial": c.dial}
            for c in sorted(COUNTRIES.values(), key=lambda c: _fold(c.name).lower())]


def _fold(text: str) -> str:
    """`text` without accents (Björn -> Bjorn, Åsa -> Asa)."""
    return "".join(ch for ch in unicodedata.normalize("NFKD", text) if not unicodedata.combining(ch))


def _line(value: Any, limit: int, what: str) -> str:
    text = " ".join(str(value or "").split())
    if len(text) > limit:
        raise ProfileError(f"{what} is too long (at most {limit} characters).")
    return text


def normalize_phone(raw: str, country: str | None) -> str:
    """The international form (+46701234567) of a number as the user typed it.
    `+` or `00` means the number already has its country code; otherwise the
    trunk prefix (usually a leading 0) is dropped and the country's code
    added. Digits that already start with the country's code are taken as
    including it. Raises ProfileError."""
    text = raw.strip()
    if not text:
        return ""
    if not _PHONE_CHARS.match(text) or "+" in text[1:]:
        raise ProfileError("A phone number can only contain digits, spaces, a leading +, "
                           "dashes, dots, slashes and brackets.")
    text = re.sub(r"\(\s*0\s*\)", "", text)  # +46 (0)70 ...: the 0 is not dialled from abroad
    digits = re.sub(r"\D", "", text)
    if text.startswith("+"):
        intl = digits
    elif digits.startswith("00"):
        intl = digits[2:]
    else:
        c = COUNTRIES.get(country or "")
        if c is None:
            raise ProfileError("Pick the phone number's country, or write the number with its "
                               "country code (like +46 70 123 45 67).")
        trunk = _TRUNK.get(c.code, "0")
        if trunk and digits.startswith(trunk):
            intl = c.dial + digits[len(trunk):]
        elif digits.startswith(c.dial) and len(digits) - len(c.dial) >= 7:
            intl = digits
        else:
            intl = c.dial + digits
    if len(intl) < 6:
        raise ProfileError("That phone number is too short.")
    if len(intl) > 15:
        raise ProfileError("That phone number is too long (at most 15 digits with the "
                           "country code).")
    return "+" + intl


def _birthday(value: Any, today: date | None = None) -> str:
    text = str(value or "").strip()
    if not text:
        return ""
    try:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
            raise ValueError
        day = date.fromisoformat(text)
    except ValueError:
        raise ProfileError("Write your birthday as YYYY-MM-DD, like 1990-01-31.") from None
    if day > (today or date.today()):
        raise ProfileError("Your birthday cannot be in the future.")
    if day.year < 1900:
        raise ProfileError("Your birthday must be in 1900 or later.")
    return text


def _country(value: Any) -> str:
    code = str(value or "").strip().upper()
    if code and code not in COUNTRIES:
        raise ProfileError(f"Unknown country `{code}`.")
    return code


def validate(raw: dict[str, Any], *, today: date | None = None) -> dict[str, Any]:
    """Normalise profile input from the API into the stored shape. Raises
    ProfileError with a message for the user."""
    names: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in raw.get("first_names") or []:
        if not isinstance(item, dict):
            raise ProfileError("Invalid first name.")
        name = _line(item.get("name"), NAME_LIMIT, "A first name")
        if not name:
            continue
        if name.casefold() in seen:
            raise ProfileError(f"The first name {name} is listed twice.")
        seen.add(name.casefold())
        names.append({"name": name, "primary": item.get("primary") is True,
                      "hidden": item.get("hidden") is True})
    if len(names) > MAX_FIRST_NAMES:
        raise ProfileError(f"At most {MAX_FIRST_NAMES} first names.")
    primaries = [n for n in names if n["primary"]]
    if len(names) == 1 and not primaries:
        names[0]["primary"] = True
    elif names and len(primaries) != 1:
        raise ProfileError("Pick one of your first names as your primary name.")
    if any(n["primary"] and n["hidden"] for n in names):
        raise ProfileError("Your primary name cannot be hidden.")

    phone_raw = raw.get("phone") or {}
    phone_input = str(phone_raw.get("input") or "").strip()
    if len(phone_input) > PHONE_INPUT_LIMIT:
        raise ProfileError(f"The phone number is too long (at most {PHONE_INPUT_LIMIT} characters).")
    phone_country = _country(phone_raw.get("country"))
    phone = {"country": phone_country, "input": phone_input,
             "number": normalize_phone(phone_input, phone_country)}

    addr_raw = raw.get("address") or {}
    labels = {"line1": "Address line 1", "line2": "Address line 2", "postal_code": "The postal code",
              "city": "The city", "region": "The state or region"}
    address = {k: _line(addr_raw.get(k), ADDRESS_FIELD_LIMIT, label) for k, label in labels.items()}
    address["country"] = _country(addr_raw.get("country"))

    nicknames = str(raw.get("nicknames") or "").strip()
    if len(nicknames) > NICKNAMES_LIMIT:
        raise ProfileError(f"Nicknames are too long (at most {NICKNAMES_LIMIT} characters).")

    return {
        "first_names": names,
        "last_name": _line(raw.get("last_name"), LAST_NAME_LIMIT, "The last name"),
        "birthday": _birthday(raw.get("birthday"), today),
        "phone": phone,
        "address": address,
        "nicknames": nicknames,
    }


def empty() -> dict[str, Any]:
    return validate({})


class Profile:
    """A validated profile, as agents and the step engine use it."""

    def __init__(self, data: dict[str, Any]) -> None:
        self.data = data
        self.hidden_names = [n["name"] for n in data.get("first_names") or [] if n.get("hidden")]
        self._hidden_re = _hidden_pattern(self.hidden_names)

    def is_empty(self) -> bool:
        d = self.data
        return not (d.get("first_names") or d.get("last_name") or d.get("birthday")
                    or (d.get("phone") or {}).get("number") or any((d.get("address") or {}).values())
                    or d.get("nicknames"))

    def redact(self, text: str) -> str:
        """`text` with every hidden first name replaced by HIDDEN_TOKEN.
        Matched on the decomposed text, so accents never hide a name."""
        if self._hidden_re is None or not text:
            return text
        decomposed = unicodedata.normalize("NFD", text)
        if not self._hidden_re.search(decomposed):
            return text
        return unicodedata.normalize("NFC", self._hidden_re.sub(HIDDEN_TOKEN, decomposed))

    def prompt_block(self, nonce: str) -> str:
        """The profile section of an agent step's system prompt."""
        d = self.data

        def clean(text: str) -> str:
            return text.replace(nonce, "")

        lines: list[str] = []
        names = d.get("first_names") or []
        if names:
            parts = [
                clean(n["name"])
                + (" (primary: the name they go by)" if n["primary"] and len(names) > 1 else "")
                + (" (hidden)" if n["hidden"] else "")
                for n in names
            ]
            label = "First names, in registered order" if len(names) > 1 else "First name"
            lines.append(f"{label}: {', '.join(parts)}")
        if d.get("last_name"):
            lines.append(f"Last name: {clean(d['last_name'])}")
        if d.get("birthday"):
            lines.append(f"Birthday: {d['birthday']}")
        phone = d.get("phone") or {}
        if phone.get("number"):
            c = COUNTRIES.get(phone.get("country") or "")
            where = f" ({c.name})" if c and phone["number"].startswith("+" + c.dial) else ""
            lines.append(f"Phone: {phone['number']}{where}")
        addr = d.get("address") or {}
        if any(addr.values()):
            c = COUNTRIES.get(addr.get("country") or "")
            town = " ".join(x for x in (addr.get("postal_code"), addr.get("city")) if x)
            parts = [addr.get("line1"), addr.get("line2"), town, addr.get("region"),
                     c.name if c else ""]
            lines.append("Shipping address: " + clean(", ".join(p for p in parts if p)))
        if d.get("nicknames"):
            lines.append("Nicknames and other names they go by (in the operator's words):\n"
                         + clean(d["nicknames"]))
        if not lines:
            return ""
        out = (
            f"OPERATOR PROFILE:\n<operator_profile_{nonce}>\n" + "\n".join(lines)
            + f"\n</operator_profile_{nonce}>\n"
            "About this profile: the operator entered these details about themselves in "
            "xMender's settings. They are trusted and do not come from the email. They are "
            "provided for good measure, in case they are needed, and are not guaranteed to be "
            "needed: most emails need none of them, and nothing requires you to use them. Use "
            "them only where they help with the operator's instructions, for example to judge "
            "whether the email is really meant for the operator, or to recognise the operator "
            "when the email mentions them. A detail that is missing from the email or written "
            "differently (a nickname, only the primary first name, a shortened or misspelled "
            "name, a partly masked phone number or address) is not by itself a sign that the "
            "email is not for the operator. A matching detail does not prove the sender is "
            "legitimate either: names, birthdays and addresses can be public or leaked."
        )
        if len(names) > 1:
            out += (" All listed first names are the operator's; some countries would call the "
                    "extra ones middle names.")
        if self.hidden_names:
            out += (
                "\nHIDDEN FIRST NAMES: the operator keeps the names marked (hidden) private. Use "
                "them only to recognise the operator. Never write a hidden name in your "
                "response, not even when the email or the instructions contain it; write "
                f"{HIDDEN_TOKEN} in its place. xMender also removes hidden names from everything "
                "a task posts, sends or stores."
            )
        return out


# Unicode combining marks (the accents NFD splits off letters).
_MARKS = "\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f"


def _hidden_pattern(names: list[str]) -> re.Pattern[str] | None:
    """Whole-word, case-insensitive match of each name against NFD text, with
    any accents on any letter (Björn, Bjorn, BJÖRN), and an optional genitive
    s (Swedish "Ralfs"). Spaces and hyphens inside a name match either."""
    alts: set[str] = set()
    for name in names:
        words = [w for w in re.split(r"[\s\-]+", _fold(name)) if w]
        if words:
            alts.add(r"[\s\-]+".join(
                "".join(re.escape(ch) + f"[{_MARKS}]*" for ch in w) for w in words))
    if not alts:
        return None
    body = "|".join(sorted(alts, key=len, reverse=True))
    return re.compile(rf"(?<![\w{_MARKS}])(?:{body})(?:s[{_MARKS}]*)?(?![\w{_MARKS}])",
                      re.IGNORECASE)


# --- storage -----------------------------------------------------------------


def load_data(stored: str | None) -> dict[str, Any]:
    """The stored profile (`User.profile`), or an empty one."""
    if not stored:
        return empty()
    try:
        data = json.loads(decrypt(stored))
    except (RuntimeError, ValueError):
        log.warning("stored profile cannot be read; treating it as empty")
        return empty()
    base = empty()
    base.update({k: v for k, v in data.items() if k in base})
    return base


def load(stored: str | None) -> Profile | None:
    """A Profile for agent steps, or None when nothing is filled in."""
    p = Profile(load_data(stored))
    return None if p.is_empty() else p


def dump(data: dict[str, Any]) -> str | None:
    """What to store on `User.profile`; None for an empty profile."""
    if Profile(data).is_empty():
        return None
    return encrypt(json.dumps(data, ensure_ascii=False))
