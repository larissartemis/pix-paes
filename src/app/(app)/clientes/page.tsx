"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Upload,
  Users,
  X,
} from "lucide-react";
import { normalizeCsvName, parseClientesCsv } from "@/lib/clientes-csv";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectList } from "@/components/ui/select-list";
import { cn } from "@/lib/utils";
import {
  type ClienteRow,
  type RotaTipo,
  clientesService,
  createManyClientes,
} from "@/services/clientes.service";

interface ClienteFormState {
  nome_loja: string;
  cidade: string;
  rota: RotaTipo | "";
  telefone: string;
  ativo: boolean;
  nomes_comprovante: string[];
  nomes_relatorio: string[];
}

const EMPTY_FORM: ClienteFormState = {
  nome_loja: "",
  cidade: "",
  rota: "",
  telefone: "",
  ativo: true,
  nomes_comprovante: [],
  nomes_relatorio: [],
};

function formatRotaLabel(rota: RotaTipo | null) {
  if (rota === "rota_1") return "Rota 1";
  if (rota === "rota_2") return "Rota 2";
  return null;
}

function cleanClienteNomeLoja(raw: string): string {
  // Remove leading/trailing numbers, dots, and dashes (e.g. "01 - Padaria", "64.729.083 - Loja", "123 - ")
  const cleaned = raw
    .replace(/^[\d.\s/–—-]+/, "")
    .replace(/[\s–—-]+$/, "")
    .replace(/\s*[–—-]\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || raw;
}

interface TagListInputProps {
  id: string;
  label: string;
  placeholder: string;
  values: string[];
  onChange: (next: string[]) => void;
}

function TagListInput({
  id,
  label,
  placeholder,
  values,
  onChange,
}: TagListInputProps) {
  const [draft, setDraft] = useState("");

  function addTag() {
    const trimmed = draft.trim();
    if (!trimmed) return;
    const exists = values.some(
      (item) => item.toLowerCase() === trimmed.toLowerCase()
    );
    if (!exists) {
      onChange([...values, trimmed]);
    }
    setDraft("");
  }

  function removeTag(index: number) {
    onChange(values.filter((_, i) => i !== index));
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      addTag();
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
        />
        <Button type="button" variant="outline" onClick={addTag}>
          <Plus className="h-4 w-4" />
          Adicionar
        </Button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {values.map((tag, index) => (
            <Badge
              key={`${tag}-${index}`}
              variant="secondary"
              className="gap-1 pr-1.5"
            >
              <span>{tag}</span>
              <button
                type="button"
                onClick={() => removeTag(index)}
                aria-label={`Remover ${tag}`}
                className="rounded-full p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ClientesPage() {
  const [clientes, setClientes] = useState<ClienteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const formCardRef = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"todos" | "ativos" | "inativos">("ativos");
  const [rotaFilter, setRotaFilter] = useState<"todas" | RotaTipo>("todas");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ClienteFormState>(EMPTY_FORM);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 5;

  const loadClientes = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: listError } = await clientesService.list();
    setLoading(false);

    if (listError) {
      setError(`Não foi possível carregar os clientes: ${listError.message}`);
      return;
    }

    setClientes(data);
  }, []);

  useEffect(() => {
    loadClientes();
  }, [loadClientes]);

  // Ao abrir o formulário (novo/editar), rola a página até ele
  useEffect(() => {
    if (!formOpen) return;
    const id = requestAnimationFrame(() => {
      formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => cancelAnimationFrame(id);
  }, [formOpen, editingId]);

  const filteredClientes = useMemo(() => {
    const query = search.trim().toLowerCase();

    return clientes.filter((cliente) => {
      if (statusFilter === "ativos" && !cliente.ativo) return false;
      if (statusFilter === "inativos" && cliente.ativo) return false;
      if (rotaFilter !== "todas" && cliente.rota !== rotaFilter) return false;

      if (!query) return true;

      const haystack = [
        cliente.nome_loja,
        cliente.cidade ?? "",
        cliente.telefone ?? "",
        ...cliente.nomes_comprovante,
        ...cliente.nomes_relatorio,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [clientes, search, statusFilter, rotaFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredClientes.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const paginatedClientes = filteredClientes.slice(startIndex, startIndex + pageSize);

  function openNewForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setFeedback(null);
    setFormOpen(true);
  }

  function openEditForm(cliente: ClienteRow) {
    setEditingId(cliente.id);
    setForm({
      nome_loja: cliente.nome_loja,
      cidade: cliente.cidade ?? "",
      rota: cliente.rota ?? "",
      telefone: cliente.telefone ?? "",
      ativo: cliente.ativo,
      nomes_comprovante: cliente.nomes_comprovante ?? [],
      nomes_relatorio: cliente.nomes_relatorio ?? [],
    });
    setError(null);
    setFeedback(null);
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    const nomeLoja = form.nome_loja.trim();
    if (!nomeLoja) {
      setError("Informe o nome do cliente ou loja.");
      return;
    }

    const payload = {
      nome_loja: nomeLoja,
      cidade: form.cidade.trim() || null,
      rota: form.rota || null,
      telefone: form.telefone.trim() || null,
      ativo: form.ativo,
      nomes_comprovante: form.nomes_comprovante,
      nomes_relatorio: form.nomes_relatorio,
    };

    setSaving(true);

    if (editingId) {
      const { data, error: updateError } = await clientesService.update(
        editingId,
        payload
      );
      setSaving(false);

      if (updateError || !data) {
        setError("Não foi possível atualizar o cliente.");
        return;
      }

      setClientes((prev) =>
        prev
          .map((item) => (item.id === editingId ? data : item))
          .sort((a, b) => a.nome_loja.localeCompare(b.nome_loja))
      );
      setFeedback(`Cliente "${data.nome_loja}" atualizado.`);
      closeForm();
      return;
    }

    const { data, error: createError } = await clientesService.create(payload);
    setSaving(false);

    if (createError || !data) {
      setError("Não foi possível cadastrar o cliente.");
      return;
    }

    setClientes((prev) =>
      [...prev, data].sort((a, b) => a.nome_loja.localeCompare(b.nome_loja))
    );
    setFeedback(`Cliente "${data.nome_loja}" cadastrado.`);
    closeForm();
  }

  async function handleCsvSelected(file: File) {
    setError(null);
    setFeedback(null);
    setImporting(true);

    try {
      const groups = parseClientesCsv(await file.text());
      if (groups.length === 0) {
        setError("Nenhum cliente encontrado no CSV.");
        return;
      }

      const existingKeys = new Set(
        clientes.flatMap((c) => (c.nomes_comprovante ?? []).map(normalizeCsvName))
      );
      const toCreate = groups.filter((g) => !existingKeys.has(g.key));
      const skipped = groups.length - toCreate.length;

      if (toCreate.length === 0) {
        setFeedback(`Todos os ${groups.length} clientes do CSV já estavam cadastrados.`);
        return;
      }

      const created: ClienteRow[] = [];
      const chunkSize = 100;
      for (let i = 0; i < toCreate.length; i += chunkSize) {
        const chunk = toCreate.slice(i, i + chunkSize).map((g) => ({
          nome_loja: g.nomeLoja,
          cidade: null,
          rota: null,
          telefone: null,
          ativo: g.ativo,
          nomes_comprovante: g.nomesComprovante,
          nomes_relatorio: g.nomesRelatorio,
        }));
        const { data, error: insertError } = await createManyClientes(chunk);
        if (insertError) {
          setError(
            `Erro ao importar (${created.length} já cadastrados antes da falha): ${insertError.message}`
          );
          break;
        }
        created.push(...data);
      }

      if (created.length > 0) {
        setClientes((prev) =>
          [...prev, ...created].sort((a, b) =>
            a.nome_loja.localeCompare(b.nome_loja)
          )
        );
        setFeedback(
          `${created.length} clientes importados${
            skipped > 0 ? ` (${skipped} já existiam e foram ignorados)` : ""
          }.`
        );
      }
    } finally {
      setImporting(false);
    }
  }

  async function handleToggleAtivo(cliente: ClienteRow) {
    setError(null);
    setFeedback(null);
    const { data, error: toggleError } = await clientesService.toggleAtivo(
      cliente.id,
      !cliente.ativo
    );

    if (toggleError || !data) {
      setError("Não foi possível alterar o status do cliente.");
      return;
    }

    setClientes((prev) =>
      prev.map((item) => (item.id === cliente.id ? data : item))
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      {/* Header + Search & Filters Card */}
      <Card>
        <CardHeader className="border-b border-border p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base font-bold uppercase tracking-wide text-primary">
              Clientes
            </CardTitle>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleCsvSelected(file);
                  e.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={importing}
                onClick={() => csvInputRef.current?.click()}
              >
                {importing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                Importar CSV
              </Button>
              <Button onClick={openNewForm} size="sm">
                <Plus className="h-4 w-4" />
                Novo cliente
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-5">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Buscar por loja, cidade ou nome no Pix..."
                className="h-9 pl-9 text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <SelectList
                ariaLabel="Filtrar por status"
                value={statusFilter}
                options={[
                  { value: "ativos", label: "Ativos" },
                  { value: "inativos", label: "Inativos" },
                  { value: "todos", label: "Todos" },
                ]}
                onChange={(val) => {
                  setStatusFilter(val as "todos" | "ativos" | "inativos");
                  setCurrentPage(1);
                }}
                className="h-9 min-w-28 bg-background"
                menuClassName="w-32"
              />

              <SelectList
                ariaLabel="Filtrar por rota"
                value={rotaFilter}
                options={[
                  { value: "todas", label: "Todas as rotas" },
                  { value: "rota_1", label: "Rota 1" },
                  { value: "rota_2", label: "Rota 2" },
                ]}
                onChange={(val) => {
                  setRotaFilter(val as "todas" | RotaTipo);
                  setCurrentPage(1);
                }}
                className="h-9 min-w-36 bg-background"
                menuClassName="w-40 right-0 left-auto"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {formOpen && (
        <Card ref={formCardRef} className="scroll-mt-4 border-primary/25">
          <CardHeader className="flex flex-row items-start justify-between space-y-0">
            <div className="space-y-1">
              <CardTitle>
                {editingId ? "Editar cliente" : "Novo cliente"}
              </CardTitle>
              <CardDescription>
                Adicione os nomes exatos que costumam vir no Pix e no relatório.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={closeForm}
              aria-label="Fechar formulário"
            >
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="nome-loja">Nome do Cliente / Loja *</Label>
                  <Input
                    id="nome-loja"
                    required
                    value={form.nome_loja}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, nome_loja: e.target.value }))
                    }
                    placeholder="Ex.: Padaria Central / Mercado Silva"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cidade">Cidade</Label>
                  <Input
                    id="cidade"
                    value={form.cidade}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, cidade: e.target.value }))
                    }
                    placeholder="Ex.: Campinas"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="rota">Rota</Label>
                  <SelectList
                    ariaLabel="Selecionar rota"
                    value={form.rota}
                    options={[
                      { value: "", label: "Sem rota definida" },
                      { value: "rota_1", label: "Rota 1" },
                      { value: "rota_2", label: "Rota 2" },
                    ]}
                    onChange={(val) =>
                      setForm((prev) => ({
                        ...prev,
                        rota: val as RotaTipo | "",
                      }))
                    }
                    className="h-10 w-full bg-card"
                    menuClassName="w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="telefone">Telefone</Label>
                  <Input
                    id="telefone"
                    type="tel"
                    value={form.telefone}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, telefone: e.target.value }))
                    }
                    placeholder="(11) 99999-9999"
                  />
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                    <input
                      type="checkbox"
                      checked={form.ativo}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, ativo: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-input accent-primary"
                    />
                    Cliente ativo
                  </label>
                </div>
              </div>

              <TagListInput
                id="nomes-comprovante"
                label="Nomes no Comprovante (pagador Pix)"
                placeholder="Digite o nome e pressione Enter"
                values={form.nomes_comprovante}
                onChange={(next) =>
                  setForm((prev) => ({ ...prev, nomes_comprovante: next }))
                }
              />

              <TagListInput
                id="nomes-relatorio"
                label="Nomes no Relatório"
                placeholder="Digite o nome e pressione Enter"
                values={form.nomes_relatorio}
                onChange={(next) =>
                  setForm((prev) => ({ ...prev, nomes_relatorio: next }))
                }
              />

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" onClick={closeForm}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Salvando...
                    </>
                  ) : editingId ? (
                    "Salvar alterações"
                  ) : (
                    "Cadastrar cliente"
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
          <p className="text-sm font-medium">Carregando clientes...</p>
        </div>
      ) : filteredClientes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <Users className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">
              Nenhum cliente encontrado
            </p>
            <p className="text-xs text-muted-foreground">
              {clientes.length === 0
                ? 'Clique em "Novo cliente" para fazer o primeiro cadastro.'
                : "Tente ajustar os filtros ou o termo de busca."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {paginatedClientes.map((cliente) => {
            const rotaLabel = formatRotaLabel(cliente.rota);
            return (
              <Card
                key={cliente.id}
                className={cn(!cliente.ativo && "opacity-70")}
              >
                <CardContent className="flex flex-col gap-4 pt-6">
                  {/* Top Section: Details on left, Ativo Badge on right */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-foreground">
                          {cleanClienteNomeLoja(cliente.nome_loja)}
                        </h2>
                        {rotaLabel && (
                          <Badge variant="outline">{rotaLabel}</Badge>
                        )}
                      </div>

                      {(cliente.cidade || cliente.telefone) && (
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          {cliente.cidade && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {cliente.cidade}
                            </span>
                          )}
                          {cliente.telefone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3.5 w-3.5" />
                              {cliente.telefone}
                            </span>
                          )}
                        </div>
                      )}

                      {cliente.nomes_comprovante.length > 0 && (
                        <p className="pt-1 text-xs text-foreground">
                          <span className="font-medium text-muted-foreground">
                            Comprovante:{" "}
                          </span>
                          <span>{cliente.nomes_comprovante.join(", ")}</span>
                        </p>
                      )}

                      {cliente.nomes_relatorio.length > 0 && (
                        <p className="text-xs text-foreground">
                          <span className="font-medium text-muted-foreground">
                            Relatório:{" "}
                          </span>
                          <span>{cliente.nomes_relatorio.join(", ")}</span>
                        </p>
                      )}
                    </div>

                    <Badge
                      variant={cliente.ativo ? "success" : "secondary"}
                      className="shrink-0"
                    >
                      {cliente.ativo ? "Ativo" : "Inativo"}
                    </Badge>
                  </div>

                  {/* Bottom Section: Editar / Desativar */}
                  <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openEditForm(cliente)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleAtivo(cliente)}
                      className={cn(
                        cliente.ativo
                          ? "border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive"
                          : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800"
                      )}
                    >
                      {cliente.ativo ? "Desativar" : "Ativar"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      {!loading && filteredClientes.length > 0 && (
        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
          <p className="text-xs text-muted-foreground">
            {startIndex + 1}–{Math.min(startIndex + pageSize, filteredClientes.length)} de {filteredClientes.length} clientes
          </p>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safeCurrentPage <= 1}
              onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Anterior
            </Button>
            <span className="px-2 text-xs font-medium text-foreground">
              Página {safeCurrentPage} de {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safeCurrentPage >= totalPages}
              onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
            >
              Próxima
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
