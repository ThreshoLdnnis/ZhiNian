"""User-selected imports and portable reminders for a single local workstation."""
import hashlib
import re
from datetime import datetime, timezone
from email import policy
from email.parser import BytesParser

from .types import Block, Note


def digest(value):
    return hashlib.sha256(value).hexdigest()


def excerpt_blocks(body, limit=320):
    text=body.strip()
    if len(text)>limit:
        text=text[:limit-1]+"…"
    return [Block(kind="text",text=text[i:i+160]) for i in range(0,len(text),160) if text[i:i+160].strip()]


def email_note(raw):
    if not raw or len(raw)>24*1024:
        raise ValueError("请选择不超过 24 KiB 的 EML 文本邮件")
    try:
        mail=BytesParser(policy=policy.default).parsebytes(raw)
        subject=str(mail.get("Subject") or "").strip()
        sender=str(mail.get("From") or "").strip()
        if mail.defects or not (subject or sender):
            raise ValueError("缺少有效的邮件标头")
        part=mail.get_body(preferencelist=("plain",))
        if not part or part.get_content_type()!="text/plain" or part.is_attachment():
            raise ValueError("此邮件没有可摘录的纯文本正文")
        body=part.get_content()
        if not isinstance(body,str) or not body.strip():
            raise ValueError("邮件正文为空")
    except (LookupError,UnicodeError,RecursionError) as err:
        raise ValueError("无法读取邮件编码或结构") from err
    blocks=[Block(kind="pair",text="发件人",right=sender[:80] or "未提供")]
    blocks.extend(excerpt_blocks(body))
    return Note(title=(subject or "邮件摘录")[:32],blocks=blocks)


def ics_text(value):
    return value.replace("\\","\\\\").replace("\r\n","\n").replace("\r","\n").replace("\n","\\n").replace(";","\\;").replace(",","\\,")


def fold_line(line):
    """RFC 5545 lines, including the continuation space, fit in 75 octets."""
    chunk=""
    size=0
    for char in line:
        length=len(char.encode("utf-8"))
        if size+length>75:
            yield chunk
            chunk=" "
            size=1
        chunk+=char
        size+=length
    yield chunk


def calendar_export(reminders, namespace, now):
    def stamp(ts):
        return datetime.fromtimestamp(ts,timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Dearbit//MeowBot//ZH","CALSCALE:GREGORIAN"]
    for r in reminders:
        # Reminder IDs in this store are retained after cancellation/delivery.
        title=ics_text(re.sub(r"[\x00-\x09\x0b\x0c\x0e-\x1f\x7f]", "",r["text"]))
        lines.extend(["BEGIN:VEVENT",f"UID:{namespace}-{r['id']}@meowbot.dearbit",
                      "DTSTAMP:"+stamp(now),"DTSTART:"+stamp(r["due"]),"SUMMARY:"+title,
                      "BEGIN:VALARM","ACTION:DISPLAY","TRIGGER:PT0S","DESCRIPTION:"+title,
                      "END:VALARM","END:VEVENT"])
    lines.append("END:VCALENDAR")
    return ("\r\n".join(part for line in lines for part in fold_line(line))+"\r\n").encode("utf-8")
