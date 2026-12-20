export type MoneyLocale = "ar" | "en";

/**
 * Formats a database decimal string without converting money through Number.
 * Minor units are read from public.currencies. Significant digits beyond the
 * currency scale are never rounded or truncated.
 */
export function formatCurrencyAmount(
  amount: string,
  currencyCode: string,
  minorUnits: number,
  locale: MoneyLocale,
): string {
  if (!/^[A-Z]{3}$/.test(currencyCode)) {
    throw new TypeError("A valid ISO currency code is required.");
  }
  if (!Number.isInteger(minorUnits) || minorUnits < 0 || minorUnits > 4) {
    throw new RangeError("Currency minor units must be an integer from 0 to 4.");
  }
  if (
    amount.length === 0 ||
    amount.length > 128 ||
    !/^\d+(?:\.\d+)?$/.test(amount)
  ) {
    throw new TypeError("Money must be a non-negative decimal string.");
  }

  const [wholeText = "0", fractionalText = ""] = amount.split(".");
  const extraFraction = fractionalText.slice(minorUnits);
  if (/[1-9]/.test(extraFraction)) {
    return amount + " " + currencyCode;
  }

  const fraction = fractionalText.slice(0, minorUnits).padEnd(minorUnits, "0");
  const scale = 10n ** BigInt(minorUnits);
  const minorValue = BigInt(wholeText) * scale + BigInt(fraction || "0");
  const wholeValue = minorUnits === 0 ? minorValue : minorValue / scale;
  const fixedFraction =
    minorUnits === 0
      ? ""
      : (minorValue % scale).toString().padStart(minorUnits, "0");

  const localeCode = locale === "ar" ? "ar-PS" : "en-PS";
  try {
    const formatter = new Intl.NumberFormat(localeCode, {
      style: "currency",
      currency: currencyCode,
      minimumFractionDigits: minorUnits,
      maximumFractionDigits: minorUnits,
    });
    const digitFormatter = new Intl.NumberFormat(localeCode, {
      useGrouping: false,
      maximumFractionDigits: 0,
    });
    const localizedFraction = [...fixedFraction]
      .map((digit) => digitFormatter.format(Number(digit)))
      .join("");

    return formatter
      .formatToParts(wholeValue)
      .map((part) => (part.type === "fraction" ? localizedFraction : part.value))
      .join("");
  } catch {
    const exactDecimal =
      wholeValue.toString() + (minorUnits > 0 ? "." + fixedFraction : "");
    return exactDecimal + " " + currencyCode;
  }
}
