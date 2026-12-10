"""Codex notify adapter. No commands or user prompts are forwarded."""
import argparse
import hashlib
import json
import sys
import urllib.request
from urllib.error import URLError


def event_data(event, include_summary=False):
    if not isinstance(event,dict) or event.get("type")!="agent-turn-complete":
        return None
    ids=[event.get("thread-id"),event.get("turn-id")]
    if not all(isinstance(v,str) and v for v in ids):
        raise ValueError("通知缺少 thread-id 或 turn-id")
    key=hashlib.sha256(json.dumps(ids,ensure_ascii=False).encode()).hexdigest()
    summary=event.get("last-assistant-message")
    return {"request_id":key,"summary":summary[:320] if include_summary and isinstance(summary,str) else ""}


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--include-summary",action="store_true")
    parser.add_argument("--port",type=int,default=8765)
    parser.add_argument("notification")
    args=parser.parse_args()
    data=event_data(json.loads(args.notification),args.include_summary)
    if data is None:
        return
    req=urllib.request.Request(f"http://127.0.0.1:{args.port}/api/import/codex",
        json.dumps(data).encode(),{"Content-Type":"application/json","X-MeowBot":"studio"})
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req,timeout=5) as result:
        if result.status!=200:
            raise ValueError("工位未接受此通知")


if __name__=="__main__":
    try:
        main()
    except (URLError,ValueError) as err:
        print("MeowBot 未收到通知。请检查工位服务与端口。",file=sys.stderr)
        raise SystemExit(1) from err
