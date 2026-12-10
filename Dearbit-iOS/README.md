## v0.4 语音与纸面编辑

在已配对的「陪伴」页点输入框旁的麦克风，或进入完整对话多选消息。纸面编辑器可使用本地示例、手输或系统听写；首次录音时由 iOS 申请语音和麦克风权限。在 384 点宽纸面定稿后可保存或发往工位。信匣详情可以查看整理来源。工位和 Bridge 请一起升级至本包版本。

# Dearbit · iOS 原生接入版

目标平台为 iOS 16 及以上。建议用 Xcode 16 或更新版本打开。这个包由可嵌入的 SwiftUI 模块、最小联调 App 和 MeowBot 0.2.0 手机网关组成。现有猫咪素材按五种毛色和四种动作随包提供。

## 在 Mac 上先看 App

1. 完整解压，保留 App 和 Sources 等目录的相对位置。在 Xcode 打开 **App/Dearbit.xcodeproj**，选择 **Dearbit** scheme 和一个 iPhone Simulator，点 Run。
2. 首页轻点猫咪看抬爪，长按可伸懒腰或打盹。在「设置 → 名字与相处方式」切换猫咪品种。打开信匣查看程序曾实际生成的 384 像素小票。
3. 首次启动有「样本模式」标记，样本中的纸条、回复来自 MeowBot 的本地输出，样本外形设置保留至当次运行结束。进行自由对话、查看自己此前的信、设置主动时段和发起打印都需要配对自己的工位。
4. 在自己的手机上试运行，选择自己的签名 Team 并将联调 target 的 bundle identifier 改成团队可用的标识，再从 Xcode 运行。正式 App 沿用该 App 自己的包名、签名和导航。

## 安装纸条小组件（iOS 16+）

1. 完整解压，在 Mac 用 Xcode 16 或更新版本打开 App/Dearbit.xcodeproj。选择项目及两个 target 的同一个开发团队。在项目级 Build Settings 中将 DEARBIT_APP_ID 和 DEARBIT_APP_GROUP 改为团队注册的标识。后者以 group. 开头。
2. 在 Dearbit 和 DearbitPaper 两个 target 的 Signing & Capabilities 中选中同一个 App Group，并核对扩展的 Bundle ID 以宿主 Bundle ID 加 .paper 结尾。运行 Dearbit scheme，扩展会随主 App 嵌入。
3. 打开 App 并配对电脑工位，写下纸条，或在信匣中给旧信置顶。然后在主屏幕编辑模式添加「纸念 · 桌边纸条」，可选小号或中号。在锁屏自定义界面的时间下方可添加矩形纸条。轻点小组件会打开原信。样本信件不进入个人小组件。
4. 置顶优先，没有置顶时显示最新。App 配对并在前台同步时，向 App Group 原子写入一封纸条的标题、短摘录和原图，随后请求 WidgetKit 刷新。更新时机由系统调度。关闭 App 后展示上次同步内容，解除配对时清除快照。锁屏正文随系统的敏感内容显示设置变化。
5. 只有位图的旧信支持按标题查找，可以收藏和置顶。新版在生成便笺时同步保存可检索正文。

## 这一版可以试的交互

