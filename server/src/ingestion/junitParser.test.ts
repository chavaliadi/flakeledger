import { describe, expect, it } from "vitest";
import { JUnitParseError, parseJUnitXml } from "./junitParser.js";

describe("parseJUnitXml", () => {
  it("parses passed, failed, error, and skipped tests under a testsuites root", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <testsuites>
        <testsuite name="auth">
          <testcase classname="auth.login" name="accepts valid password" time="0.125" />
          <testcase classname="auth.login" name="rejects bad password" time="0.25">
            <failure message="Expected 401">Actual 200</failure>
          </testcase>
          <testcase classname="auth.login" name="handles timeout" time="1.5">
            <error message="Connection reset">ECONNRESET</error>
          </testcase>
          <testcase classname="auth.login" name="supports SSO" time="0">
            <skipped message="SSO disabled" />
          </testcase>
        </testsuite>
      </testsuites>
    `;

    expect(parseJUnitXml(xml)).toEqual([
      {
        suite: "auth.login",
        name: "accepts valid password",
        status: "passed",
        durationMs: 125,
        message: null,
      },
      {
        suite: "auth.login",
        name: "rejects bad password",
        status: "failed",
        durationMs: 250,
        message: "Expected 401",
      },
      {
        suite: "auth.login",
        name: "handles timeout",
        status: "failed",
        durationMs: 1500,
        message: "Connection reset",
      },
      {
        suite: "auth.login",
        name: "supports SSO",
        status: "skipped",
        durationMs: 0,
        message: "SSO disabled",
      },
    ]);
  });

  it("supports a single testsuite root", () => {
    const xml = `
      <testsuite name="billing">
        <testcase name="charges card" time="2" />
      </testsuite>
    `;

    expect(parseJUnitXml(xml)).toEqual([
      {
        suite: "billing",
        name: "charges card",
        status: "passed",
        durationMs: 2000,
        message: null,
      },
    ]);
  });

  it("supports nested suites and uses the nearest suite name when classname is missing", () => {
    const xml = `
      <testsuites>
        <testsuite name="outer">
          <testcase name="at outer" />
          <testsuite name="inner">
            <testcase name="at inner" />
            <testcase classname="explicit.class" name="with classname" />
          </testsuite>
          <testsuite>
            <testcase name="inherits outer" />
          </testsuite>
        </testsuite>
      </testsuites>
    `;

    expect(parseJUnitXml(xml)).toEqual([
      {
        suite: "outer",
        name: "at outer",
        status: "passed",
        durationMs: 0,
        message: null,
      },
      {
        suite: "inner",
        name: "at inner",
        status: "passed",
        durationMs: 0,
        message: null,
      },
      {
        suite: "explicit.class",
        name: "with classname",
        status: "passed",
        durationMs: 0,
        message: null,
      },
      {
        suite: "outer",
        name: "inherits outer",
        status: "passed",
        durationMs: 0,
        message: null,
      },
    ]);
  });

  it("rounds durationMs from seconds and uses 0 when time is missing or invalid", () => {
    const xml = `
      <testsuite name="timing">
        <testcase name="rounds up" time="1.2345" />
        <testcase name="missing time" />
        <testcase name="invalid text" time="not-a-number" />
        <testcase name="negative time" time="-0.5" />
      </testsuite>
    `;

    expect(parseJUnitXml(xml).map((result) => result.durationMs)).toEqual([
      1235, 0, 0, 0,
    ]);
  });

  it("parses durations with valid thousands separators only", () => {
    const xml = `
      <testsuite name="timing-commas">
        <testcase name="thousands" time="1,234.567" />
        <testcase name="decimal comma" time="1,25" />
        <testcase name="bad grouping" time="12,34,567" />
        <testcase name="leading dot" time=".5" />
        <testcase name="scientific" time="1e2" />
      </testsuite>
    `;

    expect(parseJUnitXml(xml).map((result) => result.durationMs)).toEqual([
      1234567, 0, 0, 500, 100000,
    ]);
  });

  it("prefers message attribute, falls back to tag text, and uses null otherwise", () => {
    const xml = `
      <testsuite name="messages">
        <testcase name="from attribute">
          <failure message="attr message">body text</failure>
        </testcase>
        <testcase name="from text">
          <failure>expected &lt;200&gt; got 500</failure>
        </testcase>
        <testcase name="from error text">
          <error>boom</error>
        </testcase>
        <testcase name="none on skipped">
          <skipped />
        </testcase>
        <testcase name="none on passed" />
      </testsuite>
    `;

    expect(parseJUnitXml(xml).map((result) => result.message)).toEqual([
      "attr message",
      "expected <200> got 500",
      "boom",
      null,
      null,
    ]);
  });

  it("decodes numeric XML character references without double decoding", () => {
    const xml = `
      <testsuite name="entities">
        <testcase name="it&#39;s">
          <failure message="a&#10;b" />
        </testcase>
        <testcase name="escaped">
          <failure message="a&amp;#39;b" />
        </testcase>
      </testsuite>
    `;

    expect(parseJUnitXml(xml)).toEqual([
      {
        suite: "entities",
        name: "it's",
        status: "failed",
        durationMs: 0,
        message: "a\nb",
      },
      {
        suite: "entities",
        name: "escaped",
        status: "failed",
        durationMs: 0,
        message: "a&#39;b",
      },
    ]);
  });

  it("treats an empty failure tag as failed with null message", () => {
    const xml = `
      <testsuite name="empty-failure">
        <testcase name="crashes silently">
          <failure />
        </testcase>
        <testcase name="errors silently">
          <error />
        </testcase>
      </testsuite>
    `;

    expect(parseJUnitXml(xml)).toEqual([
      {
        suite: "empty-failure",
        name: "crashes silently",
        status: "failed",
        durationMs: 0,
        message: null,
      },
      {
        suite: "empty-failure",
        name: "errors silently",
        status: "failed",
        durationMs: 0,
        message: null,
      },
    ]);
  });

  it("keeps both results when the same test appears twice in one report", () => {
    const xml = `
      <testsuite name="retries">
        <testcase classname="checkout" name="submits order" time="0.4">
          <failure message="first attempt failed" />
        </testcase>
        <testcase classname="checkout" name="submits order" time="0.3" />
      </testsuite>
    `;

    expect(parseJUnitXml(xml)).toEqual([
      {
        suite: "checkout",
        name: "submits order",
        status: "failed",
        durationMs: 400,
        message: "first attempt failed",
      },
      {
        suite: "checkout",
        name: "submits order",
        status: "passed",
        durationMs: 300,
        message: null,
      },
    ]);
  });

  it("records each Maven Surefire retry tag as an extra failed attempt, then the final result", () => {
    const xml = `
      <testsuite name="retries">
        <testcase name="t">
          <flakyFailure message="boom" />
        </testcase>
        <testcase name="m">
          <flakyFailure message="first" />
          <rerunError message="second" />
        </testcase>
        <testcase name="f" time="0.1">
          <failure message="final fail" />
          <rerunFailure message="retry 1" />
        </testcase>
        <testcase name="e">
          <flakyError message="err" />
        </testcase>
      </testsuite>
    `;

    expect(parseJUnitXml(xml)).toEqual([
      { suite: "retries", name: "t", status: "failed", durationMs: 0, message: "boom" },
      { suite: "retries", name: "t", status: "passed", durationMs: 0, message: null },
      { suite: "retries", name: "m", status: "failed", durationMs: 0, message: "first" },
      { suite: "retries", name: "m", status: "failed", durationMs: 0, message: "second" },
      { suite: "retries", name: "m", status: "passed", durationMs: 0, message: null },
      { suite: "retries", name: "f", status: "failed", durationMs: 100, message: "retry 1" },
      { suite: "retries", name: "f", status: "failed", durationMs: 100, message: "final fail" },
      { suite: "retries", name: "e", status: "failed", durationMs: 0, message: "err" },
      { suite: "retries", name: "e", status: "passed", durationMs: 0, message: null },
    ]);
  });

  it("treats notrun and disabled status attributes as skipped unless a failure child is present", () => {
    const xml = `
      <testsuite name="gtest">
        <testcase name="not run test" status="notrun" />
        <testcase name="disabled test" status="disabled" />
        <testcase name="failed anyway" status="notrun">
          <failure message="boom" />
        </testcase>
      </testsuite>
    `;

    expect(parseJUnitXml(xml)).toEqual([
      {
        suite: "gtest",
        name: "not run test",
        status: "skipped",
        durationMs: 0,
        message: null,
      },
      {
        suite: "gtest",
        name: "disabled test",
        status: "skipped",
        durationMs: 0,
        message: null,
      },
      {
        suite: "gtest",
        name: "failed anyway",
        status: "failed",
        durationMs: 0,
        message: "boom",
      },
    ]);
  });

  it("throws JUnitParseError for invalid XML", () => {
    expect(() => parseJUnitXml("")).toThrow(JUnitParseError);
    expect(() => parseJUnitXml("<testsuite><testcase name='a'>")).toThrow(
      JUnitParseError,
    );
  });

  it("throws JUnitParseError for any DOCTYPE declaration", () => {
    const xml = `
      <!DOCTYPE testsuite [<!ENTITY xxe "boom">]>
      <testsuite name="xxe">
        <testcase name="bad" />
      </testsuite>
    `;

    expect(() => parseJUnitXml(xml)).toThrow(JUnitParseError);
    expect(() =>
      parseJUnitXml(`<!doctype foo><testsuite><testcase name="a" /></testsuite>`),
    ).toThrow(JUnitParseError);
  });

  it("allows DOCTYPE text inside CDATA failure messages and XML comments while rejecting prolog DOCTYPE", () => {
    const cdataXml = `
      <testsuite name="html-error">
        <testcase name="api">
          <failure><![CDATA[<!DOCTYPE html><html>502</html>]]></failure>
        </testcase>
      </testsuite>
    `;
    expect(parseJUnitXml(cdataXml)).toEqual([
      {
        suite: "html-error",
        name: "api",
        status: "failed",
        durationMs: 0,
        message: "<!DOCTYPE html><html>502</html>",
      },
    ]);

    const commentXml = `<?xml version="1.0" encoding="UTF-8"?>
      <!-- <!DOCTYPE html> -->
      <testsuite name="commented">
        <testcase name="ok" />
      </testsuite>
    `;
    expect(parseJUnitXml(commentXml)).toEqual([
      {
        suite: "commented",
        name: "ok",
        status: "passed",
        durationMs: 0,
        message: null,
      },
    ]);

    expect(() =>
      parseJUnitXml(
        `<?xml version="1.0"?><!-- comment --><!DOCTYPE testsuite><testsuite><testcase name="a" /></testsuite>`,
      ),
    ).toThrow("DOCTYPE declarations are not allowed");
  });

  it("throws JUnitParseError for an unexpected root element", () => {
    expect(() => parseJUnitXml(`<report><item /></report>`)).toThrow(
      JUnitParseError,
    );
  });

  it("throws JUnitParseError when the report contains no test cases", () => {
    expect(() => parseJUnitXml(`<testsuites />`)).toThrow(JUnitParseError);
    expect(() => parseJUnitXml(`<testsuite name="empty" />`)).toThrow(
      JUnitParseError,
    );
  });

  it("throws JUnitParseError when a test case has no name", () => {
    expect(() =>
      parseJUnitXml(`<testsuite name="s"><testcase /></testsuite>`),
    ).toThrow(JUnitParseError);
    expect(() =>
      parseJUnitXml(`<testsuite name="s"><testcase name="   " /></testsuite>`),
    ).toThrow(JUnitParseError);
  });

  it("supports testcase children directly under testsuites", () => {
    const xml = `<testsuites><testcase name="direct" time="0.1" /></testsuites>`;
    expect(parseJUnitXml(xml)).toEqual([
      {
        suite: "",
        name: "direct",
        status: "passed",
        durationMs: 100,
        message: null,
      },
    ]);
  });

  it("uses an empty suite string when testsuite name and testcase classname are missing", () => {
    const xml = `<testsuite><testcase name="orphan" /></testsuite>`;
    expect(parseJUnitXml(xml)).toEqual([
      {
        suite: "",
        name: "orphan",
        status: "passed",
        durationMs: 0,
        message: null,
      },
    ]);
  });

  it("prefers failure over error when both tags are present", () => {
    const xml = `
      <testsuite name="precedence">
        <testcase name="both">
          <failure message="failure wins" />
          <error message="error loses" />
        </testcase>
      </testsuite>
    `;
    expect(parseJUnitXml(xml)).toEqual([
      {
        suite: "precedence",
        name: "both",
        status: "failed",
        durationMs: 0,
        message: "failure wins",
      },
    ]);
  });

  it("parses a report containing only skipped tests", () => {
    const xml = `
      <testsuite name="skipped-only">
        <testcase name="s1"><skipped message="env" /></testcase>
        <testcase name="s2"><skipped /></testcase>
      </testsuite>
    `;
    expect(parseJUnitXml(xml)).toEqual([
      {
        suite: "skipped-only",
        name: "s1",
        status: "skipped",
        durationMs: 0,
        message: "env",
      },
      {
        suite: "skipped-only",
        name: "s2",
        status: "skipped",
        durationMs: 0,
        message: null,
      },
    ]);
  });

  it("normalizes whitespace-only failure, error, and skipped text to null", () => {
    const xml = `
      <testsuite name="whitespace">
        <testcase name="f"><failure>   \n\t  </failure></testcase>
        <testcase name="e"><error>   \n  </error></testcase>
        <testcase name="s"><skipped> \t </skipped></testcase>
      </testsuite>
    `;
    expect(parseJUnitXml(xml)).toEqual([
      {
        suite: "whitespace",
        name: "f",
        status: "failed",
        durationMs: 0,
        message: null,
      },
      {
        suite: "whitespace",
        name: "e",
        status: "failed",
        durationMs: 0,
        message: null,
      },
      {
        suite: "whitespace",
        name: "s",
        status: "skipped",
        durationMs: 0,
        message: null,
      },
    ]);
  });

  it("ignores properties, system-out, and system-err elements", () => {
    const xml = `
      <testsuite name="extras">
        <properties><property name="env" value="ci" /></properties>
        <testcase name="noisy">
          <system-out>stdout noise</system-out>
          <system-err>stderr noise</system-err>
        </testcase>
        <system-out>suite stdout</system-out>
        <system-err>suite stderr</system-err>
      </testsuite>
    `;
    expect(parseJUnitXml(xml)).toEqual([
      {
        suite: "extras",
        name: "noisy",
        status: "passed",
        durationMs: 0,
        message: null,
      },
    ]);
  });
});
