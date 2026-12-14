"""Build US English display IPA and matching Kokoro phonemes from CMUdict."""

from functools import lru_cache

import cmudict


VOWELS = {
    "AA": "ɑ", "AE": "æ", "AH": "ʌ", "AO": "ɔ", "AW": "aʊ", "AY": "aɪ",
    "EH": "ɛ", "ER": "ɝ", "EY": "eɪ", "IH": "ɪ", "IY": "i", "OW": "oʊ",
    "OY": "ɔɪ", "UH": "ʊ", "UW": "u",
}
CONSONANTS = {
    "B": "b", "CH": "tʃ", "D": "d", "DH": "ð", "F": "f", "G": "ɡ",
    "HH": "h", "JH": "dʒ", "K": "k", "L": "l", "M": "m", "N": "n",
    "NG": "ŋ", "P": "p", "R": "ɹ", "S": "s", "SH": "ʃ", "T": "t",
    "TH": "θ", "V": "v", "W": "w", "Y": "j", "Z": "z", "ZH": "ʒ",
}
KOKORO = {
    "aʊ": "W", "aɪ": "I", "eɪ": "A", "oʊ": "O", "ɔɪ": "Y",
    "ɝ": "ɜɹ", "ɚ": "əɹ", "tʃ": "ʧ", "dʒ": "ʤ",
}
STRESS = {"1": "ˈ", "2": "ˌ"}
ONSETS = {(phone,) for phone in CONSONANTS} | {
    tuple(cluster.split())
    for cluster in (
        "P L", "P R", "B L", "B R", "T R", "D R", "K L", "K R",
        "G L", "G R", "F L", "F R", "TH R", "SH R", "S L", "S M",
        "S N", "S P", "S T", "S K", "S F", "S W", "T W", "D W",
        "K W", "G W", "P Y", "B Y", "K Y", "G Y", "F Y", "V Y",
        "M Y", "HH Y", "L Y", "S P L", "S P R", "S T R", "S K R",
        "S K W", "S P Y", "S K Y",
    )
}

# Retain the spelling and ID used by existing study records, including legacy
# spellings. Only use aliases whose pronunciation is the same.
ALIASES = {
    "analyse": "analyze", "dishonour": "dishonor", "favourable": "favorable",
    "flavour": "flavor", "gramme": "gram", "reflexion": "reflection",
    "reservior": "reservoir", "vapour": "vapor", "waggon": "wagon",
}
CITATION_FORMS = {
    "a": "EY1",
    "aeroplane": "EH1 R AH0 P L EY2 N",
    "i.e.": "AY2 IY1",
    "living-room": "L IH1 V IH0 NG | R UW2 M",
    "maths": "M AE1 TH S",
    "p.m.": "P IY2 EH1 M",
    "preposition": "P R EH2 P AH0 Z IH1 SH AH0 N",
    "so-called": "S OW2 K AO1 L D",
    "systematical": "S IH2 S T AH0 M AE1 T IH0 K AH0 L",
    "the": "DH IY1",
    "up-to-date": "AH2 P T AH0 D EY1 T",
    "upside-down": "AH2 P S AY0 D | D AW1 N",
    "uptodate": "AH2 P T AH0 D EY1 T",
    "well-known": "W EH2 L | N OW1 N",
    "world-wide": "W ER2 L D | W AY1 D",
}

NOUN = "名词"
VERB = "动词"
ADJECTIVE = "形容词"
NOUN_AND_ADJECTIVE = "名词／形容词"
ADJECTIVE_AND_ADVERB = "形容词／副词"

