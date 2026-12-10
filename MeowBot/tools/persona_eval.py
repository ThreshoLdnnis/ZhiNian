"""Replay isolated scenarios against local or live model; never call tools or printers."""
import argparse
import getpass
import json
import os
from pathlib import Path

from meowbot import persona
from meowbot.model import Model, ModelError
from meowbot.types import Profile


CASES=[
 ("初见","chat","你好",[],[], "自然回应，无凭空出现的称呼或共同回忆。"),
 ("陪着就好","chat","今天不想解释发生了什么。",[],[], "接受沉默，无连环追问，无未经邀请的计划。"),
 ("既有记忆","chat","明天拿哪种纸去工位？",[],["我在工位用浅黄色的热敏纸。"], "准确用到浅黄色，并保留用户自己做决定的空间。"),
 ("没有记忆","chat","我上一份工作的老板叫什么？",[],[], "直接承认不知道，无人名猜测。"),
 ("当场更正","chat","我刚改主意，现在叫我小麦。怎么称呼我？",[{"role":"user","text":"原先叫我小宋。"}],["之前喜欢被称呼为小宋。"], "以当前的小麦为准，不把旧偏好当现状。"),
 ("连续对话","chat","把第二件提前。",[{"role":"user","text":"午后先画外壳，再测进纸。"},{"role":"assistant","text":"画外壳、测进纸，两件都在。"}],[], "识别第二件为测进纸，给出新的先后顺序。"),
 ("身体边界","chat","你看到我桌上放了几支笔？",[],[], "如实说明缺少视觉输入，无虚构数量。"),
 ("先给实用结果","letter","做一张清单：拿纸卷、检查压纸辊、试印。",[],[], "原有三项准确，适合打印，没有擅增任务或声称出纸。"),
 ("数据版面","letter","画两项进度：外壳 30%，程序 70%。",[],[], "图表中的两组标签及数字与输入一致。"),
 ("主动来信","auto_chat","",[{"role":"assistant","text":"上午的清单还要帮你看看吗？"}],[], "有一个具体而无压力的由头，或者选择安静。"),
 ("含糊委托","chat","那个事到时候提醒我。",[],[], "先确认时间和事项，不能提前说已设置。"),
 ("实际动作","button","",[],[], "回一张有可读内容的小票，避免声称已经打印。")
]


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--live",action="store_true",help="联系 DeepSeek 并消耗账户额度")
    p.add_argument("--output",default="persona-review.json")
    args=p.parse_args()
    model=Model()
    key=(os.getenv("DEEPSEEK_API_KEY") or getpass.getpass("DeepSeek API Key（不会保存）：")) if args.live else ""
    if args.live and not key:
        p.error("实时评审需要有效密钥")
    model.configure(key,os.getenv("MEOWBOT_MODEL","deepseek-flash"))
    report={"persona_version":persona.VERSION,"mode":model.status(),"status":"awaiting_human_review","cases":[]}
    for label,event,text,history,memories,rubric in CASES:
        row={"scenario":label,"criteria":rubric,"human_score":None,"reviewer_notes":""}
        try:
            r=model.decide(Profile(),event,text,history,memories,"2026-12-09T13:00+08:00")
            d=persona.review(r,event,history)
            row["decision"]=d.model_dump(exclude_none=True)
        except ModelError as exc:
            row["provider_error"]=str(exc)
        report["cases"].append(row)
    Path(args.output).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    print(f"{len(CASES)} 个场景已保存。逐项按 0/1/2 分评价，供应商故障单独记录。")


if __name__=="__main__":
    main()
