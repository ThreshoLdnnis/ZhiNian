import io
import os
from functools import lru_cache
from itertools import zip_longest
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


@lru_cache(maxsize=12)
def font(size):
    for path in (os.getenv("MEOWBOT_FONT"), "C:/Windows/Fonts/msyh.ttc","C:/Windows/Fonts/simhei.ttf",
                 "/System/Library/Fonts/PingFang.ttc","/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"):
        if path and Path(path).is_file():
            return ImageFont.truetype(path,size)
    raise RuntimeError("未找到中文字体，请设置 MEOWBOT_FONT 指向 TTF/TTC 字体")


def break_lines(value,face,width):
    for para in value.splitlines() or [""]:
        line=""
        for char in para:
            if line and face.getlength(line+char)>width:
                yield line
                line=""
            line+=char
        yield line


def receipt(note, name):
    lines=[]
    def wrap(value,size,x=20):
        for line in break_lines(value,font(size),384-x-20):
            lines.append(("text",x,size,line))
    wrap("Dearbit.  /  纸念",16)
    wrap(note.title,29)
    lines.append(("rule",))
    for b in note.blocks:
        if b.kind=="pair":
            left=break_lines(b.text,font(20),174)
            right=break_lines(b.right,font(20),150)
            lines.extend(("pair",a,z) for a,z in zip_longest(left,right,fillvalue=""))
        elif b.kind=="stamp":
            lines.append(("stamp",b.text))
        else:
            if b.kind=="check":
                lines.append(("check",))
            label=b.text
            if b.kind=="bar" and f"{b.value}%" not in label:
                label=f"{label}  {b.value}%"
            wrap(label,23 if b.kind=="heading" else 20,48 if b.kind=="check" else 20)
            if b.kind=="bar":
                lines.append(("bar",b.value))
        lines.append(("gap",))
    wrap(name,16)
    def height(row):
        return row[2]+9 if row[0]=="text" else {"pair":29,"rule":16,"stamp":34,"bar":17,"check":0,"gap":7}[row[0]]
    canvas=Image.new("L",(384,40+sum(map(height,lines))),255)
    draw=ImageDraw.Draw(canvas)
    y=16
    for row in lines:
        kind=row[0]
        if kind=="text":
            draw.text((row[1],y),row[3],font=font(row[2]),fill=0,anchor="lt")
        elif kind=="pair":
            if row[1]:
                draw.text((20,y),row[1],font=font(20),fill=0,anchor="lt")
            if row[2]:
                draw.text((364,y),row[2],font=font(20),fill=0,anchor="rt")
        elif kind=="rule":
            draw.line((20,y+5,364,y+5),fill=0,width=2)
        elif kind=="check":
            draw.rectangle((21,y+2,36,y+17),outline=0,width=2)
        elif kind=="bar":
            draw.rectangle((20,y,363,y+10),outline=0)
            if row[1]:
                draw.rectangle((20,y,20+int(343*row[1]/100),y+10),fill=0)
        elif kind=="stamp":
            draw.line([(22,y+25),(22,y+4),(31,y+10),(44,y+10),(53,y+4),(53,y+25),(46,y+29),(29,y+29),(22,y+25)],fill=0,width=2)
            if row[1]:
                draw.text((64,y+3),row[1],font=font(18),fill=0,anchor="lt")
            for x in [31,44]:
                draw.line((x,y+17,x+3,y+17),fill=0,width=2)
        y+=height(row)
    out=io.BytesIO()
    canvas.point(lambda x: 255 if x>=160 else 0,mode="1").save(out,"PNG")
    return out.getvalue()
