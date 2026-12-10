# ZhiNian · 纸念

**Dearbit** 是一只会给人写纸条的 AI 桌宠。在 iPhone 上摸摸鱼鱼、和它聊天，或按下桌面的实体按钮，它就能把一段对话、一张清单或一份进度手记排成热敏纸小票。

## 从哪里开始

| 模块 | 入口 |
| --- | --- |
| iOS App | 用 Xcode 打开 [Dearbit.xcodeproj](Dearbit-iOS/App/Dearbit.xcodeproj)。初次运行可以切换猫咪品种和动作、在信匣查看样本小票。[iOS 联调说明](Dearbit-iOS/README.md) |
| MeowBot 工位服务 | Windows 安装 Python 3.12，然后运行 [Start-MeowBot.cmd](MeowBot/Start-MeowBot.cmd)。支持人格设置、可修改的长期记忆、定时来信、提醒和 384 像素黑白小票。[工位与打印机配置](MeowBot/README.md) |
| 手机连接 | [手机网关](Dearbit-iOS/Bridge/mobile_bridge.py) 将已配对的 iPhone 接到同一台工位，使手机和实体按钮共用信匣、记忆与打印队列。 |
| 设计与交互样本 | [早期 Studio 原型](prototypes/Dearbit_Studio.html) 和 [MeowBot 离线运行回放](MeowBot/Preview.html) 可下载后在浏览器打开。 |

## 原型硬件

ESP32-C3-Zero-M 通过 USB 串口通知 Windows；MeowBot 生成小票，再经 TiMini Print 与蓝牙将位图发给 X18。手机上的实时聊天、工位主动来信和实体打印需要工位服务运行。驱动接收和用户确认出纸分别记录。

## 验证范围

MeowBot v0.2.0 的后端回归测试与手机网关集成测试可在 Python 环境运行。网关测试使用模拟打印设备。iOS 工程提供 SwiftUI 源码、Xcode 联调入口和 XCTest。原生编译、签名、真机配对及实际走纸仍需在目标设备验证。详见 [工程验收记录](MeowBot/VERIFICATION.md)。
