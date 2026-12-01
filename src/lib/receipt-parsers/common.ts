import type { ParsedReceipt, ReceiptSourceType } from "./types";

export const DOC_REGEX =
  /(?:[*+tTxX•.\d]{3})[.,]?\d{3}[.,]?\d{3}-?(?:[*+tTxX•.\d]{2})|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{14}|\d{11}/i;

export const AMOUNT_REGEX =
  /R\s*(?:\$|§|S(?=\s+\d))\s*(\d{1,3}(?:\.\d{3})*(?:,\d{2})?|\d+(?:,\d{2})?)/i;

export function normalizeReceiptText(raw: string): string {
  return raw
    .replace(/\uE092/g, ":")
    .replace(/\uE088/g, "-")
    .replace(/[•●·]/g, "*")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function detectBank(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes("mercado pago")) return "Mercado Pago";
  if (lower.includes("nu pagamentos") || lower.includes("nubank")) return "Nubank";
  if (lower.includes("pagbank") || lower.includes("pagseguro")) return "PagBank";
  if (lower.includes("banco inter")) return "Banco Inter";
  if (lower.includes("stone institui") || lower.includes("stone")) return "Stone";
  if (lower.includes("picpay")) return "PicPay";
  if (lower.includes("infinitepay")) return "InfinitePay";
  if (lower.includes("itaú") || lower.includes("itau")) return "Itaú";
  if (
    lower.includes("c6 bank") ||
    lower.includes("banco c6") ||
    lower.includes("c6b/ank") ||
    lower.includes("336 - banco c6")
  ) {
    return "C6 Bank";
  }
  if (lower.includes("bradesco") || lower.includes("next (237")) return "Bradesco";
  if (lower.includes("santander")) return "Santander";
  if (lower.includes("caixa econ")) return "Caixa";
  if (lower.includes("banco do brasil") || lower.includes("bco do brasil")) {
    return "Banco do Brasil";
  }
  return "Comprovante Pix";
}

export function extractAmount(text: string): string | null {
  const match = text.match(AMOUNT_REGEX);
  if (!match) return null;
  let num = match[1];
  if (!num.includes(",")) {
    num = `${num},00`;
  }
  return `R$ ${num}`;
}

export function normalizeE2ECandidate(raw: string): string {
  // First 21 chars of a Pix E2E ID are 'E' + 8-digit ISPB + 12-digit YYYYMMDDHHMM.
  // OCR often confuses digits in this numeric prefix: O/o -> 0, I/L/l -> 1, S -> 5/8.
  const prefix = raw
    .slice(0, 21)
    .replace(/[Oo]/g, "0")
    .replace(/[Il]/g, "1")
    .replace(/^EL([S8])/i, "E18")
    .replace(/S/g, "5");
  return prefix + raw.slice(21);
}

export function extractTransactionId(text: string): string | null {
  const direct = text.match(/\b(E[0-9OoIlLSs]{8}[A-Za-z0-9]{23})\b/);
  if (direct) return normalizeE2ECandidate(direct[1]);

  const wrapped = text.match(
    /\b(E[0-9OoIlLSs]{8}[A-Za-z0-9]{6,22})\s*\n+\s*([A-Za-z0-9&]{1,18})(?:\s|$)/
  );
  if (wrapped) {
    const cleanSecond = wrapped[2].replace(/&/g, "8");
    const combined = normalizeE2ECandidate(`${wrapped[1]}${cleanSecond}`);
    if (combined.length >= 28 && combined.length <= 34) return combined;
  }

  const fallbackE2E = text.match(/\b(E[0-9OoIlLSs]{8}[A-Za-z0-9]{15,26})\b/);
  if (fallbackE2E) return normalizeE2ECandidate(fallbackE2E[1]);

  const authMatch = text.match(
    /(?:c[oó]digo da autentica[çc][aã]o|[i1]d da transa[çc][aã]o|c[oó]digo da transa[çc][aã]o)[:\s]*([A-Za-z0-9-]{10,})/i
  );
  return authMatch ? authMatch[1] : null;
}