- 在陪伴页轻点猫咪，或者点姿态文字旁的菜单选动作。开启系统的「减弱动态效果」可关闭自定义动效。样本模式可以直接摸猫、拆信、分享原图。
- 配对后点信封，用同一个输入栏写便笺。请求进行中显示写信状态。成功后点「拆开新信」可读到本次请求返回的那一封，也可以在信匣里找到，请求失败时草稿会保留。
- 信匣支持按标题、正文、清单项目及进度值搜索。详情可以收藏多封信、置顶一封。驱动回执会归为「已送出」。详情底部可主动补印。只有发送结果不明才提示检查实物。
- 在「设置 → 名字与相处方式」切换毛色并查看预览。配对后可用时间选择器分别添加、修改和移除聊天或递纸时刻。保存在工位时区，重启后继续有效。
- 实时功能继续使用手机网关，电脑通过蓝牙打印；ESP32 是可选的实体按键。本版未加入 iPhone 直连 X18 的蓝牙传输。
- 设计参考包括 [Huashu Design](https://github.com/alchaincyf/huashu-design)、[Bears Gratitude](https://developer.apple.com/design/awards/2024/)、[Apple 手记](https://support.apple.com/en-gb/guide/iphone/iph9824e83ce/ios)、[Apple 动效规范](https://developer.apple.com/design/human-interface-guidelines/motion)、[SwiftUI Pro](https://github.com/twostraws/SwiftUI-Agent-Skill) 和 [Mobile iOS Design](https://github.com/wshobson/agents/tree/main/plugins/ui-design/skills/mobile-ios-design)。

在 Xcode 的 DesignPreviews.swift 打开 Canvas，可查看独立样本的陪伴页、深色信匣和大字号设置。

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

1. 在 Windows 机器上启动本仓库随 v0.4 提供的 MeowBot 工位，默认地址 127.0.0.1:8765。保留原来的数据库、模型和设备配置。模型密钥仍由电脑管理。要让实体按键和主动来信工作，保持电脑和工位服务运行。
2. 开第二个终端，在仓库根目录执行下面的命令。原有 MeowBot 环境已安装所需依赖。手机网关单独在 127.0.0.1:8766 监听。每次启动在终端显示新口令。
   
   ```powershell
   .\MeowBot\.venv\Scripts\python.exe .\Dearbit-iOS\Bridge\mobile_bridge.py
   ```
3. 让 iPhone 通过一个系统信任的私有 HTTPS 地址访问网关。已有团队内网 HTTPS 反向代理的，可把该地址转到网关所在机器的 127.0.0.1:8766。另一种内部联调方法是两台设备加入同一个 Tailscale 私有网络，在工位另开终端运行 **tailscale serve http://127.0.0.1:8766**，按其提示启用私网 HTTPS 并记下终端给出的 https 地址。只使用 Serve。关闭前台 Serve 即结束此次转发。参考 [Tailscale Serve](https://tailscale.com/kb/1242/tailscale-serve)。
4. iPhone 在「设置 → 配对工位」填 HTTPS 地址和本次口令。连接成功才能发实时消息。电脑关闭网关后原口令失效。口令与地址存在 iOS 钥匙串，解除配对会移除它们。同一台 Mac 同时运行工位与网关时，iOS 模拟器也可直接连接 http://127.0.0.1:8766。iPhone 的 127.0.0.1 指手机自身。
5. 先发送「记住：我喜欢短笺」。再点首页输入框左侧信封，以便笺模式发送「进度：外壳 30%、程序 70%」。去信匣核对原图，点「交给打印机」。驱动接收与亲眼看到出纸是两个状态。按 Windows 所连 ESP32 的 BOOT 后，新的真实信件会在 App 前台刷新时出现。

## 当前交付边界

- 主要 UI 和交互使用 SwiftUI、UIKit 图像解码及系统输入控件。配对后读取同一 MeowBot 实例的数据，用户事实、近期对话、数字信件和出纸队列都由现有后端管理。
- 手机目前读取记忆/待提醒、通过聊天增删或更正记忆、处理模型提出的建议、预览与提交打印、确认实物，并能调整相处设置。邮件导入、日历导出和设备绑定仍在原工位端。手机挂起后，桌面的调度保持运行，手机重新进入前台时刷新。此包未接入 APNs 推送。
- 手机网关实现经过 Python 接口集成测试，覆盖配对校验、记忆、幂等写信、图像读取、打印入队、状态核对、设置持久化和工位离线。打包时核对 Xcode 工程引用、配置、共享 scheme、图片和 Swift 测试夹具。本次环境没有 Xcode、iOS SDK 或连接的 iPhone，Swift 编译、签名、手机配对和实体出纸均需在开发设备验收。
- Swift Package 内含 5 项 XCTest，可在 Xcode 打开 Package.swift 后选择包的测试 scheme 和 iOS 模拟器运行。包中的 App 工程用于团队联调，合并到原有 iOS target 仍需取得该 target 的源码。
