import {
  buildParsedReceipt,
  extractAmount,
  extractDateTime,
  extractTransactionId,
  parseKeyValueBlock,
} from "../common";
import type { BankParser } from "../types";

/**
 * C6 Bank:
 * - Recebedor aparece no topo (após "Pix ... realizado!" / horário, antes de "Data e horário da transação").
 * - Pagador aparece após "Conta de origem" (antes de "Em caso de dúvidas" / "Você deverá informar").
 */
export const parseC6Receipt: BankParser = ({
  text,
  lines,
  bankDetected,
  sourceType,
}) => {
  const contaOrigemIdx = lines.findIndex((l) =>
    /^conta de origem$/i.test(l.trim())
  );
  const dataHorarioIdx = lines.findIndex((l) =>
    /^data e hor[aá]rio da transa[çc][aã]o$/i.test(l.trim())
  );

  const payerLines: string[] = [];
  if (contaOrigemIdx !== -1) {
    for (let i = contaOrigemIdx + 1; i < lines.length; i++) {
      const t = lines[i].trim();
      if (
        /^(?:em caso de d[uú]vidas|voc[êe] dever[aá] informar|central de relacionamento)/i.test(
          t
        )
      ) {
        break;
      }
      payerLines.push(t);
    }
  }

  const receiverLines: string[] = [];
  const endReceiver = dataHorarioIdx !== -1 ? dataHorarioIdx : contaOrigemIdx;
  if (endReceiver > 0) {
    for (let i = 0; i < endReceiver; i++) {
      const t = lines[i].trim();
      if (
        /^(?:c6|pix\b|andamento|realizado|\d{2}\/\d{2}\/\d{4}|\d{2}:\d{2}|r\s*\$)/i.test(
          t
        )
      ) {
        continue;
      }
      // Ignora códigos de autenticação / E2E no bloco do recebedor
      if (/^[A-Z0-9]{20,}$/i.test(t)) continue;
      receiverLines.push(t);
    }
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
