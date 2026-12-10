// A string is a filter list in EasyList syntax. `domainList` is a file with one bare domain per line.
export type Source = string | { domainList: string };
export type InputType = Record<string, Source[]>;

/**
 * Source: https://easylist.to/
 */
export const getInput = (): InputType => ({
    easylist: [
        "https://easylist.to/easylist/easylist.txt"
    ],
    easyprivacy: [
        "https://easylist.to/easylist/easyprivacy.txt"
    ],
    easylistisrael: [
        "https://raw.githubusercontent.com/easylist/EasyListHebrew/master/EasyListHebrew.txt",
        { domainList: "https://raw.githubusercontent.com/easylist/EasyListHebrew/master/adguard_hosts.txt" }
    ],
    easylistgermany: [
        "https://easylist.to/easylistgermany/easylistgermany.txt"
    ],
    easylistitaly: [
        "https://easylist-downloads.adblockplus.org/easylistitaly.txt"
    ],
    easylistdutch: [
        "https://easylist-downloads.adblockplus.org/easylistdutch.txt"
    ],
    easylistfrance: [
        "https://easylist-downloads.adblockplus.org/liste_fr.txt"
    ]
});
