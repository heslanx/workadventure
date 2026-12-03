import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const error: DeepPartial<Translation["error"]> = {
    accessLink: {
        title: "njepłaćiwy přistupny link",
        subTitle: "Karta njeje so namakała. Pruwuj prošu swój přistupny link.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRejected: {
        title: "zwiski wotpokazali",
        subTitle: "Njemóžeš do tuteho swěta zastupić. Spytaj pozdźišo hišće raz {error}.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRetry: {
        unableConnect: "Zwisk k serweru je so zhubił. Njemóžeš z druhimi rěčeć.",
        retrying: "Awtomatisce so znowa spytuje. Tuta powěsć zmizny, hdyž serwer wotmołwi.",
    },
    errorDialog: {
        title: "Zmylk 😱",
        hasReportIssuesUrl: "Za dalše informacije móžeš so z administratorami skontaktować abo zmylk podawać pod:",
        noReportIssuesUrl: "Za dalše informacije móžeš so z administratorami swěta skontaktować.",
        messageFAQ: "Móžeš tež do našu FAQ pohladać:",
        reload: "aktualizować",
        close: "začinić",
        summaryClosable:
            "Něšto je so nimokuli stało a štož sy požadał, njeje so dokónčiło. Začiń tute zdźělenje a spytaj hišće raz. Jeli so to dale stawa, začitaj stronu znowa.",
        summaryBlocking:
            "Něšto je so nimokuli stało a tuta strona njemóže dale dźěłać. Začitaj stronu znowa, zo by pokročował.",
    },
    errorScreen: {
        genericTitle: "Njemóžachmy tutón swět wočinić.",
        genericNextStep:
            "Začitaj stronu znowa, zo by hišće raz spytał. Jeli so to dale stawa, skontaktuj swojeho administratora.",
        networkTitle: "Njemóžachmy serwer docpěć.",
        networkNextStep: "Přepruwuj swój internetny zwisk a začitaj potom stronu znowa.",
        reload: "Stronu znowa začitać",
        showDetails: "Podrobnosće pokazać",
        code: "Kod zmylka {code}",
        updateTitle: "Nowa wersija je k dispoziciji.",
        updateNextStep:
            "Dźěl tuteje strony njeje so začitał, dokelž je so aktualizował. Začitaj stronu znowa, zo by pokročował.",
        copyDetails: "Podrobnosće kopěrować",
        detailsCopied: "Podrobnosće su so kopěrowali",
        copyFailed: "Kopěrowanje njeje so poradźiło. Wubjerń tekst a kopěruj jón sam.",
    },
};

export default error;
