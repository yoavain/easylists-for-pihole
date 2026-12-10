const mockWriteFile = jest.fn();

jest.mock("~resources/input", function() {
    return {
        getInput: () => ({
            target1: ["urlA", "urlB"],
            target2: ["urlC", { domainList: "urlD" }]
        })
    };
});

jest.mock("fs/promises", function() {
    return {
        writeFile: mockWriteFile
    };
});

jest.mock("path", function() {
    return {
        join: (rootPath, ...paths) => {
            return paths.join("/");
        }
    };
});

const mockFetch = jest.fn();
global.fetch = mockFetch;

const okResponse = (text: string) => ({ ok: true, status: 200, statusText: "OK", text: async () => text });
const errorResponse = (status: number, statusText: string) => ({ ok: false, status, statusText, text: async () => "<html>error</html>" });

import type { Stats } from "~src/parser";
import { fetchText, filterDomainList, filterDomains, parse } from "~src/parser";

describe("Test parser", () => {

    describe("Test fetchText", () => {
        beforeEach(() => {
            jest.useFakeTimers();
            mockFetch.mockReset();
        });
        afterEach(() => {
            jest.useRealTimers();
        });
        it("Should return the body of a successful response", async () => {
            mockFetch.mockResolvedValueOnce(okResponse("body"));
            await expect(fetchText("urlX")).resolves.toBe("body");
            expect(mockFetch).toHaveBeenCalledTimes(1);
        });
        it("Should throw on a non-retryable status without retrying", async () => {
            mockFetch.mockResolvedValue(errorResponse(404, "Not Found"));
            await expect(fetchText("urlX")).rejects.toThrow("Failed to fetch urlX: 404 Not Found");
            expect(mockFetch).toHaveBeenCalledTimes(1);
        });
        it("Should retry a retryable status and then succeed", async () => {
            mockFetch.mockResolvedValueOnce(errorResponse(503, "Service Unavailable"));
            mockFetch.mockResolvedValueOnce(okResponse("body"));
            const result: Promise<string> = fetchText("urlX");
            await jest.advanceTimersByTimeAsync(1000);
            await expect(result).resolves.toBe("body");
            expect(mockFetch).toHaveBeenCalledTimes(2);
        });
        it("Should retry a network error and give up after the retry limit", async () => {
            mockFetch.mockRejectedValue(new Error("socket hang up"));
            const result: Promise<string> = fetchText("urlX");
            const assertion = expect(result).rejects.toThrow("socket hang up");
            await jest.advanceTimersByTimeAsync(3000);
            await assertion;
            expect(mockFetch).toHaveBeenCalledTimes(3);
        });
    });

    describe("Test filterDomains", () => {
        it("Should opt-in only domains with leading '||'", () => {
            const content: string = [
                "||aaa.bb.cc.dd^",
                "aaa.bb.cc.ee^"
            ].join("\n");
            const result: string[] = filterDomains(content);
            expect(result).toEqual(["aaa.bb.cc.dd"]);
        });
        it("Should opt-in only domains with trailing '/'", () => {
            const content: string = [
                "||aaa.bb.cc.dd^",
                "||aaa.bb.cc.ee/ad^"
            ].join("\n");
            const result: string[] = filterDomains(content);
            expect(result).toEqual(["aaa.bb.cc.dd"]);
        });
        it("Should opt-in only domains with no '*'", () => {
            const content: string = [
                "||aaa.bb.cc.dd^",
                "||aaa*.bb.cc.ee^"
            ].join("\n");
            const result: string[] = filterDomains(content);
            expect(result).toEqual(["aaa.bb.cc.dd"]);
        });
        it("Should return domains sorted and unique", () => {
            const content: string = [
                "||lll.mm.nn.oo^",
                "||aaa.bb.cc.dd^",
                "||lll.mm.nn.oo^"
            ].join("\n");
            const result: string[] = filterDomains(content);
            expect(result).toEqual(["aaa.bb.cc.dd", "lll.mm.nn.oo"]);
        });
        it("Should return domains without type options", () => {
            const content: string = [
                "||aaa.bb.cc.dd^",
                "||aaa.bb.cc.ee^$",
                "||aaa.bb.cc.ff^$type"
            ].join("\n");
            const result: string[] = filterDomains(content);
            expect(result).toEqual(["aaa.bb.cc.dd", "aaa.bb.cc.ee"]);
        });
        it("Should accept digits, hyphens and short labels in every position", () => {
            const content: string = [
                "||a.walla.co.il^",
                "||banners.news1.co.il^",
                "||play.milly-style.co.il^",
                "||example.xn--4dbrk0ce^"
            ].join("\n");
            const result: string[] = filterDomains(content);
            expect(result).toEqual(["a.walla.co.il", "banners.news1.co.il", "example.xn--4dbrk0ce", "play.milly-style.co.il"]);
        });
        it("Should reject IP addresses and malformed labels", () => {
            const content: string = [
                "||213.8.137.51^",
                "||-aaa.bb.cc^",
                "||aaa-.bb.cc^",
                "||aaa..bb.cc^",
                "||localhost^"
            ].join("\n");
            expect(filterDomains(content)).toEqual([]);
        });
    });

    describe("Test filterDomainList", () => {
        it("Should return bare domains from a CRLF file, without comments or IP addresses", () => {
            const content: string = [
                "# comment.example.com",
                "bbb.cc.dd",
                "aaa.bb.cc",
                "213.8.137.51",
                "||eee.ff.gg^",
                "bbb.cc.dd",
                ""
            ].join("\r\n");
            const result: string[] = filterDomainList(content);
            expect(result).toEqual(["aaa.bb.cc", "bbb.cc.dd"]);
        });
    });

    describe("Test parse", () => {
        beforeEach(() => {
            jest.clearAllMocks();
            mockFetch.mockReset();
            mockFetch.mockImplementation(async (url: string) => {
                const domains: string[] = [`aaa.bb.cc.${url}`, `xxx.yy.zz.${url}`];
                // urlD is the domain list; the other sources use EasyList syntax
                return okResponse((url === "urlD" ? domains : domains.map((domain) => `||${domain}^`)).join("\n"));
            });
        });
        afterAll(() => {
            jest.restoreAllMocks();
        });
        it("Should handle all inputs", async () => {
            const stats: Stats = await parse();
            expect(mockWriteFile).toHaveBeenCalledTimes(6); // 2 generated + 4 raw
            expect(mockWriteFile.mock.calls[4]).toEqual([
                "../generated/target1.txt",
                [
                    "aaa.bb.cc.urlA",
                    "aaa.bb.cc.urlB",
                    "xxx.yy.zz.urlA",
                    "xxx.yy.zz.urlB"
                ].join("\n"),
                "utf-8"
            ]);
            expect(mockWriteFile.mock.calls[5]).toEqual([
                "../generated/target2.txt",
                [
                    "aaa.bb.cc.urlC",
                    "aaa.bb.cc.urlD",
                    "xxx.yy.zz.urlC",
                    "xxx.yy.zz.urlD"
                ].join("\n"),
                "utf-8"
            ]);
            expect(stats).toEqual({
                urlA: 2,
                urlB: 2,
                urlC: 2,
                urlD: 2
            });
        });
    });
});