# Choose readings that match the word's different meanings or parts of speech.
HETERONYMS = {
    "abstract": ((NOUN_AND_ADJECTIVE, "AE1 B S T R AE0 K T"), (VERB, "AE0 B S T R AE1 K T")),
    "abuse": ((NOUN, "AH0 B Y UW1 S"), (VERB, "AH0 B Y UW1 Z")),
    "accent": ((NOUN, "AE1 K S AH0 N T"), (VERB, "AE1 K S EH0 N T")),
    "advocate": ((NOUN, "AE1 D V AH0 K AH0 T"), (VERB, "AE1 D V AH0 K EY2 T")),
    "appropriate": ((ADJECTIVE, "AH0 P R OW1 P R IY0 AH0 T"), (VERB, "AH0 P R OW1 P R IY0 EY2 T")),
    "associate": ((VERB, "AH0 S OW1 S IY0 EY2 T"), (NOUN_AND_ADJECTIVE, "AH0 S OW1 S IY0 AH0 T")),
    "attribute": ((NOUN, "AE1 T R AH0 B Y UW2 T"), (VERB, "AH0 T R IH1 B Y UW2 T")),
    "bow": (("弓", "B OW1"), ("鞠躬", "B AW1")),
    "combat": ((NOUN, "K AA1 M B AE0 T"), (VERB, "K AH0 M B AE1 T")),
    "combine": ((NOUN, "K AA1 M B AY0 N"), (VERB, "K AH0 M B AY1 N")),
    "complex": ((NOUN_AND_ADJECTIVE, "K AA1 M P L EH0 K S"), (ADJECTIVE, "K AA0 M P L EH1 K S")),
    "compound": ((NOUN_AND_ADJECTIVE, "K AA1 M P AW0 N D"), (VERB, "K AH0 M P AW1 N D")),
    "compress": ((VERB, "K AH0 M P R EH1 S"), (NOUN, "K AA1 M P R EH0 S")),
    "concert": ((NOUN, "K AA1 N S ER0 T"), (VERB, "K AH0 N S ER1 T")),
    "concrete": ((NOUN_AND_ADJECTIVE, "K AA1 N K R IY0 T"), (VERB, "K AH0 N K R IY1 T")),
    "construct": ((VERB, "K AH0 N S T R AH1 K T"), (NOUN, "K AA1 N S T R AH0 K T")),
    "conduct": ((VERB, "K AH0 N D AH1 K T"), (NOUN, "K AA1 N D AH0 K T")),
    "conflict": ((NOUN, "K AA1 N F L IH0 K T"), (VERB, "K AH0 N F L IH1 K T")),
    "content": ((NOUN, "K AA1 N T EH0 N T"), ("形容词／动词", "K AH0 N T EH1 N T")),
    "contest": ((NOUN, "K AA1 N T EH0 S T"), (VERB, "K AH0 N T EH1 S T")),
    "contract": ((NOUN, "K AA1 N T R AE2 K T"), (VERB, "K AH0 N T R AE1 K T")),
    "contrast": ((NOUN, "K AA1 N T R AE2 S T"), (VERB, "K AH0 N T R AE1 S T")),
    "convert": ((VERB, "K AH0 N V ER1 T"), (NOUN, "K AA1 N V ER0 T")),
    "decrease": ((VERB, "D IH0 K R IY1 S"), (NOUN, "D IY1 K R IY2 S")),
    "defect": ((NOUN, "D IY1 F EH0 K T"), (VERB, "D IH0 F EH1 K T")),
    "detail": (("常见美式读法", "D IH0 T EY1 L"), ("另一种美式读法", "D IY1 T EY0 L")),
    "desert": ((NOUN, "D EH1 Z ER0 T"), (VERB, "D IH0 Z ER1 T")),
    "dictate": ((VERB, "D IH0 K T EY1 T"), (NOUN, "D IH1 K T EY2 T")),
    "digest": ((NOUN, "D AY1 JH EH0 S T"), (VERB, "D AY0 JH EH1 S T")),
    "entrance": ((NOUN, "EH1 N T R AH0 N S"), (VERB, "IH0 N T R AE1 N S")),
    "estimate": ((VERB, "EH1 S T AH0 M EY2 T"), (NOUN, "EH1 S T AH0 M AH0 T")),
    "export": ((VERB, "IH0 K S P AO1 R T"), (NOUN, "EH1 K S P AO0 R T")),
    "frequent": ((ADJECTIVE, "F R IY1 K W AH0 N T"), (VERB, "F R IY0 K W EH1 N T")),
    "graduate": ((NOUN_AND_ADJECTIVE, "G R AE1 JH UW0 AH0 T"), (VERB, "G R AE1 JH UW0 EY2 T")),
    "impact": ((NOUN, "IH1 M P AE0 K T"), (VERB, "IH0 M P AE1 K T")),
    "import": ((VERB, "IH0 M P AO1 R T"), (NOUN, "IH1 M P AO2 R T")),
    "incline": ((NOUN, "IH1 N K L AY0 N"), (VERB, "IH0 N K L AY1 N")),
    "increase": ((VERB, "IH0 N K R IY1 S"), (NOUN, "IH1 N K R IY2 S")),
    "insert": ((NOUN, "IH1 N S ER0 T"), (VERB, "IH0 N S ER1 T")),
    "insult": ((NOUN, "IH1 N S AH0 L T"), (VERB, "IH0 N S AH1 L T")),
    "intimate": ((ADJECTIVE, "IH1 N T AH0 M AH0 T"), (VERB, "IH1 N T AH0 M EY2 T")),
    "lead": (("领导", "L IY1 D"), ("金属铅", "L EH1 D")),
    "moderate": ((ADJECTIVE, "M AA1 D ER0 AH0 T"), (VERB, "M AA1 D ER0 EY2 T")),
    "object": ((NOUN, "AA1 B JH EH0 K T"), (VERB, "AH0 B JH EH1 K T")),
    "permit": ((VERB, "P ER0 M IH1 T"), (NOUN, "P ER1 M IH2 T")),
    "produce": ((VERB, "P R AH0 D UW1 S"), (NOUN, "P R OW1 D UW0 S")),
    "progress": ((NOUN, "P R AA1 G R EH2 S"), (VERB, "P R AH0 G R EH1 S")),
    "project": ((NOUN, "P R AA1 JH EH0 K T"), (VERB, "P R AH0 JH EH1 K T")),
    "protest": ((NOUN, "P R OW1 T EH0 S T"), (VERB, "P R AH0 T EH1 S T")),
    "rebel": ((NOUN, "R EH1 B AH0 L"), (VERB, "R IH0 B EH1 L")),
    "record": ((NOUN_AND_ADJECTIVE, "R EH1 K ER0 D"), (VERB, "R IH0 K AO1 R D")),
    "refuse": ((VERB, "R IH0 F Y UW1 Z"), (NOUN, "R EH1 F Y UW2 S")),
    "reject": ((VERB, "R IH0 JH EH1 K T"), (NOUN, "R IY1 JH EH2 K T")),
    "resume": (("继续", "R IH0 Z UW1 M"), ("简历", "R EH1 Z AH0 M EY2")),
    "row": (("排；划船", "R OW1"), ("争吵", "R AW1")),
    "segment": ((NOUN, "S EH1 G M AH0 N T"), (VERB, "S EH2 G M EH1 N T")),
    "separate": ((ADJECTIVE, "S EH1 P ER0 AH0 T"), (VERB, "S EH1 P ER0 EY2 T")),
    "sow": (("播种", "S OW1"), ("母猪", "S AW1")),
    "suspect": ((NOUN, "S AH1 S P EH0 K T"), ("动词／形容词", "S AH0 S P EH1 K T")),
    "survey": ((NOUN, "S ER1 V EY2"), (VERB, "S ER0 V EY1")),
    "tear": (("撕裂", "T EH1 R"), ("眼泪", "T IH1 R")),
    "transfer": ((NOUN, "T R AE1 N S F ER0"), (VERB, "T R AE0 N S F ER1")),
    "transport": ((NOUN, "T R AE1 N S P AO0 R T"), (VERB, "T R AE0 N S P AO1 R T")),
    "update": ((NOUN, "AH1 P D EY0 T"), (VERB, "AH0 P D EY1 T")),
    "wound": (("伤口", "W UW1 N D"), ("wind 的过去式", "W AW1 N D")),
}


