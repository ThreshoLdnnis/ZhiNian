#if DEBUG
import SwiftUI

@MainActor struct DearbitDesignPreviews: PreviewProvider {
    static var previews: some View {
        Group {
            NavigationStack { DearbitHome(session: DearbitSession(previewState: .sample)) }
                .previewDisplayName("陪伴 · 样本")
            NavigationStack { DearbitInbox(session: DearbitSession(previewState: .sample)) }
                .preferredColorScheme(.dark)
                .previewDisplayName("信匣 · 深色")
            NavigationStack { DearbitSettings(session: DearbitSession(previewState: .sample)) }
                .environment(\.dynamicTypeSize, .accessibility1)
                .previewDisplayName("设置 · 大字号")
        }
    }
}
#endif
