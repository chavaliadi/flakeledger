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
  htmlEntities: true,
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

const THOUSANDS_DURATION = /^\d{1,3}(,\d{3})+(\.\d+)?$/;

function parseDurationMs(rawTime: unknown): number {
  const timeText = nonEmptyString(rawTime);
  if (timeText === null) {
    return 0;
  }
  const normalized = THOUSANDS_DURATION.test(timeText)
    ? timeText.replaceAll(",", "")
    : timeText;
  const seconds = Number(normalized);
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

// Limitation: fast-xml-parser groups child tags by name, so interleaved different
// retry tags keep per-tag order rather than exact document order (counts are unchanged).
const RETRY_TAGS = new Set(["flakyFailure", "flakyError", "rerunFailure", "rerunError"]);

function extractOutcome(testCase: XmlNode): {
  status: TestStatus;
  message: string | null;
}[] {
  const outcomes: { status: TestStatus; message: string | null }[] = [];

  // Maven Surefire retry tags each count as their own failed attempt,
  // emitted before the final result.
  for (const key of Object.keys(testCase)) {
    if (!RETRY_TAGS.has(key)) {
      continue;
    }
    for (const rawNode of toArray(testCase[key])) {
      outcomes.push({ status: "failed", message: extractNodeMessage(rawNode) });
    }
  }

  // Final outcome: failure takes precedence over error over skipped, else passed.
  // Check presence instead of truthiness so self-closing tags still fail.
  if ("failure" in testCase && testCase.failure !== undefined) {
    outcomes.push({ status: "failed", message: extractNodeMessage(testCase.failure) });
  } else if ("error" in testCase && testCase.error !== undefined) {
    outcomes.push({ status: "failed", message: extractNodeMessage(testCase.error) });
  } else if ("skipped" in testCase && testCase.skipped !== undefined) {
    outcomes.push({ status: "skipped", message: extractNodeMessage(testCase.skipped) });
  } else {
    const rawStatus = nonEmptyString(testCase["@_status"])?.toLowerCase();
    if (rawStatus === "notrun" || rawStatus === "disabled") {
      outcomes.push({ status: "skipped", message: null });
    } else {
      outcomes.push({ status: "passed", message: null });
    }
  }

  return outcomes;
}

function parseTestCase(
  rawCase: unknown,
  inheritedSuite: string,
): JUnitTestResult[] {
  if (!isRecord(rawCase)) {
    throw new JUnitParseError("Test case is missing a name");
  }

  const name = nonEmptyString(rawCase["@_name"]);
  if (name === null) {
    throw new JUnitParseError("Test case is missing a name");
  }

  const suite = nonEmptyString(rawCase["@_classname"]) ?? inheritedSuite;
  const durationMs = parseDurationMs(rawCase["@_time"]);
  const outcomes = extractOutcome(rawCase);

  // A retry tag emits its own failed attempt before the final result, so one
  // testcase yields one result per attempt, like repeated testcases do.
  return outcomes.map(({ status, message }) => ({
    suite,
    name,
    status,
    durationMs,
    message,
  }));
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
    results.push(...parseTestCase(rawCase, suiteName));
  }

  for (const childSuite of toArray(rawSuite.testsuite)) {
    collectFromSuite(childSuite, suiteName, results);
  }
}

// Only inspect the XML prolog before the root element so <!DOCTYPE text inside
// CDATA or comments is allowed while real DTD declarations stay rejected.
function hasPrologDoctype(xml: string): boolean {
  let i = xml.startsWith("\uFEFF") ? 1 : 0;
  while (i < xml.length) {
    while (i < xml.length) {
      const ch = xml[i];
      if (ch === undefined || !/\s/.test(ch)) {
        break;
      }
      i += 1;
    }
    if (xml.startsWith("<?", i)) {
      const end = xml.indexOf("?>", i + 2);
      if (end === -1) {
        return false;
      }
      i = end + 2;
      continue;
    }
    if (xml.startsWith("<!--", i)) {
      const end = xml.indexOf("-->", i + 4);
      if (end === -1) {
        return false;
      }
      i = end + 3;
      continue;
    }
    return /^<!doctype\b/i.test(xml.slice(i, i + 10));
  }
  return false;
}

function parseXmlDocument(xml: string): XmlNode {
  if (xml.trim().length === 0) {
    throw new JUnitParseError("Invalid XML: document is empty");
  }

  if (hasPrologDoctype(xml)) {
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
        results.push(...parseTestCase(rawCase, ""));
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
