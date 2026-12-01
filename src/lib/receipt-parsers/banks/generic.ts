import {
  buildParsedReceipt,
  extractAmount,
  extractDateTime,
  extractTransactionId,
  parseKeyValueBlock,
  splitSections,
} from "../common";
import type { BankParser } from "../types";

export const parseGenericReceipt: BankParser = ({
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
    amount: extractAmount(text),
    dateTime: extractDateTime(text),
    transactionId: extractTransactionId(text),
    payer: parseKeyValueBlock(payerLines),
    receiver: parseKeyValueBlock(receiverLines),
  });
};
