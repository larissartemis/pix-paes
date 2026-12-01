import {
  buildParsedReceipt,
  cleanSectionHeaderLine,
  extractAmount,
  extractDateTime,
  extractTransactionId,
  parseKeyValueBlock,
  splitSections,
} from "../common";
import type { BankParser } from "../types";

export const parseBancoDoBrasilReceipt: BankParser = ({
  text,
  lines,
  bankDetected,
  sourceType,
}) => {
  // Caso especial: PDF em 2 colunas do BB onde "Recebedor" e "Pagador" ficam em linhas seguidas
  const bbTwoColIdx = lines.findIndex(
    (l, idx) =>
      /^recebedor$/i.test(l.trim()) &&
      lines[idx + 1] &&
      /^pagador$/i.test(lines[idx + 1].trim())
  );

  let payerLines: string[] = [];
  let receiverLines: string[] = [];

  if (bbTwoColIdx !== -1) {
    const pixEnviadoIdx = lines.findIndex((l) => /^pix enviado$/i.test(l.trim()));
    if (pixEnviadoIdx !== -1 && lines[pixEnviadoIdx + 1] && lines[pixEnviadoIdx + 2]) {
      receiverLines = [lines[pixEnviadoIdx + 1].trim()];
      payerLines = [lines[pixEnviadoIdx + 2].trim()];
      for (let i = bbTwoColIdx + 2; i < lines.length; i++) {
        const t = lines[i].trim();
        if (/^informa[çc][õo]es adicionais$/i.test(cleanSectionHeaderLine(t)) || /^id:/i.test(t)) {
          break;
        }
        if (/^chave(?:\s+pix)?/i.test(t)) {
          receiverLines.push(t);
          if (lines[i + 1]) receiverLines.push(lines[i + 1].trim());
        }
      }
    }
  } else {
    const sections = splitSections(lines);
    payerLines = sections.payerLines;
    receiverLines = sections.receiverLines;
  }

  return buildParsedReceipt({
    text,
    sourceType,
    bankDetected,
    amount: extractAmount(text),
    dateTime: extractDateTime(text),
    transactionId: extractTransactionId(text),
    payer: parseKeyValueBlock(payerLines),
    receiver: parseKeyValueBlock(receiverLines),
  });
};