const MONTH_MAP: Record<string, string> = {
  jan: "01",
  janeiro: "01",
  fev: "02",
  fevereiro: "02",
  mar: "03",
  marco: "03",
  "março": "03",
  abr: "04",
  abril: "04",
  mai: "05",
  maio: "05",
  jun: "06",
  junho: "06",
  jul: "07",
  julho: "07",
  ago: "08",
  agosto: "08",
  set: "09",
  setembro: "09",
  out: "10",
  outubro: "10",
  nov: "11",
  novembro: "11",
  dez: "12",
  dezembro: "12",
};

function pad2(n: string): string {
  return n.padStart(2, "0");
}

function normalizeMonth(m: string): string {
  const clean = m.toLowerCase().trim();
  if (/^\d{1,2}$/.test(clean)) return pad2(clean);
  return MONTH_MAP[clean] || MONTH_MAP[clean.slice(0, 3)] || "01";
}

export function formatDocument(doc: string | null): string | null {
  if (!doc) return null;
  const trimmed = doc.trim();
  const digitsOnly = trimmed.replace(/\D/g, "");
  if (/^\d{14}$/.test(trimmed)) {
    return trimmed.replace(
      /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
      "$1.$2.$3/$4-$5"
    );
  }
  if (/^\d{11}$/.test(trimmed)) {
    return trimmed.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  }
  if (digitsOnly.length === 14 && !trimmed.includes("*")) {
    return digitsOnly.replace(
      /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
      "$1.$2.$3/$4-$5"
    );
  }
  return trimmed;
}

