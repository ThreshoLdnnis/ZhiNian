# 纸念 · Dearbit

一只会给你写纸条的 AI 桌宠。你可以在 iPhone 上跟你的Pet(这里demo版默认为鱼鱼)聊几句，让它记住一件小事，也可以把刚说过的话整理成一张能贴在工位上的热敏纸条。

<p align="center">
  <img src="ui/assets/cats/cow-paw.png" width="160" alt="抬爪回应的奶牛猫鱼鱼">
  &nbsp;&nbsp;
  <img src="Dearbit-iOS/Sources/DearbitKit/SampleReceipt.png" width="190" alt="一张 384 像素宽的进度手记">
</p>

**当前版本为 v0.4。** 这版把语音成笺和纸面编辑接入了 MeowBot、iOS 信匣和原有打印队列。

## 一分钟体验

[下载免登录的单文件预览](https://github.com/ThreshoLdnnis/ZhiNian/raw/refs/heads/main/prototypes/Dearbit-v0.4-Preview.html)，用浏览器打开。猫咪图片已包含在文件里，体验示例无需 API 密钥、麦克风或打印机。

1. 在「陪伴」页点麦克风，选「吐槽夹带进度汇报」，再点「整理成便笺」。鱼鱼会把说话人改口后的外壳进度记为 **45%**。
2. 在纸面把外壳调为 **50%**，改一下标题，切换到清单，点「先存信匣」。
3. 在信匣搜索「外壳 50%」。打开这封信，可以看改后的黑白小票，也能展开整理前的原话。

浏览器随身版把个人内容保存在当前浏览器。要体验发送成功或中断后的界面，可以在「设置 → 实验室与演示」进入独立的模拟打印场景。

## 用自己的鱼鱼

| 入口 | 适合做什么 | 怎么启动 |
| --- | --- | --- |
| iOS App | 在手机上摸猫、聊天、口述，选一条或多条聊天记录写便笺。信匣支持搜索、收藏、置顶，桌面或锁屏小组件显示置顶或最新来信 | 在 Mac 用 Xcode 打开 [Dearbit.xcodeproj](Dearbit-iOS/App/Dearbit.xcodeproj)，选择 Dearbit scheme。首次可看样本，连接个人工位后使用实时功能。[iOS 配对与小组件](Dearbit-iOS/README.md) |
| MeowBot 工位 | 运行人格、记忆、定时来信和提醒，保存信件、生成 384 像素宽的黑白 PNG，管理打印队列 | 安装 Python 3.12。Windows 双击 [Start-Dearbit.cmd](Start-Dearbit.cmd)，macOS 运行 [Start-Dearbit.command](Start-Dearbit.command)。启动后打开 [本机工位](http://127.0.0.1:8765/desk/)。[工位说明](MeowBot/README.md) |
| X18 实体打印机 | 把定稿的便笺送到桌上。驱动返回成功后显示「已送出」，发送中断时提示核对实物，避免重印 | 在 Windows 上准备兼容的 TiMini Print Community 命令行驱动，再运行 [设备配置](MeowBot/Setup-Device.cmd) 绑定自己的打印机。ESP32 实体按钮可选。 |

### 写便笺和打印

在纸面上可改标题和正文、增删清单条目、调整进度或切换两栏。「先存信匣」只保存电子原件。「交给打印机」才会把这张草稿发进队列。主动聊天和定时递纸分别设定，并可设置安静时段和用纸上限。

当前实体链路由 **iOS App → 配对网关 → Windows 工位 → 蓝牙 X18** 完成。iPhone 直连 X18 属于后续硬件适配范围。工位运行时负责定时调度，App 在回到前台后同步。小组件优先显示置顶信件，没有置顶时显示最新来信。

### 接入 DeepSeek

规则模式可以体验基础记忆、提醒和排版。开放式聊天或模型重新排版，需要在工位的「设置 → 实验室与演示 → 连接 DeepSeek」填写自己的密钥和账户可用的模型名，也可以在启动前设置 `DEEPSEEK_API_KEY` 和 `MEOWBOT_MODEL`。密钥由工位进程持有。编辑器中点「用工位模型重新整理原话」时，会将所选文字和少量相关排版偏好发给模型，返回的草稿仍可修改。

## 仓库入口

| 路径 | 内容 |
| --- | --- |
| [Dearbit-iOS/](Dearbit-iOS/) | SwiftUI App、WidgetKit 扩展、手机网关与 Xcode 工程。听写使用 iOS 系统接口，纸面编辑面板随 App 打包。 |
| [MeowBot/](MeowBot/) | Python 工位、SQLite 记忆与信匣、模型适配、位图渲染和打印驱动。 |
| [ui/](ui/) | 陪伴、信匣、设置及编辑器共用的前端源码。包含五种猫咪外观、四种姿态和[语音成笺规范](ui/skills/voice-to-note/SKILL.md)。 |
| [tools/build_previews.py](tools/build_previews.py) | 修改界面后，运行 `python tools/build_previews.py --portable prototypes/Dearbit-v0.4-Preview.html` 同时更新 iOS 编辑器和单文件预览。 |
| [prototypes/](prototypes/) | v0.4 单文件预览及早期 Studio 原型。 |

## 验证范围

本版通过 66 项 MeowBot 测试和 4 项手机网关测试。前端另有中文口述改口、跨消息进度更新、单位保真和纸面容量检查。网关测试使用模拟设备。iPhone 真机听写、Xcode 签名构建、个人 DeepSeek 密钥调用和 X18 实物出纸仍需在目标设备验收。

在仓库根目录安装 Python 依赖后，可以复跑工位和前端检查。前端检查需要 Node.js。

```sh
python -m pip install -r MeowBot/requirements.txt
python -m unittest discover -s MeowBot/tests -t MeowBot
node ui/tests/voice-contract.cjs
```

网关测试在 `Dearbit-iOS/Bridge` 目录运行。令 `PYTHONPATH` 指向仓库中的 `MeowBot` 目录，然后执行 `python -m unittest -v test_mobile_bridge`。
