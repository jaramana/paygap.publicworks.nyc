import PDFKit
// Usage: pdftext out_dir file.pdf ...  Writes one .txt per PDF, pages separated by form feeds.
let out = CommandLine.arguments[1]
for path in CommandLine.arguments.dropFirst(2) {
    guard let doc = PDFDocument(url: URL(fileURLWithPath: path)) else { print("FAIL \(path)"); continue }
    var parts: [String] = []
    parts.reserveCapacity(doc.pageCount)
    for i in 0..<doc.pageCount { parts.append(doc.page(at: i)?.string ?? "") }
    let name = ((path as NSString).lastPathComponent as NSString).deletingPathExtension + ".txt"
    try! parts.joined(separator: "\u{0C}").write(toFile: out + "/" + name, atomically: true, encoding: .utf8)
    print("ok \(name) \(doc.pageCount)")
}
