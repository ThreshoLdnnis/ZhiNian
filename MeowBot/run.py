"""Launch one local Dearbit workstation."""
import argparse
import json
import os
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path


def data_dir():
    return Path(os.environ.get("MEOWBOT_DATA") or Path.home()/".dearbit"/"meowbot")


def load_devices():
    path=data_dir()/"devices.json"
    if path.exists():
        config=json.loads(path.read_text(encoding="utf-8"))
        for name in ("MEOWBOT_SERIAL","MEOWBOT_PRINTER","TIMINI_CLI"):
            if name in config:
                os.environ.setdefault(name,str(config[name]))


def setup_devices():
    import subprocess
    root=data_dir()
    root.mkdir(parents=True,exist_ok=True)
    path=root/"devices.json"
    previous=json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    def ask(label,key):
        v=input(f"{label} [{previous.get(key,'')}]：").strip().strip('"')
        return "" if v=="-" else v or previous.get(key,"")
    print("设备设置。回车沿用当前值，单个减号清空。")
    print("需要 TiMini Print Community 的 Windows Command-Line 版本。下载入口在 README。")
    cli=ask("将 CLI 的 exe 文件拖入此窗口，或输入完整路径","TIMINI_CLI")
    if cli:
        p=Path(cli).expanduser().resolve()
        if not p.is_file():
            raise ValueError("找不到 CLI 文件")
        cli=str(p)
        if input("现在扫描附近支持的打印机？[Y/n] ").strip().lower()!="n":
            subprocess.run([cli,"--scan"],timeout=75,check=False,
                env={k:v for k,v in os.environ.items() if k not in ("DEEPSEEK_API_KEY","OPENAI_API_KEY")}|{"TIMINIPRINT_NO_UPDATE_CHECK":"1"})
    target=ask("输入扫描结果里自己的蓝牙地址或准确名称","MEOWBOT_PRINTER")
    port=ask("ESP32 串口，如 COM5；不用实体按键可留空","MEOWBOT_SERIAL")
    if target.startswith("-"):
        raise ValueError("请输入蓝牙名称或地址")
    config=dict(TIMINI_CLI=cli, MEOWBOT_PRINTER=target, MEOWBOT_SERIAL=port)
    tmp=path.with_suffix(".new")
    tmp.write_text(json.dumps(config,ensure_ascii=False,indent=2),encoding="utf-8")
    os.replace(tmp,path)
    print("设备配置已保存，重新启动 MeowBot 后生效。")


def open_when_ready(url):
    for _ in range(40):
        try:
            with urllib.request.urlopen(url+"/api/state",timeout=.5) as r:
                if "version" in json.load(r):
                    webbrowser.open(url+"/desk/" if (Path(__file__).resolve().parent.parent/"ui").is_dir() else url)
                    return
        except (OSError,ValueError):
            time.sleep(.25)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--setup",action="store_true")
    parser.add_argument("--no-browser",action="store_true")
    parser.add_argument("--port",type=int,default=8765)
    args=parser.parse_args()
    if args.setup:
        return setup_devices()
    load_devices()
    import uvicorn
    from meowbot.web import create_app
    url=f"http://127.0.0.1:{args.port}"
    print(f"MeowBot · {url}\n数据目录 {data_dir()}\n保持此窗口运行。按 Ctrl+C 正常退出。",flush=True)
    if not args.no_browser:
        threading.Thread(target=open_when_ready,args=(url,),daemon=True).start()
    uvicorn.run(create_app(port=args.port),host="127.0.0.1",port=args.port,workers=1,access_log=False)


if __name__=="__main__":
    main()