export function extractDateTime(text: string): string | null {
  const slashWithTime = text.match(
    /(\d{1,2})\/([a-zç]+|\d{1,2})\/(\d{4})\s*(?:às|as|-|\*)?\s*(\d{1,2}):(\d{2})(?::\d{2})?/i
  );
  if (slashWithTime) {
    const [, d, m, y, hh, mm] = slashWithTime;
    return `${pad2(d)}/${normalizeMonth(m)}/${y} às ${pad2(hh)}:${mm}`;
  }

  const wordWithTime = text.match(
    /(\d{1,2})\s+(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*,?\s+(?:de\s+)?(\d{4}),?\s*(?:às|as|-|\*)?\s*(\d{1,2}):(\d{2})(?::\d{2})?/i
  );
  if (wordWithTime) {
    const [, d, m, y, hh, mm] = wordWithTime;
    return `${pad2(d)}/${normalizeMonth(m)}/${y} às ${pad2(hh)}:${mm}`;
  }

  const interDate = text.match(
    /(\d{1,2})\/(\d{1,2})\/(\d{4})[\s\S]{0,100}?(?:hor[aá]rio\s*|hora[:\s—-]*)\s*(\d{2})[h:]?(\d{2})/i
  );
  if (interDate) {
    const [, d, m, y, hh, mm] = interDate;
    return `${pad2(d)}/${pad2(m)}/${y} às ${pad2(hh)}:${mm}`;
  }

  const dateOnly = text.match(
    /(\d{1,2})(?:\/|\s+(?:de\s+)?)([a-zç]+|\d{1,2})(?:\/|,?\s+(?:de\s+)?)(\d{4})/i
  );
  if (dateOnly) {
    const [, d, m, y] = dateOnly;
    return `${pad2(d)}/${normalizeMonth(m)}/${y}`;
  }

  return null;
}

export function isLabelLine(line: string): boolean {
  const clean = line.toLowerCase().replace(/[:]/g, "").trim();
  return [
    "nome",
    "cpf",
    "cnpj",
    "cpf/cnpj",
    "cpf ou cnpj",
    "instituição",
    "instituicao",
    "banco",
    "agência",
    "agencia",
    "conta",
    "conta corrente",
    "tipo de conta",
    "chave",
    "chave pix",
    "valor",
    "status",
    "meio",
    "de",
    "para",
    "origem",
    "destino",
    "dados de origem",
    "dados de destino",
    "dados do pagador",
    "dados do recebedor",
    "quem pagou",
    "quem recebeu",
    "pagador",
    "recebedor",
    "identificadores",
    "sobre a transação",
    "informações adicionais",
    "detalhes do pagamento",
    "autenticação",
    "autenticacao",
    "dados bancários do recebedor",
    "comprovante bb",
    "pix enviado",
    "transferência concluída",
    "transferencia concluida",
    "comprovante de transferência",
    "comprovante de transferencia",
  ].includes(clean);
}

export function startsWithKnownLabel(line: string): boolean {
  return /^(?:nome|cpf|cnpj|institui[çc][aã]o|banco|ag[êe]ncia|conta|tipo\s+de\s+conta|chave)\b/i.test(
    line.trim()
  );
}

export function normalizePixKey(rawKey: string | null): string | null {
  if (!rawKey) return null;
  let k = rawKey.trim();
  if (!k.includes("@") && /^[A-Za-z0-9._+-]+&[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(k)) {
    k = k.replace("&", "@");
  }
  return k;
}

export function isLikelyBankLine(line: string): boolean {
  return /(?:banco|bco|pagbank|pagseguro|picpay|mercado pago|nu pagamentos|stone|inter|itaú|itau|bradesco|santander|caixa|s\.a\.|ip\b|1p\b)/i.test(
    line
  );
}

export interface ParsedPartyBlock {
  name: string | null;
  document: string | null;
  bank: string | null;
  agency: string | null;
  account: string | null;
  pixKey: string | null;
}

export function parseKeyValueBlock(lines: string[]): ParsedPartyBlock {
  let name: string | null = null;
  let document: string | null = null;
  let bank: string | null = null;
  let agency: string | null = null;
  let account: string | null = null;
  let pixKey: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line === "-") continue;

    const nomeInline = line.match(/^Nome[:\s]+(.+)$/i);
    if (nomeInline && !name) {
      name = nomeInline[1].trim();
      if (
        lines[i + 1] &&
        !isLabelLine(lines[i + 1]) &&
        !startsWithKnownLabel(lines[i + 1]) &&
        !DOC_REGEX.test(lines[i + 1]) &&
        !isLikelyBankLine(lines[i + 1]) &&
        /^[A-ZÀ-Ÿ\s]{2,}$/.test(lines[i + 1].trim())
      ) {
        name = `${name} ${lines[++i].trim()}`;
      }
      continue;
    }
    if (
      /^Nome$/i.test(line) &&
      lines[i + 1] &&
      !isLabelLine(lines[i + 1]) &&
      !startsWithKnownLabel(lines[i + 1]) &&
      !isLikelyBankLine(lines[i + 1]) &&
      !name
    ) {
      name = lines[++i].trim();
      continue;
    }

    if (/^(?:CPF\s+ou\s+CNPJ|CPF\/CNPJ|CPF|CNP[J)])$/i.test(line) && lines[i + 1] && !document) {
      document = lines[++i].trim();
      continue;
    }
    const docInline = line.match(/^(?:CPF\s+ou\s+CNPJ|CPF\/CNPJ|CPF|CNP[J)])[:\s]+(.+)$/i);
    if (docInline && !isLabelLine(line) && !document) {
      document = docInline[1].trim();
      continue;
    }

    if (/^(?:Institui[çc][aã]o|Banco)$/i.test(line) && lines[i + 1] && !bank) {
      bank = lines[++i].trim();
      continue;
    }
    const instInline = line.match(/^(?:Institui[çc][aã]o|Banco)[:\s—-]+(.+)$/i);
    if (instInline && !isLabelLine(line) && !bank) {
      bank = instInline[1].trim();
      continue;
    }

    if (/^Ag[êe]ncia$/i.test(line) && lines[i + 1] && !agency) {
      agency = lines[++i].trim();
      continue;
    }
    const agInline = line.match(/^Ag[êe]ncia[:\s]+(.+)$/i);
    if (agInline && !isLabelLine(line) && !agency) {
      agency = agInline[1].trim();
      continue;
    }

    if (/^Conta(?:\s+corrente)?$/i.test(line) && lines[i + 1] && !account) {
      account = lines[++i].trim();
      continue;
    }
    const accInline = line.match(/^Conta(?:\s+corrente)?[:\s]+(.+)$/i);
    if (accInline && !isLabelLine(line) && !account) {
      account = accInline[1].trim();
      continue;
    }

    if (/^Chave(?:\s+Pix)?$/i.test(line) && lines[i + 1] && !pixKey) {
      pixKey = normalizePixKey(lines[++i]);
      continue;
    }
    const keyInline = line.match(/^Chave(?:\s+Pix)?[:\s]+(.+)$/i);
    if (keyInline && !isLabelLine(line) && !pixKey) {
      pixKey = normalizePixKey(keyInline[1]);
      continue;
    }
  }

  // Fallback for positional blocks
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed === "-" || isLabelLine(trimmed) || startsWithKnownLabel(trimmed)) {
      continue;
    }

    const combinedNameDoc = trimmed.match(/^([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ\s.]{2,}?)\s+(\d{11}|\d{14})$/);
    if (combinedNameDoc) {
      if (!name) name = combinedNameDoc[1].trim();
      if (!document) document = combinedNameDoc[2].trim();
      continue;
    }

    if (!document && DOC_REGEX.test(trimmed)) {
      const m = trimmed.match(DOC_REGEX);
      if (m) document = m[0];
      continue;
    }
    if (
      !name &&
      !DOC_REGEX.test(trimmed) &&
      !/^(?:banco|bco|pagbank|picpay|mercado pago|nu pagamentos|stone|cloudwalk|itaú|itau|bradesco|santander|caixa)/i.test(
        trimmed
      )
    ) {
      const letterCount = trimmed.replace(/[^a-zA-ZÀ-ÿ]/g, "").length;
      if (
        letterCount >= 3 &&
        !/^(?:conta corrente|poupan[çc]a|ag\s*\d+|cc\s*\d+|tipo de|comprovante|pix enviado|r\s*\$)/i.test(
          trimmed
        ) &&
        !/[@©]|\.(?:com|br|net|org)\b/i.test(trimmed)
      ) {
        name = trimmed.replace(/^[^A-Za-z0-9À-ÿ]+/, "").replace(/\s+\.$/, "").trim();
        continue;
      }
    }
    if (!bank && isLikelyBankLine(trimmed)) {
      bank = trimmed;
    }
  }

  if (name) {
    name = name.replace(/^[\s"'“”‘’—–\-•*:]+|[\s"'“”‘’—–\-•*:]+$/g, "").trim() || null;
    if (name && name.replace(/[^a-zA-ZÀ-ÿ]/g, "").length < 2) {
      name = null;
    }
  }

  return { name, document, bank, agency, account, pixKey };
}

export function cleanSectionHeaderLine(line: string): string {
  return line
    .replace(
      /^(?:[&*•©®º°+~|()[\]{}<>-]+\s*|[A-Za-z0-9()]{1,3}\s+(?=(?:dados|detalhes|quem|origem|destino|pagador|recebedor|informa[çc][õo]es|ficou|[i1]d)\b))/i,
      ""
    )
    .trim();
}

export function splitSections(lines: string[]): {
  payerLines: string[];
  receiverLines: string[];
} {
  const payerMarkers = [
    /^quem pagou$/i,
    /^quem vai enviar$/i,
    /^dados de origem$/i,
    /^origem$/i,
    /^de$/i,
    /^pagador$/i,
    /^dados do pagador$/i,
    /^dados de quem fez a transa[çc][aã]o$/i,
    /^pago por$/i,
  ];
  const receiverMarkers = [
    /^quem recebeu$/i,
    /^quem vai receber$/i,
    /^dados de destino$/i,
    /^destino$/i,
    /^para$/i,
    /^recebedor$/i,
    /^dados do recebedor$/i,
    /^dados de quem recebeu$/i,
  ];
  const stopMarkers = [
    /^informa[çc][õo]es adicionais$/i,
    /^dados da transa[çc][aã]o$/i,
    /^detalhes do pagamento$/i,
    /^identificadores$/i,
    /^[i1]d da transa[çc][aã]o/i,
    /^dados banc[aá]rios/i,
    /^nu pagamentos s\.a\./i,
    /^esta transa[çc][aã]o foi feita/i,
    /^autentica[çc][aã]o$/i,
    /^d[uú]vidas\?/i,
    /^ficou com alguma d[uú]vida\?/i,
    /^ouvidoria/i,
    /^para d[uú]vidas/i,
    /^n\.?[º°]?\s*transa[çc][aã]o/i,
  ];

  // Mercado Pago ("Origem e destino")
  const origemEDestinoIdx = lines.findIndex((l) =>
    /^origem e destino$/i.test(cleanSectionHeaderLine(l))
  );
  if (origemEDestinoIdx !== -1) {
    const block: string[] = [];
    for (let i = origemEDestinoIdx + 1; i < lines.length; i++) {
      const t = lines[i].trim();
      if (stopMarkers.some((m) => m.test(cleanSectionHeaderLine(t)))) break;
      if (t && t !== "-") block.push(t);
    }
    const firstDocIdx = block.findIndex(
      (l) => DOC_REGEX.test(l) || /^(?:CPF|CNPJ)[:\s]/i.test(l)
    );
    if (firstDocIdx !== -1) {
      return {
        payerLines: block.slice(0, firstDocIdx + 1),
        receiverLines: block.slice(firstDocIdx + 1),
      };
    }
  }

  let mode: "none" | "payer" | "receiver" = "none";
  const payerLines: string[] = [];
  const receiverLines: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const headerCandidate = cleanSectionHeaderLine(line);

    if (payerMarkers.some((m) => m.test(headerCandidate))) {
      mode = "payer";
      continue;
    }
    if (receiverMarkers.some((m) => m.test(headerCandidate))) {
      mode = "receiver";
      continue;
    }
    if (stopMarkers.some((m) => m.test(headerCandidate))) {
      mode = "none";
      continue;
    }

    if (mode === "payer") payerLines.push(line);
    else if (mode === "receiver") receiverLines.push(line);
  }

  return { payerLines, receiverLines };
}

