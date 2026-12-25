import { XMLParser, XMLValidator } from "fast-xml-parser";

export type TestStatus = "passed" | "failed" | "skipped";

export interface JUnitTestResult {
  suite: string;
  name: string;
  status: TestStatus;
  durationMs: number;
  message: string | null;
}

export class JUnitParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JUnitParseError";
  }
}

type XmlNode = Record<string, unknown>;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  ignoreDeclaration: true,
  ignorePiTags: true,
  parseAttributeValue: false,
  parseTagValue: false,
  trimValues: true,
});

function isRecord(value: unknown): value is XmlNode {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toArray(value: unknown): unknown[] {
  if (value === undefined) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseDurationMs(rawTime: unknown): number {
  const timeText = nonEmptyString(rawTime);
  if (timeText === null) {
    return 0;
  }
  const seconds = Number(timeText);
  if (!Number.isFinite(seconds) || seconds < 0) {
    return 0;
  }
  return Math.round(seconds * 1000);
}

function extractNodeMessage(rawNode: unknown): string | null {
  const firstNode = toArray(rawNode)[0];
  if (typeof firstNode === "string") {
    return nonEmptyString(firstNode);
  }
  if (!isRecord(firstNode)) {
    return null;
  }
  return (
    nonEmptyString(firstNode["@_message"]) ??
    nonEmptyString(firstNode["#text"])
  );
}

function extractOutcome(testCase: XmlNode): {
  status: TestStatus;
  message: string | null;
} {
  // Check presence instead of truthiness so self-closing tags like <failure/> still fail.
  if ("failure" in testCase && testCase.failure !== undefined) {
    return { status: "failed", message: extractNodeMessage(testCase.failure) };
  }
  if ("error" in testCase && testCase.error !== undefined) {
    return { status: "failed", message: extractNodeMessage(testCase.error) };
  }
  if ("skipped" in testCase && testCase.skipped !== undefined) {
    return { status: "skipped", message: extractNodeMessage(testCase.skipped) };
  }
  return { status: "passed", message: null };
}

function parseTestCase(
  rawCase: unknown,
  inheritedSuite: string,
): JUnitTestResult {
  if (!isRecord(rawCase)) {
    throw new JUnitParseError("Test case is missing a name");
  }

  const name = nonEmptyString(rawCase["@_name"]);
  if (name === null) {
    throw new JUnitParseError("Test case is missing a name");
  }

  const suite = nonEmptyString(rawCase["@_classname"]) ?? inheritedSuite;
  const durationMs = parseDurationMs(rawCase["@_time"]);
  const { status, message } = extractOutcome(rawCase);

  return { suite, name, status, durationMs, message };
}

function collectFromSuite(
  rawSuite: unknown,
  inheritedSuite: string,
  results: JUnitTestResult[],
): void {
  if (!isRecord(rawSuite)) {
    return;
  }

  const suiteName = nonEmptyString(rawSuite["@_name"]) ?? inheritedSuite;

  for (const rawCase of toArray(rawSuite.testcase)) {
    results.push(parseTestCase(rawCase, suiteName));
  }

  for (const childSuite of toArray(rawSuite.testsuite)) {
    collectFromSuite(childSuite, suiteName, results);
  }
}

function parseXmlDocument(xml: string): XmlNode {
  if (xml.trim().length === 0) {
    throw new JUnitParseError("Invalid XML: document is empty");
  }

  // Reject DOCTYPE declarations upfront to block DTD/entity expansion payloads.
  if (/<!doctype\b/i.test(xml)) {
    throw new JUnitParseError("DOCTYPE declarations are not allowed");
  }

  const validation = XMLValidator.validate(xml);
  if (validation !== true) {
    throw new JUnitParseError(`Invalid XML: ${validation.err.msg}`);
  }

  let parsed: unknown;
  try {
    parsed = xmlParser.parse(xml);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "parse failed";
    throw new JUnitParseError(`Invalid XML: ${detail}`);
  }

  if (!isRecord(parsed)) {
    throw new JUnitParseError("Invalid XML: expected a root element");
  }

  return parsed;
}

export function parseJUnitXml(xml: string): JUnitTestResult[] {
  const document = parseXmlDocument(xml);
  const rootKeys = Object.keys(document);

  if (rootKeys.length !== 1) {
    throw new JUnitParseError("Expected a single JUnit root element");
  }

  const rootKey = rootKeys[0];
  const results: JUnitTestResult[] = [];

  if (rootKey === "testsuite") {
    collectFromSuite(document.testsuite, "", results);
  } else if (rootKey === "testsuites") {
    const rootSuites = document.testsuites;
    if (isRecord(rootSuites)) {
      for (const childSuite of toArray(rootSuites.testsuite)) {
        collectFromSuite(childSuite, "", results);
      }
      for (const rawCase of toArray(rootSuites.testcase)) {
        results.push(parseTestCase(rawCase, ""));
      }
    }
  } else {
    throw new JUnitParseError(`Unexpected root element: ${rootKey ?? "none"}`);
  }

  if (results.length === 0) {
    throw new JUnitParseError("JUnit XML contains no test cases");
  }

  return results;
}
