# Dearbit MeowBot 0.2.0 · 鱼鱼的工位

这是可运行的首代 Agent，采用单人、本机服务模式。你可以在浏览器里和鱼鱼交谈、留下记忆、设置提醒、收电子信，也可以让它主动把信递到已绑定的 X18。Windows 电脑在这一版承担模型调用、事件调度和打印桥接。关闭浏览器后它仍然工作，退出服务或让电脑休眠会暂停执行。

## 先看运行效果

打开包内的 **Preview.html**，可以看三个性格的实际离线回应、记忆更正过程和三张真实 PNG 输出。回放无需安装，开放聊天请启动工位并连接模型。

从 0.1.0 升级时，退出旧服务，将新包解压到新目录，启动本版。相同用户和数据目录会沿用记忆、信件、提醒和设备设置，升级前可退出程序后备份整个数据目录。两版应分开启动。

## 在 Windows 第一次见到鱼鱼

1. 完整解压 ZIP。建议安装 64 位 Python 3.12，保留 Windows 的 Python Launcher。下载入口在 [Python for Windows](https://www.python.org/downloads/windows/)。
2. 双击 **Start-MeowBot.cmd**。首次启动需要网络安装依赖，以后直接启动。本机浏览器自动打开 `http://127.0.0.1:8765`。窗口保持打开即可。
3. 先试「记住：我喜欢短便笺」，再说「你记得什么」。打开「设置 → 记忆本」可以修改、删除。关掉服务再启动，记忆仍在。你可以说「十分钟后提醒我拿纸」，或在工位里用日期选择器精确设定。
4. 想让它自由聊天，在「设置 → 模型连接」填 DeepSeek API Key 和有权限使用的模型名称，发一句「我今天总算把原型的盖子合上了」。密钥只在这个进程存活。可改由启动前设置 DEEPSEEK_API_KEY 与 MEOWBOT_MODEL，默认模型名为 deepseek-flash。模型调用会将这轮内容、近期对话、少量相关记忆发送给 DeepSeek。连接状态标签显示选择的模式，首次实际回复才验证密钥。
5. 点「请它写一张纸条」，试一个题目「明天去华强北要带热敏纸、杜邦线和开发板，帮我排成勾选清单」。信匣可以查看、存 PNG 和发送打印。日常闲聊不会自动变成纸条。

本地基础模式具有确定性的记忆、提醒和便笺能力。开放式对话和生成式排版使用已配置的模型。本地也能把「进度：外壳 30%、程序 70%」印成图条，把「对照：主控=ESP32-C3、机芯=X18」印成双栏。点「请它写一张纸条」可先看电子草稿。程序遇到模型故障会显示错误并保留输入。

## 工具入口

- 在工位的待提醒区点「导出日历」，取得当前待提醒事项的 ICS 文件。导入日历后的后续改动由两个应用分别管理。
- 在信匣点「摘录邮件」，选择本地 EML 文件（含纯文本正文，最大 24 KiB）。摘录会成为一张可预览的电子信。
- 在聊天中可直接说「把记忆「我喜欢长信」改成「我喜欢短笺」」。旧句必须与已存原文一致，也可在记忆本中点选修改。
- 可选的 Codex CLI 通知、各模块取舍与测试范围见 [模块复盘](OPEN_SOURCE_REVIEW.md)。

## 接上你的 COM5 和 X18

1. 用 USB 数据线连接已烧录的 ESP32，关闭 Arduino 串口监视器以及此前占用 COM5 或蓝牙连接的预览程序。给 X18 装好热敏纸并开机。
2. 从 [TiMini Print Community Releases](https://github.com/Dejniel/TiMini-Print/releases) 获取对应 Windows 的 **Command-Line** 可执行文件，保存到本机固定位置。上游把 X18 列在 Pocket Printer 系列中，公开 CLI 接受明确指定的蓝牙名称或地址及 PNG 文件。具体示例见 [上游用法](https://github.com/Dejniel/TiMini-Print#command-line-interface)。首次连接若系统弹出配对请求，核对本机的设备再配对。
3. 双击 **Setup-Device.cmd**，输入或拖入 CLI 文件。运行扫描后填写自己打印机的准确蓝牙地址，名称唯一时也可填名称。串口填 **COM5**，波特率已设为 115200。保存后重启 MeowBot。界面会区分“已配置打印目标”和串口实际连接状态。
4. 按一次实体 BOOT。程序识别原固件的「鱼鱼：我在！」行，忽略 PET ONLINE 心跳。它会写一张信，生成 384 像素宽的 1-bit PNG，通过驱动向绑定的打印机发送。到信匣核对状态，亲眼看到纸再点「看到了出纸」。
5. 想留下验收记录，保持服务运行，另行双击 **Check-Paper.cmd**。按提示再按一次实体 BOOT。结果保存为 field-check.json，只含模式、串口和验收状态。这样可以区分按钮未到达、已生成但未配置驱动、驱动已接受、实物已观察。
6. 时间触发的主动聊天和打印在设置中分别开启。每个频道最多三个每日时刻，工位采用所选时区。自动纸张限额按工位当地日期计算，手动按键和手动打印另计。两项留空时保持安静。你也可以说「今天别打扰我」或「恢复主动互动」。提醒会在安静时段结束后进工位消息，主动来信错过五分钟窗口后跳过。后台运行的是本机服务，iOS 在前后台均未接入系统推送。

驱动失败或超时可能已经有部分纸出来。程序将不确定任务留给人工核对，不会因启动、轮询或 HTTP 重试自动重发。明确需要再次发纸时，在信匣点「重新发送」。在驱动提交后缺纸或卡纸的情形，实际结果由使用者核对。本版本没有实现 X18 纸张传感器遥测。

## 结构与数据

| 部件 | 职责 |
|---|---|
| meowbot/persona.py、model.py | 版本化人格、三种语气、回合输入、生成结果校验、本地运行路径 |
| meowbot/engine.py、clock.py | 串行化同一用户的回合，分发明确委托，确认建议，按时生成消息及纸条 |
| meowbot/store.py | SQLite WAL，记忆、对话、提醒、纸条、打印队列、事件号与动作记录 |
| meowbot/render.py | 中文换行、段落、标题、清单、百分比图条和猫印章，预览与驱动使用同一张 PNG |
| meowbot/device.py、runtime.py | 单实例锁、串口断线重连、指定目标的 CLI、打印状态恢复 |
| meowbot/web.py、static/ | 本机 API 与自适应工位、原有五种毛色与每种四套照片动作 |
| tests/、tools/ | 自动回归、人格评审、实物闭环验收 |

每次用户回合带唯一 request_id，重复请求返回首次结果。生成和数据提交分开，一个事务写入对话、纸条、打印意图和回执。打印工作线程只领取一次；程序在发送中途退出时，恢复为待核对。系统例外来自设备端缺少逐张确认，无法对物理出纸做分布式的精准一次保证。

默认目录为用户主目录下的 .dearbit/meowbot，Windows 通常是 %USERPROFILE%\.dearbit\meowbot。照片随包提供，用户数据首次启动时才创建。设备配置在 devices.json，其他记录在 meowbot.sqlite3。备份前正常退出服务，复制整个目录。数据库使用本机账户权限，内容按明文保存。删记忆会将这条移出长期记忆并隔断此前聊天供给模型的上下文，已有信件和用户可见聊天历史仍在。发送给模型服务的数据遵循供应商的数据处理设置。

仅绑定 127.0.0.1，浏览器请求校验 Host、Origin 和写请求头。使用者和本机进程处于同一信任边界。部署团队共享前还需要账户、鉴权、数据隔离、网络部署与容量验证。外部 CLI 独立安装，当前包里没有分发上游驱动。

## 工程运行

支持 Python 3.12。第一次运行安装 requirements.txt 所列依赖。Windows 可以沿用双击启动。macOS 或 Linux 需系统具备中文字体，或通过 MEOWBOT_FONT 指向可读的 TTF/TTC。

```sh
python -m venv .venv
# 激活环境后
python -m pip install -r requirements.txt
python run.py
python -m unittest discover -v
python -m tools.persona_eval --output persona-review.json
```

要跑真实模型的 12 个评审场景，使用 `python -m tools.persona_eval --live --output persona-live.json`。它会消耗模型额度，使用独立的虚构测试资料，运行过程不发送打印。逐项评分标准见 PERSONA.md。可以用 `python run.py --no-browser --port 8766` 换端口。MEOWBOT_DATA 可用于指定独立数据目录。

## 给现有程序接入

同一台电脑上的 Studio 或获准的本地程序可向 `POST /api/turn` 发送 JSON，写请求携带 `X-MeowBot: studio`。request_id 对一次逻辑事件保持不变，支持断线重试。复用同编号但更改内容返回 409。返回的 state 表示该次提交，设备的最新状态以 `GET /api/state` 为准。接口定义可在运行中的 `/openapi.json` 查看。

```python
import uuid, httpx

base = "http://127.0.0.1:8765"
event = {"request_id": uuid.uuid4().hex, "event": "task_done",
         "text": "外壳尺寸复核完成，已标出两个卡扣位置。"}
response = httpx.post(base + "/api/turn", json=event,
                      headers={"X-MeowBot": "studio"}, timeout=65)
response.raise_for_status()
print(response.json())
```

chat 接对话，letter 写一张电子草稿，button 代表按键写信并尝试出纸，task_done 把已完成任务整理成数字回执。实体打印通过已绑定驱动和受限动作发起。每次发送只接收系统生成的位图。首次使用建议单独启动此工位，不要让旧版 Studio 与 MeowBot 同时监听同一串口。

DeepSeek 的结构化输出遵循[官方 JSON Output 接口](https://api-docs.deepseek.com/guides/json_mode/)。本次交付验证范围与设备侧验收入口见 VERIFICATION.md。
