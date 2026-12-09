import re

from . import storage

TOPICS = {
    "agreement": ("主谓一致", "圈出真正的主语和谓语，检查单复数。遇到 of 短语时，先找中心名词。", r"主谓|主语.{0,6}谓语|subject.?verb|agreement"),
    "tense": ("时态与体", "给段落标出时间参照点，再逐句检查一般现在、过去及完成时的使用。", r"时态|完成时|过去时|现在时|tense"),
    "articles": ("冠词与限定词", "找出单数可数名词，检查是否需要 a、an、the 或其他限定词。", r"冠词|限定词|article|determiner"),
    "number": ("名词单复数与可数性", "核对名词的可数性，再选择 much、many、amount 或 number。", r"可数|单复数|复数名词|countab|plural|quantifier"),
    "prepositions": ("介词", "把介词与前面的动词、名词或形容词作为整体记忆，再换一个语境造句。", r"介词|preposition"),
    "verb_forms": ("动词形式", "检查情态动词、to 不定式、动名词及分词前的提示词。", r"动词形式|非谓语|不定式|动名词|分词|语态|verb.form|gerund|passive|infinitive"),
    "sentence_structure": ("句子结构与标点", "检查每个完整分句是否有主谓，再核对并列、从属和句间标点。", r"句子结构|病句|标点|并列|从句|逗号|punctuation|fragment|run.?on|sentence.structure|clause"),
    "word_choice": ("用词与搭配", "把改正后的搭配抄成词组，再用新题目写一个句子。", r"用词|搭配|词汇|词义|collocation|word.choice|vocabulary"),
    "word_form": ("词形与拼写", "先确定空位需要的词性，再检查词缀与拼写。", r"拼写|词形|词性|spelling|word.form|part.of.speech"),
}


def topic_for(correction):
    code = correction.get("memory_category")
    if code in TOPICS:
        return code
    label = correction.get("category", "")
    for candidate, (_, _, pattern) in TOPICS.items():
        if re.search(pattern, label, re.IGNORECASE):
            return candidate
    return "other"


def profile():
    # Newest report wins for repeated grading of the same writing sample.
    seen_essays = set()
    groups = {}
    for row in storage.real_grade_snapshots():
        essay = row["source"].get("essay", "")
        fingerprint = " ".join(essay.split())
        if not fingerprint or fingerprint in seen_essays:
            continue
        seen_essays.add(fingerprint)
        corrections = set()
        for correction in row["report"].get("corrections", []):
            original = correction.get("original", "")
            if correction.get("severity") != "error" or not original or original not in essay:
                continue
            code = topic_for(correction)
            # Keep unmatched topics separate so unrelated errors do not become a "pattern".
            topic = code if code != "other" else ("other", " ".join(correction["category"].casefold().split()))
            unique = (topic, " ".join(original.split()))
            if unique in corrections:
                continue
            corrections.add(unique)
            name, practice, _ = TOPICS.get(code, (correction["category"], "用原句和修改对照复盘，再写一句同类例句。", ""))
            group = groups.setdefault(topic, {
                "id": topic if isinstance(topic, str) else ":".join(topic),
                "title": name, "practice": practice, "examples": [], "occurrences": 0,
                "latest_at": row["created_at"], "essay_ids": set(),
            })
            group["occurrences"] += 1
            group["essay_ids"].add(row["id"])
            if len(group["examples"]) < 4 and all(example["report_id"] != row["id"] for example in group["examples"]):
                group["examples"].append({"report_id": row["id"], "created_at": row["created_at"], "correction": correction})

    topics = []
    for group in groups.values():
        group["essay_count"] = len(group.pop("essay_ids"))
        topics.append(group)
    topics.sort(key=lambda group: (group["essay_count"], group["occurrences"], group["latest_at"]), reverse=True)
    return {
        "essays": len(seen_essays),
        "recurring": sum(group["essay_count"] >= 2 for group in topics),
        "occurrences": sum(group["occurrences"] for group in topics),
        "topics": topics,
    }
