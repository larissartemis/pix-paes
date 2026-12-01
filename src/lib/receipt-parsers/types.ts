export type ReceiptSourceType = "image" | "pdf" | "url" | "text";

export interface ParsedReceipt {
  payerName: string | null;
  payerDocument: string | null;
  payerBank: string | null;
  payerAgency: string | null;
  payerAccount: string | null;
  receiverName: string | null;
  receiverDocument: string | null;
  receiverBank: string | null;
  pixKey: string | null;
  amount: string | null;
  dateTime: string | null;
  transactionId: string | null;
  paymentType: string | null;
  bankDetected: string;
  confidence: "alta" | "média" | "baixa";
  rawText: string;
  sourceType: ReceiptSourceType;
}

export interface BankParserContext {
  text: string;
  lines: string[];
  bankDetected: string;
  sourceType: ReceiptSourceType;
}

export type BankParser = (ctx: BankParserContext) => ParsedReceipt;
