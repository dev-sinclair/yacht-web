import { Resolver } from "node:dns/promises";
import { domainToASCII } from "node:url";

const NOT_FOUND = new Set(["ENOTFOUND", "ENODATA"]);

/**
 * False only when DNS says clearly that the address's domain can't receive
 * mail. Slow or failing lookups count as fine, so an outage flags nobody.
 */
export async function canReceiveMail(email: string): Promise<boolean> {
  const domain = domainToASCII(email.slice(email.lastIndexOf("@") + 1));
  const resolver = new Resolver({ timeout: 1500, tries: 1 });

  try {
    const records = await resolver.resolveMx(domain);
    // A single empty exchange is a "null MX": the domain refuses all mail.
    return records.some(({ exchange }) => exchange !== "" && exchange !== ".");
  } catch (err) {
    if (!NOT_FOUND.has((err as NodeJS.ErrnoException).code ?? "")) return true;
  }

  // Without MX records, mail is delivered to the domain's own address.
  const lookups = await Promise.allSettled([
    resolver.resolve4(domain),
    resolver.resolve6(domain),
  ]);
  const mayExist = lookups.some(
    (result) =>
      result.status === "fulfilled" || !NOT_FOUND.has(result.reason?.code),
  );
  if (mayExist) return true;

  // Trust "not found" only if the same resolver can find a domain that
  // certainly has mail; otherwise the lookup service itself is at fault.
  try {
    await resolver.resolveMx("gmail.com");
    return false;
  } catch {
    return true;
  }
}
