import type { DeepPartial } from "../DeepPartial";
import type { Translation } from "../i18n-types";

const error: DeepPartial<Translation["error"]> = {
    accessLink: {
        title: "Link za pśistup njejo płaśecy",
        subTitle: "Kórta njejo se namakała. Pśespytuj link za pśistup.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRejected: {
        title: "Zwězanje njejo zwólone",
        subTitle: "Ty njamóžoš do togo swěta stupiś. Wopytaj pózdźej hyšći raz {error}.",
        details: "If you need more information, please contact your workspace administrator.",
    },
    connectionRetry: {
        unableConnect: "Zwězanje k serweru jo se zgubiło. Njemóžoš z drugimi rěcaś.",
        retrying: "Awtomatiski se znowego wopytujo. Toś ta powěsć zgubijo se, gaž serwer wótegrono.",
    },
    errorDialog: {
        title: "Zmólka 😱",
        hasReportIssuesUrl:
            "Dla dalšnych informacijow móžoš se z administratorami kontaktěrowaś abo zmólku powdawaś pod:",
        noReportIssuesUrl: "Dla dalšnych informacijow wobroś se na administratory swěta.",
        messageFAQ: "Móžoš teke do našu FAQ poglědaś:",
        reload: "Aktualizowaś",
        close: "Zacyniś",
        summaryClosable:
            "Něco jo šło wopak a což sy pominał, njejo se dokóńcyło. Zacyń toś to powěsć a wopytaj hyšći raz. Jolic se to dalej stawa, zacytaj bok znowego.",
        summaryBlocking: "Něco jo šło wopak a toś ten bok njamóžo dalej źěłaś. Zacytaj bok znowego, aby pókšacował.",
    },
    errorScreen: {
        genericTitle: "Njejsmy mógli toś ten swět wócyniś.",
        genericNextStep:
            "Zacytaj bok znowego, aby hyšći raz wopytał. Jolic se to dalej stawa, skontaktěruj swójogo administratora.",
        networkTitle: "Njejsmy mógli serwer dośěgnuś.",
        networkNextStep: "Pśeglěduj swój internetny zwisk a zacytaj pótom bok znowego.",
        reload: "Bok znowego zacytaś",
        showDetails: "Drobnostki pokazaś",
        code: "Kod zmólki {code}",
        updateTitle: "Nowa wersija jo k dispoziciji.",
        updateNextStep:
            "Źěl toś togo boka njejo se zacytał, dokulaž jo se aktualizěrował. Zacytaj bok znowego, aby pókšacował.",
        copyDetails: "Drobnostki kopěrowaś",
        detailsCopied: "Drobnostki su se kopěrowali",
        copyFailed: "Kopěrowanje njejo se raźiło. Wubjeŕ tekst a kopěruj jen sam.",
    },
};

export default error;
