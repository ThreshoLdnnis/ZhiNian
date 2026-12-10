import re
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo


def local(now, profile):
    return datetime.fromtimestamp(now, ZoneInfo(profile.timezone))


def quiet(now, profile):
    t=local(now,profile).strftime("%H:%M")
    a,b=profile.quiet_start,profile.quiet_end
    return a<=t<b if a<=b else (t>=a or t<b)


def slots(now, profile):
    if quiet(now,profile):
        return
    dt=local(now,profile)
    minute=dt.hour*60+dt.minute
    for channel, times in (("auto_chat",profile.chat_times),("auto_paper",profile.paper_times)):
        for value in sorted(times, reverse=True):
            h,m=map(int,value.split(":"))
            if 0<=minute-(h*60+m)<5:
                yield channel, f"sched-{channel}-{dt.date()}-{h:02d}{m:02d}"
                break


def due_timestamp(value, now):
    try:
        d=datetime.fromisoformat(value)
        if d.tzinfo is not None and now < d.timestamp() <= now+366*86400:
            return d.timestamp()
    except (ValueError, OverflowError, OSError):
        pass
    raise ValueError("请选择未来一年内的明确时间，日期时间必须带时区")


def number(s):
    if s.isdigit():
        return int(s)
    digits={c:i for i,c in enumerate("零一二三四五六七八九")}
    digits["两"]=2
    if "十" in s:
        a,b=s.split("十",1)
        return 10*digits.get(a,1)+digits.get(b,0)
    return digits.get(s,0)


def natural_reminder(text, now, profile):
    n=r"([0-9]{1,3}|[一二两三四五六七八九十]{1,3})"
    text=re.sub(r"^(请|帮我)?半(?:个)?小时后", "三十分钟后", text)
    rel=re.fullmatch(r"(?:请|帮我)?(?:在)?"+n+r"(分钟|小时|秒)后[，, ]*(?:请)?提醒我[：:,， ]*(.{1,180})",text)
    if rel:
        count,unit,body=rel.groups()
        due=now+number(count)*{"秒":1,"分钟":60,"小时":3600}[unit]
        return body, due_timestamp(datetime.fromtimestamp(due,ZoneInfo("UTC")).isoformat(),now)
    at=re.fullmatch(r"(?:请|帮我)?(今天|明天|后天)(上午|早上|下午|晚上|中午)?\s*"+n+r"(?:点|时|[:：])([0-9]{1,2}分?|半)?[，, ]*提醒我[：:,， ]*(.{1,180})",text)
    if at:
        day,period,h,m,body=at.groups()
        hour=number(h)
        if period and not 1<=hour<=12:
            raise ValueError("请确认提醒的小时")
        if period:
            hour=hour%12+(12 if period in ("下午","晚上","中午") else 0)
        minute=30 if m=="半" else int((m or "0").rstrip("分"))
        d=(local(now,profile)+timedelta(days=("今天","明天","后天").index(day))).replace(hour=hour,minute=minute,second=0,microsecond=0)
        return body,due_timestamp(d.isoformat(),now)
    return None
