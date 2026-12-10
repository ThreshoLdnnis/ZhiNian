"""Small, local lexical index for explicitly approved memories."""
import re
import unicodedata


def normalized(text):
    return unicodedata.normalize("NFKC", text).casefold().strip()


_BOILERPLATE = re.compile(r"你还记得|你记得|还记得|记得|你知道|我提过|告诉过你|能告诉我|以前说过|我的|是什么|是多少|什么|吗|呢")
_GENERAL = re.compile(r"(?:你)?(?:还)?(?:记得我|记得什么|知道我什么|记住了什么)(?:吗|呢)?[?？。!！ ]*")


def terms(text):
    words = set(re.findall(r"[a-z0-9]+", text))
    for group in re.findall(r"[\u3400-\u9fff]+", text):
        words.update(group[i:i+2] for i in range(len(group)-1))
    return words


def select(query, recent):
    query = normalized(query)
    if not query or _GENERAL.fullmatch(query):
        return recent[:6]
    subject = _BOILERPLATE.sub(" ", query)
    # A generic verb like 喜欢 alone must not match two unrelated subjects.
    specific = re.sub(r"喜欢|偏好|我用|我爱|我想|我的", " ", subject).strip(" 我你呢吗呀?？!！。")
    if specific:
        subject=specific
    wanted = terms(subject)
    single={w for w in re.findall(r"[\u3400-\u9fff]+",subject) if len(w)==1 and w not in "我你它她他呢吗呀的还"}

    scored = []
    for fact in recent:
        haystack = normalized(fact)
        overlap = wanted.intersection(terms(haystack)) | {w for w in single if w in haystack}
        if overlap:
            scored.append((len(overlap), fact))
    scored.sort(key=lambda item: item[0], reverse=True)
    return [fact for _, fact in scored[:6]]
