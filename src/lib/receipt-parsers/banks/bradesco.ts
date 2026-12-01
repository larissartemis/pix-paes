import {
  buildParsedReceipt,
  extractAmount,
  extractDateTime,
  extractTransactionId,
  normalizeE2ECandidate,
  parseKeyValueBlock,
  splitSections,
} from "../common";
import type { BankParser } from "../types";

/**
 * Next / Bradesco: quando o OCR lê "Valor 3300" sem "R$" e sem vírgula
 * (ex.: "33,00" -> "3300"), extrai na linha "Valor <digitos>".
 */
function extractBradescoAmount(text: string): string | null {
  const standard = extractAmount(text);
  if (standard) return standard;

  const valorWithSep = text.match(
    /\bValor[:\s—-]*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+\.\d{2})\b/i
  );
  if (valorWithSep) {
    return `R$ ${valorWithSep[1].replace(".", ",")}`;
  }

  const valorMissingComma = text.match(/\bValor[:\s—-]*(\d{3,6})\b/i);
  if (valorMissingComma) {
    const digits = valorMissingComma[1];
    const intPart = digits.slice(0, -2);
    const decPart = digits.slice(-2);
    return `R$ ${Number(intPart).toLocaleString("pt-BR")},${decPart}`;
  }

  return null;
}

function extractBradescoTransactionId(text: string): string | null {
  const standard = extractTransactionId(text);
  if (standard) return standard;

  const lineMatch = text.match(
    /(?:[i1l]d\s+da\s+transa[çc][aã]o|n[úu]mero\s+de\s+controle)[:\s—-]+([^\n]+)/i
  );
  if (lineMatch) {
    const compact = lineMatch[1].replace(/\s+/g, "").replace(/[.,;]+$/, "");
    const e2e = compact.match(/(E[0-9OoIlLSs]{8}[A-Za-z0-9]{15,26})/);
    if (e2e) return normalizeE2ECandidate(e2e[1]);
  }

  return null;
}

export const parseBradescoReceipt: BankParser = ({
  text,
  lines,
  bankDetected,
  sourceType,
}) => {
  const { payerLines, receiverLines } = splitSections(lines);
  return buildParsedReceipt({
    text,
    sourceType,
    bankDetected,
    amount: extractBradescoAmount(text),
    dateTime: extractDateTime(text),
    transactionId: extractBradescoTransactionId(text),
    payer: parseKeyValueBlock(payerLines),
    receiver: parseKeyValueBlock(receiverLines),
  });
};
