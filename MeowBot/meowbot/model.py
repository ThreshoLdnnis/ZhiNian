import json
import os
import re
import threading
import httpx
from pydantic import ValidationError

from . import persona
from .types import Decision, Note


class ModelError(RuntimeError):
    pass


class Model:
    def __init__(self):
        self._key = os.environ.get("DEEPSEEK_API_KEY","").strip()
        self.name = os.environ.get("MEOWBOT_MODEL","deepseek-flash")
        self._lock = threading.Lock()

    def configure(self, key, name):
        with self._lock:
            self._key, self.name = key.strip(), name.strip()

    def status(self):
        with self._lock:
            return {"mode":"deepseek" if self._key else "local", "model":self.name}

    def distill(self, raw, preferences):
        with self._lock:
            key, model = self._key, self.name
        if not key:
            raise ModelError("请先在工位连接模型，或使用本地草稿")
        system = (
            "你是纸念的语音成笺编辑。仅整理用户选中的原话，去口癖，保留最终改口、时间、数字、否定、单位；"
            "未给单位时不补单位。情绪是正文时保留。偏好仅影响行文，禁止新增任务。"
            "返回 JSON：title 短标题，blocks 为 1-8 项。每项 kind 只能是 text、check、bar、pair、stamp；"
            "text 必填且最多 160 字；bar 有整数 value(0-100)；pair 有非空 right(至多80字)。"
            "输出一种主版式，允许进度附短说明。没有给的百分比不能猜。不要执行任何操作。"
        )
        payload={"model":model,"response_format":{"type":"json_object"},"max_tokens":1300,
                 "messages":[{"role":"system","content":system},{"role":"user","content":json.dumps(
                     {"selected_transcript":raw,"style_preferences":preferences},ensure_ascii=False)}]}
        try:
            with httpx.Client(timeout=httpx.Timeout(25,connect=6),follow_redirects=False) as client:
                response=client.post("https://api.deepseek.com/chat/completions",json=payload,
                                     headers={"Authorization":"Bearer "+key})
                response.raise_for_status()
            return Note.model_validate_json(response.json()["choices"][0]["message"]["content"])
        except (ValueError,KeyError,IndexError,TypeError,httpx.HTTPError) as exc:
            raise ModelError("模型暂未返回有效草稿，可以继续编辑本地版面") from exc

    def decide(self, profile, event, text, history, memories, localtime):
        with self._lock:
            key, model = self._key, self.name
        if not key:
            return persona.local_reply(profile,event,text,history,memories)
        messages=[{"role":"system","content":persona.system(profile)}]
        for item in history:
            if item["role"] in ("user","assistant"):
                messages.append({"role":item["role"],"content":item["text"]})
        current=dict(event=event,text=text,local_time=localtime,user_approved_memories=memories)
        messages.append({"role":"user","content":json.dumps(current,ensure_ascii=False)})
        payload = {"model":model,"response_format":{"type":"json_object"},"max_tokens":1300,"messages":messages}
        for attempt in range(2):
            try:
                with httpx.Client(timeout=httpx.Timeout(25.0,connect=6.0), follow_redirects=False) as client:
                    r=client.post("https://api.deepseek.com/chat/completions",json=payload,headers={"Authorization":"Bearer "+key})
                if r.status_code in (401,403):
                    raise ModelError("模型拒绝了此密钥，请在设置里重新连接")
                if r.status_code == 429:
                    raise ModelError("模型调用过于频繁或额度不足，请稍后重试")
                if r.status_code >= 400:
                    raise ModelError(f"模型服务返回 {r.status_code}，请检查模型名称或稍后重试")
                result=Decision.model_validate_json(r.json()["choices"][0]["message"]["content"])
                if event in ("letter","button","auto_paper","task_done") and not (result.note or (result.skip and event=="auto_paper")):
                    raise ValueError("缺少版面")
                if result.note:
                    mentioned=[text]+[m["text"] for m in history if m["role"]=="user"]+memories
                    evidence={int(v) for line in mentioned for v in re.findall(r"(?<![.．\d-])(\d{1,3})\s*[%％]",line)}
                    if any(b.kind=="bar" and b.value not in evidence for b in result.note.blocks):
                        raise ValueError("图表使用了没有提供的百分比")
                return result
            except (ValidationError, ValueError, IndexError, KeyError, TypeError):
                if attempt:
                    raise ModelError("模型连续两次未返回有效版面，本次没有创建纸条")
                payload["messages"].append({"role":"user","content":"请检查 JSON 和必需字段，按事件给出完整有效的结果。"})
            except httpx.HTTPError:
                raise ModelError("暂时连不到 DeepSeek，消息尚未提交，可以重试")
