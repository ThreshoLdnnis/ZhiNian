# Dearbit · iOS 原生接入版

目标平台为 iOS 16 及以上。建议用 Xcode 16 或更新版本打开。这个包由可嵌入的 SwiftUI 模块、最小联调 App 和 MeowBot 0.2.0 手机网关组成。现有猫咪素材按五种毛色和四种动作随包提供。

## 在 Mac 上先看 App

1. 完整解压，保留 App 和 Sources 等目录的相对位置。在 Xcode 打开 **App/Dearbit.xcodeproj**，选择 **Dearbit** scheme 和一个 iPhone Simulator，点 Run。
2. 首页轻点猫咪看抬爪，长按可伸懒腰或打盹。在「设置 → 名字与相处方式」切换猫咪品种。打开信匣查看程序曾实际生成的 384 像素小票。
3. 首次启动有「样本模式」标记，样本中的纸条、回复来自 MeowBot 的本地输出，样本外形设置保留至当次运行结束。进行自由对话、查看自己此前的信、设置主动时段和发起打印都需要配对自己的工位。
4. 在自己的手机上试运行，选择自己的签名 Team 并将联调 target 的 bundle identifier 改成团队可用的标识，再从 Xcode 运行。正式 App 沿用该 App 自己的包名、签名和导航。

## 把模块放回正在开发的 App

在原生工程选 Add Package Dependencies → Add Local，选择含此 Package.swift 的文件夹，给 App target 添加 **DearbitKit**。已有标签栏的项目直接嵌入下列页面。每个页面共用同一个 DearbitSession，在宿主原有的 NavigationStack 中呈现。保留原有的登录页、标签、路由和应用身份。如果是 UIKit 宿主，可用 UIHostingController 包裹同一个 SwiftUI 视图。已有 Capacitor 宿主时，可由 Swift 插件以 UIHostingController 呈现模块，插件注册需要原工程的版本和现有路由。

```swift
import DearbitKit
import SwiftUI

@MainActor struct CompanionArea: View {
    var body: some View { DearbitTabs() }
}
```

若只接单页，构建入口为 DearbitHome(session:)、DearbitInbox(session:)、DearbitSettings(session:)。宿主持有一个 @StateObject var session = DearbitSession()。前台进入时以及需要刷新时 await session.refresh()。直接嵌入三个页面时，宿主可使用 session.feedbackMessage 和 session.clearFeedback() 呈现错误。完整窗口、前台轮询和提示处理可参考 Sources/DearbitKit/Views.swift 中的 DearbitTabs。

## 接上真实工位

1. 在已连接 ESP32 和 X18 的 Windows 机器上启动已有 MeowBot v0.2.0，默认地址 127.0.0.1:8765。保留原来的数据库、模型和设备配置。模型密钥仍由电脑管理。要让实体按键和主动来信工作，保持电脑和工位服务运行。
2. 将 Bridge/mobile_bridge.py 放在 Windows 的 MeowBot 目录，开第二个终端，在该目录执行下面的命令。原有 MeowBot 环境已安装所需依赖。手机网关单独在 127.0.0.1:8766 监听。每次启动在终端显示新口令。
   
   ```powershell
   .\.venv\Scripts\python.exe .\mobile_bridge.py
   ```
3. 让 iPhone 通过一个系统信任的私有 HTTPS 地址访问网关。已有团队内网 HTTPS 反向代理的，可把该地址转到网关所在机器的 127.0.0.1:8766。另一种内部联调方法是两台设备加入同一个 Tailscale 私有网络，在工位另开终端运行 **tailscale serve http://127.0.0.1:8766**，按其提示启用私网 HTTPS 并记下终端给出的 https 地址。只使用 Serve。关闭前台 Serve 即结束此次转发。参考 [Tailscale Serve](https://tailscale.com/kb/1242/tailscale-serve)。
4. iPhone 在「设置 → 配对工位」填 HTTPS 地址和本次口令。连接成功才能发实时消息。电脑关闭网关后原口令失效。口令与地址存在 iOS 钥匙串，解除配对会移除它们。同一台 Mac 同时运行工位与网关时，iOS 模拟器也可直接连接 http://127.0.0.1:8766。iPhone 的 127.0.0.1 指手机自身。
5. 先发送「记住：我喜欢短笺」。再点首页输入框左侧信封，以便笺模式发送「进度：外壳 30%、程序 70%」。去信匣核对原图，点「交给打印机」。驱动接收与亲眼看到出纸是两个状态。按 Windows 所连 ESP32 的 BOOT 后，新的真实信件会在 App 前台刷新时出现。

## 当前交付边界

- 主要 UI 和交互使用 SwiftUI、UIKit 图像解码及系统输入控件。配对后读取同一 MeowBot 实例的数据，用户事实、近期对话、数字信件和出纸队列都由现有后端管理。
- 手机目前读取记忆/待提醒、通过聊天增删或更正记忆、处理模型提出的建议、预览与提交打印、确认实物，并能调整相处设置。邮件导入、日历导出和设备绑定仍在原工位端。手机挂起后，桌面的调度保持运行，手机重新进入前台时刷新。此包未接入 APNs 推送。
- 手机网关实现经过 Python 接口集成测试，覆盖配对校验、记忆、幂等写信、图像读取、打印入队、状态核对、设置持久化和工位离线。打包时核对 Xcode 工程引用、配置、共享 scheme、图片和 Swift 测试夹具。本次环境没有 Xcode、iOS SDK 或连接的 iPhone，Swift 编译、签名、手机配对和实体出纸均需在开发设备验收。
- Swift Package 内含 3 项 XCTest，可在 Xcode 打开 Package.swift 后选择包的测试 scheme 和 iOS 模拟器运行。包中的 App 工程用于团队联调，合并到原有 iOS target 仍需取得该 target 的源码。
