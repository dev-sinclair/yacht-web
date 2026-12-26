// Spots junk sent through the enquiry form. Flagged enquiries are still emailed,
// under a "Possible junk" subject and without going to HubSpot, so a wrong
// guess never loses a genuine client.

export interface EnquirySignals {
  name: string;
  email: string;
  message: string;
  /** Hidden form field that people never see; only robots fill it in. */
  trap: unknown;
  /** Milliseconds between the page loading and the form being sent. */
  elapsedMs: unknown;
}

const MIN_ELAPSED_MS = 4000;
const MAX_GMAIL_DOTS = 4;

// Random strings such as "ouZmJkRziMCOChWQ" switch from lower to upper case
// again and again. Real names ("McDonald", "MacKenzie-Smith") do so once or twice.
function isRandomToken(token: string): boolean {
  return token.length >= 10 && (token.match(/[a-z][A-Z]/g) ?? []).length >= 3;
}

function isMostlyRandom(text: string): boolean {
  const tokens = text
    .replace(/https?:\/\/\S+/gi, " ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return tokens.length > 0 && tokens.filter(isRandomToken).length * 2 >= tokens.length;
}

/** Returns the reasons an enquiry looks like junk; an empty list means genuine. */
export function junkReasons(enquiry: EnquirySignals): string[] {
  const { name, email, message, trap, elapsedMs } = enquiry;
  const reasons: string[] = [];

  if (typeof trap === "string" && trap.trim()) {
    reasons.push("a hidden box that people can't see was filled in");
  }
  if (typeof elapsedMs !== "number" || !(elapsedMs >= MIN_ELAPSED_MS)) {
    reasons.push("it was sent faster than a person could type");
  }
  if (isMostlyRandom(name)) reasons.push("the name is random letters");
  if (isMostlyRandom(message)) reasons.push("the message is random letters");

  const [local, domain = ""] = email.toLowerCase().split("@");
  if (
    /^(gmail|googlemail)\.com$/.test(domain) &&
    local.split(".").length - 1 > MAX_GMAIL_DOTS
  ) {
    reasons.push("the email address is scattered with dots, a common robot trick");
  }
  if (/<a\s+href|\[url[=\]]/i.test(message)) {
    reasons.push("the message contains advertising-style link code");
  }
  return reasons;
}
