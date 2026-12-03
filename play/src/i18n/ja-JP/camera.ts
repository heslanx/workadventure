import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const camera: DeepPartial<Translation["camera"]> = {
    editCam: "カメラを編集",
    editSpeaker: "オーディオ出力を編集",
    active: "アクティブ",
    disabled: "無効",
    notRecommended: "推奨されません",
    enable: {
        title: "カメラとマイクを有効にしてください",
        join: "Enter the office",
        start: "オーディオおよびビデオデバイスの設定ページへようこそ！オンライン体験を向上させるためのツールをここで見つけることができます。潜在的な問題を解決するために、設定を好みに合わせて調整してください。ハードウェアが正しく接続され、最新の状態であることを確認してください。最適な構成を見つけるために、さまざまな構成を探索してテストしてください。",
    },
    help: {
        title: "カメラとマイクへのアクセスが必要です",
        cameraTitle: "カメラへのアクセスが必要です",
        microphoneTitle: "マイクへのアクセスが必要です",
        cameraPermissionDenied: "カメラの権限が拒否されました",
        microphonePermissionDenied: "マイクの権限が拒否されました",
        cameraMicrophonePermissionDenied: "カメラとマイクの権限が拒否されました",
        content: "ブラウザからカメラとマイクへのアクセスを許可する必要があります。",
        cameraContent: "ブラウザからカメラへのアクセスを許可する必要があります。",
        microphoneContent: "ブラウザからマイクへのアクセスを許可する必要があります。",
        firefoxContent:
            "今後 Firefox からの問い合わせを受けたくない場合は「今後も同様に処理する」にチェックを付けてください。",
        allow: "ウェブカメラを許可",
        allowMicrophone: "マイクを許可",
        allowCameraMicrophone: "ウェブカメラとマイクを許可",
        continue: "カメラなしで続ける",
        continueWithoutMicrophone: "マイクなしで続ける",
        continueCameraMicrophone: "ウェブカメラとマイクなしで続ける",
        blockedCamera: "ブラウザがこのサイトのカメラをブロックしました。他の人からあなたが見えません。",
        blockedMicrophone: "ブラウザがこのサイトのマイクをブロックしました。他の人にあなたの声が聞こえません。",
        systemBlockedCamera:
            "お使いのコンピューターがブラウザによるカメラの使用を許可していません。他の人からあなたが見えません。",
        systemBlockedMicrophone:
            "お使いのコンピューターがブラウザによるマイクの使用を許可していません。他の人にあなたの声が聞こえません。",
        insecureContext:
            "このページは安全な接続なし（HTTPS なし）で開かれたため、ブラウザはカメラとマイクを許可しません。",
        wontAskAgain: "ブラウザは一度ブロックされると再度確認しません。サイトの設定でアクセスを許可してください。",
        steps: {
            chrome: "アドレスの左にあるアイコン（鍵またはサイトのコントロール）をクリックします。カメラとマイクで「許可」を選びます。その後、ページを再読み込みしてください。",
            edge: "アドレスの左にある鍵をクリックし、サイトのアクセス許可を開きます。カメラとマイクで「許可」を選びます。その後、ページを再読み込みしてください。",
            firefox:
                "アドレスの左にあるカメラのアイコンをクリックし、カメラとマイクのブロックを解除します（それぞれの横の X）。その後、ページを再読み込みし、Firefox が確認したら「許可」を選んでください。",
            safari: "Safari メニューで「このWebサイトの設定」を開きます（iPhone では aA をタップして「Webサイトの設定」）。カメラとマイクで「許可」を選びます。その後、ページを再読み込みしてください。",
            other: "ブラウザのサイト設定を開き（通常はアドレスの左のアイコン）、カメラとマイクを許可して、ページを再読み込みしてください。",
            system: "コンピューターのプライバシー設定を開き、ブラウザにカメラとマイクの使用を許可して、ページを再読み込みしてください。",
            https: "https で始まるアドレスからオフィスを開いてください。",
        },
        screen: {
            firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
            chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
        },
        tooltip: {
            permissionDeniedTitle: "カメラへのアクセスがブロックされています",
            permissionDeniedDesc:
                "ブラウザがこのサイトのカメラへのアクセスを拒否しました。アドレスバー（鍵またはカメラアイコン）またはサイトの設定から許可してください。下の図はお使いのブラウザに対応しています。",
            noDeviceTitle: "使用できるカメラがありません",
            noDeviceDesc:
                "ブラウザが使用できるカメラを検出できません。別のブラウザを試すか、カメラの接続を確認するか、パソコンの設定（プライバシー、デバイス）を確認するか、ハードウェアに問題がなければパソコンを再起動してください。",
            deviceInUseTitle: "カメラは使用中です",
            deviceInUseDesc:
                "別のアプリケーションがカメラを使用しています。そのアプリケーションを閉じてから、もう一度お試しください。",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/en-US-firefox.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
        microphoneTooltip: {
            permissionDeniedTitle: "マイクへのアクセスがブロックされています",
            permissionDeniedDesc:
                "ブラウザがこのサイトのマイクへのアクセスを拒否しました。アドレスバー（鍵またはマイクアイコン）またはサイトの設定から許可してください。下の図はお使いのブラウザに対応しています。",
            noDeviceTitle: "使用できるマイクがありません",
            noDeviceDesc:
                "ブラウザが使用できるマイクを検出できません。別のブラウザを試すか、マイクの接続を確認するか、パソコンの設定（プライバシー、デバイス）を確認するか、ハードウェアに問題がなければパソコンを再起動してください。",
            deviceInUseTitle: "マイクは使用中です",
            deviceInUseDesc:
                "別のアプリケーションがマイクを使用しています。そのアプリケーションを閉じてから、もう一度お試しください。",
            permissionMedia: {
                firefox: "/resources/help-setting-camera-permission/en-US-firefox.png",
                chrome: "/resources/help-setting-camera-permission/en-US-firefox.png",
                safari: "/resources/help-setting-camera-permission/en-US-firefox.png",
                android: "/resources/help-setting-camera-permission/en-US-firefox.png",
                default: "/resources/help-setting-camera-permission/en-US-firefox.png",
            },
        },
    },
    webrtc: {
        title: "ビデオ中継サーバー接続エラー",
        titlePending: "ビデオ中継サーバー接続保留",
        error: "TURN サーバーにアクセスできません",
        content: "ビデオ中継サーバーにアクセスできません。他のユーザーと通信できない可能性があります。",
        solutionVpn: "<strong>VPN 経由で接続している</strong>場合は、VPN を切断してページを更新してください。",
        solutionVpnNotAskAgain: "わかりました。もう警告しないでください 🫡",
        solutionHotspot:
            "企業ネットワークなど制限されたネットワークを使用している場合は、ネットワークを切り替えてみてください。例えば、携帯電話で Wi-Fi ホットスポットを作成して、携帯電話経由で接続してください。",
        solutionNetworkAdmin:
            "あなたが<strong>ネットワーク管理者</strong>であれば、「ネットワーク準備」ガイドを確認してください。",
        preparingYouNetworkGuide: '"ネットワーク準備"ガイド',
        refresh: "更新",
        continue: "続ける",
        newDeviceDetected: "新しいデバイスが検出されました {device} 🎉 切り替えますか？ [スペース] 無視 [Esc]",
    },
    my: {
        silentZone: "サイレントゾーン",
        silentZoneDesc:
            "あなたはサイレントゾーンにいます。ここでは誰もあなたと話すことができず、マイクとカメラはオフになっています。",
        nameTag: "あなた",
        loading: "カメラを読み込んでいます...",
        cameraOff: "Camera is off",
        cameraWaiting: "Waiting for camera permission…",
        cameraBlocked: "Camera access blocked",
        cameraMissing: "No camera available",
        cameraFailed: "Camera unavailable",
    },
    disable: "カメラをオフにする",
    menu: {
        moreAction: "その他のアクション",
        closeMenu: "メニューを閉じる",
        senPrivateMessage: "プライベートメッセージを送る (近日公開)",
        giveFloor: "発言を許可する",
        revokeFloor: "発言を取り消す",
        muteAudioUser: "音声をミュート",
        askToMuteAudioUser: "音声をミュートするよう依頼",
        muteAudioEveryBody: "全員の音声をミュート",
        muteVideoUser: "ビデオをミュート",
        askToMuteVideoUser: "ビデオをミュートするよう依頼",
        muteVideoEveryBody: "全員のビデオをミュート",
        blockOrReportUser: "ユーザーをブロックまたは報告",
        mutedAudioNotice: "{name}さんのマイクはミュートされています。再びオンにできるのは本人だけです。",
        askedMuteAudioNotice: "{name}さんにマイクのミュートを依頼しました。",
        mutedVideoNotice: "{name}さんのカメラはオフです。再びオンにできるのは本人だけです。",
        askedMuteVideoNotice: "{name}さんにカメラをオフにするよう依頼しました。",
        alreadyMuted: "ミュート済み",
        videoAlreadyOff: "ビデオはすでにオフです",
    },
    startError: {
        camera: "カメラを起動できませんでした。他の人からあなたが見えません。カメラを使用している他のアプリを閉じて、もう一度お試しください。",
        microphone:
            "マイクを起動できませんでした。他の人にあなたの声が聞こえません。マイクを使用している他のアプリを閉じて、もう一度お試しください。",
    },
    state: {
        retry: "Try again",
        camera: {
            chosenOff: "You turned your camera off. Pick a camera to turn it on.",
            waiting: "Your browser is asking to use the camera. Choose Allow in its window.",
            blockedByBrowser:
                "Your browser blocked the camera for this site. Allow it in the site settings and try again.",
            blockedBySystem:
                "Your system blocked the camera for the browser. Allow it in the system privacy settings and try again.",
            missing: "No camera found. Connect one and try again.",
            busy: "Another app is using the camera. Close that app and try again.",
            insecure: "Your browser only allows the camera on secure pages. Open the address with https.",
            failed: "The camera did not start. Others cannot see you. Try again.",
        },
        microphone: {
            chosenOff: "You turned your microphone off. Pick a microphone to turn it on.",
            waiting: "Your browser is asking to use the microphone. Choose Allow in its window.",
            blockedByBrowser:
                "Your browser blocked the microphone for this site. Allow it in the site settings and try again.",
            blockedBySystem:
                "Your system blocked the microphone for the browser. Allow it in the system privacy settings and try again.",
            missing: "No microphone found. Connect one and try again.",
            busy: "Another app is using the microphone. Close that app and try again.",
            insecure: "Your browser only allows the microphone on secure pages. Open the address with https.",
            failed: "The microphone did not start. Others cannot hear you. Try again.",
        },
    },
};

export default camera;
