import { parseBancoDoBrasilReceipt } from "./receipt-parsers/banks/banco-do-brasil";
import { parseBradescoReceipt } from "./receipt-parsers/banks/bradesco";
import { parseC6Receipt } from "./receipt-parsers/banks/c6";
import { parseCaixaReceipt } from "./receipt-parsers/banks/caixa";
import { parseGenericReceipt } from "./receipt-parsers/banks/generic";
import { parseItauReceipt } from "./receipt-parsers/banks/itau";
import { parseNubankReceipt } from "./receipt-parsers/banks/nubank";
import { detectBank, normalizeReceiptText } from "./receipt-parsers/common";
import type {
  BankParser,
  ParsedReceipt,
  ReceiptSourceType,
} from "./receipt-parsers/types";

export type { ParsedReceipt, ReceiptSourceType };
export { normalizeReceiptText };

const BANK_PARSERS: Record<string, BankParser> = {
  Nubank: parseNubankReceipt,
  "Banco do Brasil": parseBancoDoBrasilReceipt,
  "Itaú": parseItauReceipt,
  Caixa: parseCaixaReceipt,
  Bradesco: parseBradescoReceipt,
  "C6 Bank": parseC6Receipt,
};

export function parseReceiptText(
  rawInput: string,
  sourceType: ReceiptSourceType
): ParsedReceipt {
  const text = normalizeReceiptText(rawInput);
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const bankDetected = detectBank(text);
  const parser = BANK_PARSERS[bankDetected] ?? parseGenericReceipt;

  return parser({ text, lines, bankDetected, sourceType });
}
