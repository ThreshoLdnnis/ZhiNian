import SwiftUI
import WidgetKit
import UIKit

struct SlipEntry: TimelineEntry {
    let date: Date
    let slip: WidgetSlip?
}
struct SlipProvider: TimelineProvider {
    func placeholder(in context: Context) -> SlipEntry {
        SlipEntry(date: Date(), slip: WidgetSlip(id: "sample", title: "窗边的薄荷", body: "今天冒了两片新叶。", created: 0, pinned: false))
    }
    func getSnapshot(in context: Context, completion: @escaping (SlipEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : SlipEntry(date: Date(), slip: WidgetSlip.read()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<SlipEntry>) -> Void) {
        completion(Timeline(entries: [SlipEntry(date: Date(), slip: WidgetSlip.read())], policy: .never))
    }
}

struct SlipFace: View {
    @Environment(\.widgetFamily) private var family
    let entry: SlipEntry
    @ViewBuilder private var content: some View {
        let note = entry.slip
        if family == .accessoryRectangular {
            VStack(alignment: .leading, spacing: 1) {
                Label(note?.pinned == true ? "纸念 · 置顶" : "纸念", systemImage: "envelope").font(.caption)
                Text(note?.title ?? "等一封来信").font(.headline).lineLimit(1)
                if let body = note?.body, !body.isEmpty { Text(body).font(.caption).lineLimit(1) }
            }.frame(maxWidth: .infinity, alignment: .leading)
        } else {
            VStack(alignment: .leading, spacing: 5) {
                Label(note?.pinned == true ? "置顶纸条" : "最新纸条", systemImage: note?.pinned == true ? "pin" : "envelope")
                    .font(.caption2).foregroundStyle(.secondary)
                if let data = note?.png, let image = UIImage(data: data) {
                    Image(uiImage: image).resizable().interpolation(.none).scaledToFit()
                        .frame(maxWidth: .infinity, maxHeight: .infinity).accessibilityLabel(note?.title ?? "纸条")
                } else {
                    Text(note?.title ?? "等一封来信").font(.system(.headline, design: .serif)).lineLimit(2)
                    Text(note?.body ?? "打开纸念，写下第一张便笺。").font(.caption).lineLimit(family == .systemSmall ? 3 : 4)
                }
            }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
    var body: some View {
        Group {
            if #available(iOSApplicationExtension 17.0, *) {
                content.containerBackground(.background, for: .widget)
            } else {
                content.padding(family == .accessoryRectangular ? 0 : 12)
            }
        }.privacySensitive().widgetURL(entry.slip?.deepLink)
    }
}

@main struct DearbitPaper: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetSlip.kind, provider: SlipProvider()) { SlipFace(entry: $0) }
            .configurationDisplayName("纸念 · 桌边纸条")
            .description("把置顶或最新的一封信放在手边。")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}