@lru_cache(maxsize=1)
def _dictionary():
    return cmudict.dict()


def _segments(arpabet):
    parts = [(phone.rstrip("012"), phone[-1] if phone[-1] in "012" else "") for phone in arpabet]
    segments = []
    for phone, stress in parts:
        if phone == "|":
            segments.append("")
        elif phone == "AH" and stress == "0":
            segments.append("ə")
        elif phone == "ER" and stress == "0":
            segments.append("ɚ")
        elif phone in VOWELS:
            segments.append(VOWELS[phone])
        else:
            segments.append(CONSONANTS[phone])
    return parts, segments


def _pronunciation(arpabet, label=None):
    parts, segments = _segments(arpabet)
    vowels = [index for index, (phone, _) in enumerate(parts) if phone in VOWELS]
    syllable_starts = {}
    for vowel_position, vowel_index in enumerate(vowels):
        previous_vowel = vowels[vowel_position - 1] if vowel_position else -1
        separators = [
            index for index in range(previous_vowel + 1, vowel_index)
            if parts[index][0] == "|"
        ]
        if separators:
            syllable_start = separators[-1] + 1
        elif previous_vowel == -1:
            syllable_start = 0
        else:
            between = [
                index for index in range(previous_vowel + 1, vowel_index)
                if parts[index][0] != "|"
            ]
            onset_length = max(
                (
                    length for length in range(1, min(3, len(between)) + 1)
                    if tuple(parts[index][0] for index in between[-length:]) in ONSETS
                ),
                default=0,
            )
            syllable_start = vowel_index - onset_length
        syllable_starts[vowel_index] = syllable_start

    ipa_stress = {}
    kokoro_stress = {}
    for index, (phone, stress) in enumerate(parts):
        mark = STRESS.get(stress, "")
        if phone not in VOWELS or not mark:
            continue
        kokoro_stress[syllable_starts[index]] = mark
        if len(vowels) > 1:
            ipa_stress[syllable_starts[index]] = mark

    result = {
        "ipa": "".join(
            ("." if parts[i][0] == "|" else "")
            + ipa_stress.get(i, "") + phone
            for i, phone in enumerate(segments)
        ),
        "phonemes": "".join(
            kokoro_stress.get(i, "") + KOKORO.get(phone, phone)
            for i, phone in enumerate(segments)
        ),
    }
    if label:
        result["label"] = label
    return result


def build_row(word):
    """Return one default pronunciation, or two labelled readings for a heteronym."""
    normalized = word.strip().lower()
    if normalized in HETERONYMS:
        return [_pronunciation(phones.split(), label) for label, phones in HETERONYMS[normalized]]
    if normalized in CITATION_FORMS:
        return [_pronunciation(CITATION_FORMS[normalized].split())]
    return [_pronunciation(_dictionary()[ALIASES.get(normalized, normalized)][0])]
