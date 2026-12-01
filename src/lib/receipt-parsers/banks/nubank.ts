import {
  buildParsedReceipt,
  DOC_REGEX,
  extractAmount,
  extractDateTime,
  extractTransactionId,
  isLabelLine,
  isLikelyBankLine,
  parseKeyValueBlock,
  splitSections,
  startsWithKnownLabel,
  type ParsedPartyBlock,
} from "../common";
import type { BankParser } from "../types";

/**
 * Em comprovantes do Nubank lidos via OCR, quando o nome é longo e quebra em 2 linhas,
 * o Tesseract frequentemente coloca parte do nome ANTES do rótulo "Nome" e parte DEPOIS
 * (e às vezes lê artefatos como `Nome "`):
 *   Origem
 *   Elizete Maria da Conceicao
 *   Nome "
 *   Ferreira
 *   Instituição — NU PAGAMENTOS - IP
 */
function parseNubankPartyBlock(lines: string[]): ParsedPartyBlock {
  const base = parseKeyValueBlock(lines);

  const nomeIdx = lines.findIndex((l) => /^Nome[\s"'“”‘’.,;:-]*$/i.test(l.trim()));
  if (nomeIdx !== -1) {
    const parts: string[] = [];

    // Linhas antes de "Nome"
    for (let i = 0; i < nomeIdx; i++) {
      const t = lines[i].trim();
      if (
        !t ||
        t === "-" ||
        isLabelLine(t) ||
        startsWithKnownLabel(t) ||
        DOC_REGEX.test(t) ||
        isLikelyBankLine(t)
      ) {
        continue;
      }
      if (t.replace(/[^a-zA-ZÀ-ÿ]/g, "").length >= 2) {
        parts.push(t);
      }
    }

    // Linhas logo após "Nome" até o próximo rótulo conhecido
    for (let i = nomeIdx + 1; i < lines.length; i++) {
      const t = lines[i].trim();
      if (
        !t ||
        isLabelLine(t) ||
        startsWithKnownLabel(t) ||
        DOC_REGEX.test(t) ||
        isLikelyBankLine(t)
      ) {
        break;
      }
      if (t.replace(/[^a-zA-ZÀ-ÿ]/g, "").length >= 2) {
        parts.push(t);
      }
    }

    if (parts.length > 0) {
      base.name = parts.join(" ");
    }
  }

  if (base.name && (isLikelyBankLine(base.name) || startsWithKnownLabel(base.name))) {
    base.name = null;
  }

  if (base.bank && /nu pagamentos/i.test(base.bank)) {
    base.bank = base.bank.replace(/\b1P\b/g, "IP");
  }

  return base;
}

export const parseNubankReceipt: BankParser = ({
  text,
  lines,
  bankDetected,
  sourceType,
}) => {
  const { payerLines, receiverLines } = splitSections(lines);
  const payer = parseNubankPartyBlock(payerLines);
  const receiver = parseNubankPartyBlock(receiverLines);

  return buildParsedReceipt({
    text,
    sourceType,
    bankDetected,
    amount: extractAmount(text),
    dateTime: extractDateTime(text),
    transactionId: extractTransactionId(text),
    payer,
    receiver,
  });
};
