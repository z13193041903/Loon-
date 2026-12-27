// 作者：KEMO
import SwiftUI
@main struct APIWalletApp: App {
 @StateObject var store=Store()
 @AppStorage("appearance") var appearance="system"
 var body: some Scene { WindowGroup { ContentView().environmentObject(store).preferredColorScheme(appearance=="dark" ? .dark : appearance=="light" ? .light : nil) } }
}
