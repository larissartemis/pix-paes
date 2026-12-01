export interface ClienteCsvGroup {
  nomeLoja: string;
  ativo: boolean;
  nomesComprovante: string[];
  nomesRelatorio: string[];
  key: string;
}

export function normalizeCsvName(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/^\d{2}\.\d{3}\.\d{3}\s+/, "")
    .replace(/\s+\d{11}$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function tidy(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

/**
 * Lê o CSV "Nome no relatório;Nome no comprovante;Ativo" e agrupa as linhas por
 * pagador (nome no comprovante normalizado). Cada grupo vira um cliente com todos
 * os nomes de comprovante e de relatório associados a ele.
 */
export function parseClientesCsv(content: string): ClienteCsvGroup[] {
  const lines = content
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const groups = new Map<
    string,
    {
      relatorios: string[];
      comprovantes: string[];
      ativo: boolean;
    }
  >();

  for (const line of lines.slice(1)) {
    const [relRaw = "", compRaw = "", ativoRaw = "SIM"] = line.split(";");
    const rel = tidy(relRaw);
    const comp = tidy(compRaw);
    if (!comp) continue;

    const key = normalizeCsvName(comp);
    if (!key) continue;

    const ativo = !/^n[aã]o$/i.test(ativoRaw.trim());
    const group = groups.get(key) ?? { relatorios: [], comprovantes: [], ativo };
    if (!group.comprovantes.includes(comp)) group.comprovantes.push(comp);
    if (
      rel &&
      !group.relatorios.some((r) => r.toUpperCase() === rel.toUpperCase())
    ) {
      group.relatorios.push(rel);
    }
    group.ativo = group.ativo || ativo;
    groups.set(key, group);
  }

  const usedNames = new Set<string>();
  const result: ClienteCsvGroup[] = [];

  for (const [key, group] of groups) {
    let nomeLoja = group.relatorios[0] || group.comprovantes[0];
    if (usedNames.has(nomeLoja.toUpperCase())) {
      nomeLoja = `${nomeLoja} - ${key.split(" ").slice(0, 2).join(" ")}`;
    }
    usedNames.add(nomeLoja.toUpperCase());

    result.push({
      key,
      nomeLoja,
      ativo: group.ativo,
      nomesComprovante: group.comprovantes,
      nomesRelatorio: group.relatorios,
    });
  }

  return result;
}
