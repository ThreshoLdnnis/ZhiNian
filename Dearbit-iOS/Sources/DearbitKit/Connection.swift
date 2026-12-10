import Foundation
import Security

struct StationError: LocalizedError {
    var message: String
    var errorDescription: String? { message }
    init(_ message: String) { self.message = message }
}

struct Pairing: Codable, Equatable {
    var url: URL
    var token: String

    init(address: String, token: String) throws {
        let trimmed = address.trimmingCharacters(in: .whitespacesAndNewlines)
        let secret = token.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let u = URLComponents(string: trimmed), let host = u.host, !host.isEmpty,
              u.user == nil, u.password == nil, u.query == nil, u.fragment == nil,
              u.path == "/" || u.path.isEmpty, let url = u.url else {
            throw StationError("请填写工位 HTTPS 地址，地址只需包含主机和端口。")
        }
        var allowed = u.scheme?.lowercased() == "https"
        #if targetEnvironment(simulator)
        if u.scheme == "http" && ["localhost","127.0.0.1"].contains(host) { allowed = true }
        #endif
        guard allowed, (32...128).contains(secret.count) else {
            throw StationError("请核对 HTTPS 地址和电脑显示的配对口令。")
        }
        self.url = url
        self.token = secret
    }
}

enum Credentials {
    static var query: [String: Any] {
        [kSecClass as String:kSecClassGenericPassword,
         kSecAttrService as String:(Bundle.main.bundleIdentifier ?? "dearbit") + ".mobile-station",
         kSecAttrAccount as String:"paired-station"]
    }
    static func load() -> Pairing? {
        var q = query
        q[kSecReturnData as String] = true
        var item: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &item) == errSecSuccess, let raw = item as? Data else { return nil }
        return try? JSONDecoder().decode(Pairing.self, from: raw)
    }
    static func save(_ value: Pairing) throws {
        let raw = try JSONEncoder().encode(value)
        var status = SecItemUpdate(query as CFDictionary, [kSecValueData as String:raw] as CFDictionary)
        if status == errSecItemNotFound {
            var q = query
            q[kSecValueData as String] = raw
            q[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            status = SecItemAdd(q as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw StationError("配对信息未能存入钥匙串。") }
    }
    static func clear() throws {
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw StationError("未能移除配对信息。") }
    }
}

final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

enum StationAPI {
    private static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.httpShouldSetCookies = false
        return URLSession(configuration: config, delegate: NoRedirect(), delegateQueue: nil)
    }()
    static func call(_ connection: Pairing, _ path: String, method: String = "GET", body: Data? = nil) async throws -> Data {
        let url = connection.url.appendingPathComponent("api").appendingPathComponent(path)
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 75)
        req.httpMethod = method
        req.setValue("Bearer " + connection.token, forHTTPHeaderField: "Authorization")
        if let body {
            req.httpBody = body
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let (data, response) = try await session.data(for: req)
        guard let http = response as? HTTPURLResponse else { throw StationError("工位没有返回有效响应。") }
        guard (200..<300).contains(http.statusCode) else {
            let parsed = try? JSONSerialization.jsonObject(with: data) as? [String:Any]
            throw StationError(parsed?["detail"] as? String ?? "工位请求失败（HTTP \(http.statusCode)）。")
        }
        return data
    }
    static func state(_ pairing: Pairing) async throws -> Station {
        let data = try await call(pairing, "state")
        return try JSONDecoder().decode(Station.self, from: data)
    }
}
