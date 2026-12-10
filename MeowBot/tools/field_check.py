"""Read-only observation of a real Windows BOOT -> letter -> paper test."""
import argparse
import json
import time
import urllib.request
from pathlib import Path
from datetime import datetime, timezone


def state(port):
    with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/state",timeout=4) as r:
        return json.load(r)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--port",type=int,default=8765)
    p.add_argument("--timeout",type=int,default=100)
    p.add_argument("--output",default="field-check.json")
    args=p.parse_args()
    start=state(args.port)
    known={x["id"] for x in start["letters"]}
    report={"started_utc":datetime.now(timezone.utc).isoformat(),"model_mode":start["model"]["mode"],
            "driver_configured":start["device"]["ready"],"serial":start["device"]["serial"],
            "letter_generated":False,"driver_result":None,"paper_observed":None}
    print("保持工位运行，准备好纸卷。现在按一次 ESP32 的 BOOT。")
    stop=time.monotonic()+args.timeout
    target=None
    while time.monotonic()<stop:
        current=state(args.port)
        if not target:
            target=next((l["id"] for l in current["letters"] if l["source"]=="button" and l["id"] not in known),None)
        if target:
            l=next((l for l in current["letters"] if l["id"]==target),None)
            if l:
                report.update(letter_generated=True,driver_result=l["state"] or "digital")
                if l["state"] not in ("queued","sending"):
                    break
        time.sleep(.7)
    if target and report["driver_result"] in ("submitted","unknown","confirmed"):
        report["paper_observed"]=input("实际看到对应的完整纸条了吗？[y/N] ").strip().lower()=="y"
    report["pass"]=bool(report["letter_generated"] and report["paper_observed"] and report["driver_result"] in ("submitted","confirmed"))
    Path(args.output).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    print("验收通过。" if report["pass"] else "实物闭环尚未通过，查看报告中的串口和驱动状态。")
    raise SystemExit(0 if report["pass"] else 1)


if __name__=="__main__":
    main()