export function buildParsedReceipt(
  params: {
    text: string;
    sourceType: ReceiptSourceType;
    bankDetected: string;
    amount: string | null;
    dateTime: string | null;
    transactionId: string | null;
    payer: ParsedPartyBlock;
    receiver: ParsedPartyBlock;
  }
): ParsedReceipt {
  const {
    text,
    sourceType,
    bankDetected,
    amount,
    dateTime,
    transactionId,
    payer,
    receiver,
  } = params;

  let confidence: "alta" | "média" | "baixa" = "baixa";
  if (payer.name && (amount || payer.document)) {
    confidence = "alta";
  } else if (payer.name || amount || transactionId) {
    confidence = "média";
  }

  const paymentType = /pix/i.test(text)
    ? "Pix"
    : /transfer[êe]ncia/i.test(text)
      ? "Transferência"
      : /cart[aã]o/i.test(text)
        ? "Cartão"
        : null;

  return {
    payerName: payer.name,
    payerDocument: formatDocument(payer.document),
    payerBank: payer.bank,
    payerAgency: payer.agency,
    payerAccount: payer.account,
    receiverName: receiver.name,
    receiverDocument: formatDocument(receiver.document),
    receiverBank: receiver.bank,
    pixKey: receiver.pixKey,
    amount,
    dateTime,
    transactionId,
    paymentType,
    bankDetected,
    confidence,
    rawText: text,
    sourceType,
  };
}
