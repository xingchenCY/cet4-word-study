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
    "emphasise": "emphasize", "favourably": "favorably", "favouritism": "favoritism",
    "finalise": "finalize", "flavour": "flavor", "fulfilment": "fulfillment",
    "globalise": "globalize",
    "gramme": "gram", "minimise": "minimize", "penalise": "penalize",
    "professionalisation": "professionalization", "professionalise": "professionalize",
    "reflexion": "reflection", "scrutinise": "scrutinize", "specialised": "specialized",
    "subsidise": "subsidize", "unfavourable": "unfavorable", "reservior": "reservoir",
    "vapour": "vapor", "waggon": "wagon",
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

# Pick one preferred US pronunciation per spelling.
PREFERRED_PRONUNCIATIONS = {
    "abstract": "AE1 B S T R AE0 K T",
    "abuse": "AH0 B Y UW1 S",
    "accent": "AE1 K S AH0 N T",
    "advocate": "AE1 D V AH0 K AH0 T",
    "appropriate": "AH0 P R OW1 P R IY0 AH0 T",
    "associate": "AH0 S OW1 S IY0 AH0 T",
    "attribute": "AE1 T R AH0 B Y UW2 T",
    "bow": "B OW1",
    "combat": "K AA1 M B AE0 T",
    "combine": "K AH0 M B AY1 N",
    "complex": "K AA1 M P L EH0 K S",
    "compound": "K AA1 M P AW0 N D",
    "compress": "K AH0 M P R EH1 S",
    "concert": "K AA1 N S ER0 T",
    "concrete": "K AA1 N K R IY0 T",
    "construct": "K AH0 N S T R AH1 K T",
    "conduct": "K AA1 N D AH0 K T",
    "conflict": "K AA1 N F L IH0 K T",
    "content": "K AA1 N T EH0 N T",
    "contest": "K AA1 N T EH0 S T",
    "contract": "K AA1 N T R AE2 K T",
    "contrast": "K AA1 N T R AE2 S T",
    "convert": "K AA1 N V ER0 T",
    "decrease": "D IY1 K R IY2 S",
    "defect": "D IY1 F EH0 K T",
    "detail": "D IH0 T EY1 L",
    "desert": "D EH1 Z ER0 T",
    "dictate": "D IH0 K T EY1 T",
    "digest": "D AY1 JH EH0 S T",
    "entrance": "EH1 N T R AH0 N S",
    "estimate": "EH1 S T AH0 M AH0 T",
    "export": "EH1 K S P AO0 R T",
    "frequent": "F R IY1 K W AH0 N T",
    "graduate": "G R AE1 JH UW0 AH0 T",
    "impact": "IH1 M P AE0 K T",
    "import": "IH1 M P AO2 R T",
    "incline": "IH1 N K L AY0 N",
    "increase": "IH1 N K R IY2 S",
    "insert": "IH1 N S ER0 T",
    "insult": "IH1 N S AH0 L T",
    "intimate": "IH1 N T AH0 M AH0 T",
    "lead": "L IY1 D",
    "moderate": "M AA1 D ER0 AH0 T",
    "object": "AA1 B JH EH0 K T",
    "permit": "P ER1 M IH2 T",
    "produce": "P R OW1 D UW0 S",
    "progress": "P R AA1 G R EH2 S",
    "project": "P R AA1 JH EH0 K T",
    "protest": "P R OW1 T EH0 S T",
    "rebel": "R EH1 B AH0 L",
    "record": "R EH1 K ER0 D",
    "refuse": "R IH0 F Y UW1 Z",
    "reject": "R IY1 JH EH2 K T",
    "resume": "R IH0 Z UW1 M",
    "row": "R OW1",
    "segment": "S EH1 G M AH0 N T",
    "separate": "S EH1 P ER0 AH0 T",
    "sow": "S OW1",
    "suspect": "S AH1 S P EH0 K T",
    "survey": "S ER1 V EY2",
    "tear": "T EH1 R",
    "transfer": "T R AE1 N S F ER0",
    "transport": "T R AE1 N S P AO0 R T",
    "update": "AH1 P D EY0 T",
    "wound": "W UW1 N D",
    "banqueting": "B AE1 NG K W AH0 T IH0 NG",
    "commonplaceness": "K AA1 M AH0 N P L EY2 S N AH0 S",
    "costless": "K AO1 S T L AH0 S",
    "digitalized": "D IH1 JH IH0 T AH0 L AY2 Z D",
    "goallessness": "G OW1 L L AH0 S N AH0 S",
    "innovativeness": "IH1 N AH0 V EY2 T IH0 V N AH0 S",
    "innovational": "IH2 N AH0 V EY1 SH AH0 N AH0 L",
    "instrumentally": "IH2 N S T R AH0 M EH1 N T AH0 L IY0",
    "livestream": "L AY1 V | S T R IY2 M",
    "mispredict": "M IH0 S P R IH0 D IH1 K T",
    "needlessness": "N IY1 D L AH0 S N AH0 S",
    "professionalization": "P R AH0 F EH2 SH AH0 N AH0 L AY2 Z EY1 SH AH0 N",
    "professionalisation": "P R AH0 F EH2 SH AH0 N AH0 L AY2 Z EY1 SH AH0 N",
    "serially": "S IH1 R IY0 AH0 L IY0",
    "sustainably": "S AH0 S T EY1 N AH0 B L IY0",
    "systematicness": "S IH2 S T AH0 M AE1 T IH0 K N AH0 S",
    "underestimation": "AH2 N D ER0 EH2 S T AH0 M EY1 SH AH0 N",
    "unsustainability": "AH0 N S AH0 S T EY2 N AH0 B IH1 L IH0 T IY0",
    "worshipper": "W ER1 SH AH0 P ER0",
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


def _pronunciation(arpabet):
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
    return result


def build_row(word):
    """Return one preferred US pronunciation."""
    normalized = word.strip().lower()
    if normalized in PREFERRED_PRONUNCIATIONS:
        return [_pronunciation(PREFERRED_PRONUNCIATIONS[normalized].split())]
    if normalized in CITATION_FORMS:
        return [_pronunciation(CITATION_FORMS[normalized].split())]
    return [_pronunciation(_dictionary()[ALIASES.get(normalized, normalized)][0])]
