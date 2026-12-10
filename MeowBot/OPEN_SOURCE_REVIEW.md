# MeowBot 0.2.0 · 模块复盘

本轮在原有 Windows 单人工位基础上升级。可运行程序、离线回放和下表分别回答三个问题：在哪里试、现在是什么效果、哪些还要在你的工位验收。

| 模块 | 查阅的项目或规范 | 取用方式与本次变化 | 验收边界 |
|---|---|---|---|
| 人格和聊天 | [SillyTavern 角色设计](https://github.com/SillyTavern/SillyTavern-Docs/blob/main/Usage/Characters/characterdesign.md) | 参考角色描述与示例对话的分工。三种语气用同一情境校准，示例由 Dearbit 编写。模型请求按原始 user/assistant 角色传递历史。 | 离线有固定回应，云端有结构化请求测试。开放聊天的自然度需真实模型、多轮使用者评审。 |
| 基础与长期记忆 | [Letta 记忆块](https://docs.letta.com/v1-sdk/memory/memory-blocks) | 借鉴身份与用户事实分别管理。小规模 SQLite 本地记忆保留用户确认、更正和删除路径。按主题查问会过滤零相关结果，宽泛回顾或无文字触发可取最近记录。更正原话会切断旧聊天上下文，重启后仍有效。 | 上限 256 条明确事实，单次最多选 6 条；中英文词面匹配对同义改写和指代仍有限。 |
| 主动聊天与递纸 | [APScheduler 调度指南](https://apscheduler.readthedocs.io/en/master/userguide.html) | 参考错过时间段后合并到最近一次的策略。聊天、纸条分别合并，同频道在五分钟宽限期内积压的多个时刻只取最近一个。 | 关闭服务期间不会执行。正常运行中先后到达两个设定时刻，仍可分别触发。 |
| 电子小票与排版 | [ReceiptLine 列式语法](https://github.com/receiptline/receiptline) | 借鉴分列排版，沿用 Pillow 生成 384 像素黑白 PNG。新加双栏键值行、明确百分比的离线图条；云端返回引用不到的百分比会要求重新生成。 | 图条检查数字来源，数字与标签的语义对应仍需核对。真实热敏纸的黑度、撕纸位置须看实物。 |
| 实体设备与队列 | [TiMini Print Community](https://github.com/Dejniel/TiMini-Print) | 沿用单独安装的 CLI 发送 PNG。自动发件记录绑定原时段，用户撤销后保留电子信。升级前没有时段记录的旧自动队列保留电子副本，由用户选择是否打印。 | 真实子进程和测试驱动已跑。X18 的走纸及缺纸恢复需要 Windows 实机。 |
| 提醒和日程 | [RFC 5545](https://datatracker.ietf.org/doc/html/rfc5545) | 支持「半小时后提醒我」；导出待办为带闹钟的 ICS，保留时区换算、稳定事件标识、中文折行及特殊字符转义。 | 下载的是当时的快照。Apple / Google 日历的实际导入与通知取决于客户端；双向同步尚待实现。 |
| 邮件 | [Python email.parser](https://docs.python.org/3/library/email.parser.html) | 直接使用标准库 MIME 解析，用户选择纯文本 EML 后在本地提取发件人、主题和正文前 320 字，生成电子信。相同文件重复导入返回同一张。 | 单封最大 24 KiB，略过附件。没有绑定邮箱、后台监听或代发。 |
| Coding Agent | [OpenAI Codex CLI notify](https://developers.openai.com/codex/config-advanced) | 适配 agent-turn-complete。默认只收回合结束事件，按 thread-id 与 turn-id 去重。可选带上最后回复的前 320 字。 | 用通知样例验证适配器。真实 Codex 账号和持续运行环境还需联调。回执不代表代码通过测试。 |
| 工位界面 | 现有 Dearbit Studio 和随包五种毛色素材 | 在待提醒旁边开放「导出日历」，在信匣开放「摘录邮件」。沿用桌面/窄屏排版和猫咪动作。 | 校验页面入口、脚本和图片。iPhone 真机视觉走查待做。 |

角色、检索、调度、排版采用项目内实现。运行时没有增加外部框架依赖。TiMini 保持独立安装。单封邮件和 Codex 通知走本地数字信件通道，不进入模型上下文，也不会触发自动出纸。

## 可以复现的差别

1. 只保存「我喜欢短便笺」，再问车牌号。0.1.0 会用短便笺作答，0.2.0 的本地回复承认没有相关记忆。联网模式向模型提供的已确认事实列表在该场景为空。
2. 将递纸设为 12:20 与 12:21，服务首次在 12:22 检查。0.1.0 枚举两个事件，0.2.0 只生成 12:21 的那一封。已经排队后撤销原时段，发送器会保留数字信件。
3. 在「写一张纸条」里输入「进度：外壳 30%、程序 70%」。0.2.0 本地直接排成两条进度，改成「进度：外壳尚未评估」会原样保留文字。

## 可选的 Codex 通知

在运行 Codex CLI 的同一台电脑保持 MeowBot 服务开启。要启用时，在自己的 Codex config.toml 顶层设置 notify。两条路径请改为本机实际绝对路径。已有 notify 时须先决定保留哪个通知处理程序。

```toml
notify = ['C:\Dearbit\MeowBot\.venv\Scripts\python.exe', 'C:\Dearbit\MeowBot\tools\codex_notify.py']
```

要把最后回复的节选也带到信匣，可在数组末尾增加 '--include-summary'。如果 MeowBot 使用自定义端口，在数组末尾加 '--port', '8766'。服务关闭时适配器返回失败，这一版没有为外部工具额外建立离线投递队列。
