import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api, FIELDS, getToken } from "../lib";

export function ClubRules({ dark = false }: { dark?: boolean }) {
  const box = dark
    ? "bg-[#2a1418]/85 backdrop-blur-xl border border-[#8c2b3f] text-[#ffd7de] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]"
    : "bg-[#fff1f2]/70 backdrop-blur-xl border border-red-200/80 text-[var(--text)] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]";
  const dim = dark ? "text-[#f3b8c2]" : "text-[var(--dim)]";
  return (
    <div role="note" className={`rounded-xl px-3 py-3 text-left ${box}`}>
      <p className="text-sm font-bold">🛡️ Regras do clube — leia antes de criar a conta</p>
      <ul className="list-disc pl-5 mt-2 flex flex-col gap-1.5 text-xs leading-relaxed">
        <li>
          <strong>Foto de perfil:</strong> qualquer foto com <strong>nudez</strong>, conteúdo sexual ou{" "}
          <strong>qualquer coisa ofensiva</strong> está <strong>totalmente banida</strong>. A foto é analisada
          na criação e na troca — foto proibida é recusada na hora e a conta não é criada com ela.
        </li>
        <li>
          <strong>Nome e palavras:</strong> palavras de ódio, apologia ao <strong>nazismo</strong>,{" "}
          <strong>racismo</strong> e qualquer discriminação (contra raça, religião, gênero, orientação ou
          origem) são <strong>estritamente proibidas</strong> em nomes de usuário e em qualquer texto do clube.
          Nome proibido é recusado na hora.
        </li>
        <li>
          <strong>Denúncia:</strong> viu uma foto ou um nome que quebra essas regras? Use o botão{" "}
          <strong>Denunciar</strong> aqui embaixo (ou na sua conta). A denúncia vai pro desenvolvedor (Neo),
          que pode remover a foto e banir a conta.
        </li>
        <li>
          <strong>Consequência:</strong> quem insistir em conteúdo proibido pode ter a foto removida e a
          conta banida do clube.
        </li>
      </ul>
      <p className={`text-xs mt-2 ${dim}`}>Ao criar a conta, você concorda com essas regras.</p>
    </div>
  );
}

type ReportProps = {
  dark?: boolean;
  token?: string;
  defaultTarget?: string;
};

export function ReportForm({ dark = false, token, defaultTarget = "" }: ReportProps) {
  const [open, setOpen] = useState(false);
  const [targetUsername, setTargetUsername] = useState(defaultTarget);
  const [contentType, setContentType] = useState<"foto_perfil" | "nome_usuario" | "outro">("foto_perfil");
  const [reason, setReason] = useState<"nudez" | "conteudo_ofensivo" | "discurso_de_odio" | "apologia_nazismo" | "racismo" | "outro">("conteudo_ofensivo");
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const report = useMutation({
    mutationFn: async () =>
      await api.reportContent({
        ...(token ?? getToken() ? { token: token ?? getToken() } : {}),
        targetUsername: targetUsername.trim(),
        contentType,
        reason,
        ...(details.trim() ? { details: details.trim() } : {}),
      }),
    onSuccess: () => {
      setDone(true);
      setError("");
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Não foi possível enviar a denúncia."),
  });

  function submit(ev: FormEvent) {
    ev.preventDefault();
    if (targetUsername.trim().length < 1) {
      setError("Informe o nome de usuário que você quer denunciar.");
      return;
    }
    setError("");
    report.mutate();
  }

  const inputCls = dark
    ? "mt-1 w-full rounded-xl bg-[#0b1e3a] border border-[#24406e] px-3 py-2.5 text-white placeholder:text-[#5b6b85]"
    : "mt-1 w-full rounded-xl bg-[var(--bg)] border border-[var(--border)] px-3 py-2";
  const labelCls = dark ? "text-sm font-semibold text-[#dbe4f3]" : "text-sm font-semibold";

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={false}
        className={
          dark
            ? "w-full rounded-full glass-chip-on-dark text-[#ffd7de] font-display font-bold py-2.5 text-sm"
            : "w-full rounded-full glass-chip text-red-600 font-display font-bold py-2.5 text-sm"
        }
      >
        🚩 Denunciar foto ou nome proibido
      </button>
    );
  }

  if (done) {
    return (
      <div role="status" className={dark ? "rounded-xl bg-[#14301c] border border-[#2b8c4a] text-[#c8f5d4] px-3 py-3 text-sm" : "rounded-xl bg-green-50 border border-green-200 px-3 py-3 text-sm"}>
        <p className="font-bold">Denúncia enviada. Obrigado!</p>
        <p className="text-xs mt-1 opacity-80">
          O desenvolvedor (Neo) vai analisar. Se a foto ou o nome quebrar as regras, o conteúdo é removido e a conta pode ser banida.
        </p>
        <button type="button" onClick={() => { setDone(false); setOpen(false); setTargetUsername(""); setDetails(""); }} className="mt-2 text-xs font-bold underline">
          Fechar
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className={dark ? "rounded-xl border border-[#8c2b3f] bg-[#1a0f1e] p-3 flex flex-col gap-3" : "rounded-xl border border-red-200 bg-[var(--surface)] p-3 flex flex-col gap-3"}>
      <div className="flex items-center">
        <p className="font-display font-bold text-sm">🚩 Denunciar conteúdo proibido</p>
        <button type="button" onClick={() => setOpen(false)} aria-label="Fechar o formulário de denúncia" className="ml-auto px-2 text-lg opacity-70">✕</button>
      </div>
      <div>
        <label htmlFor="report-target" className={labelCls}>Nome de usuário denunciado</label>
        <input id="report-target" {...FIELDS.reportContent.targetUsername} value={targetUsername} onChange={(e) => setTargetUsername(e.target.value)} placeholder="Ex.: nome que você viu no clube" className={inputCls} />
      </div>
      <div>
        <label htmlFor="report-type" className={labelCls}>O que você está denunciando?</label>
        <select id="report-type" value={contentType} onChange={(e) => setContentType(e.target.value as typeof contentType)} className={inputCls} aria-label="Tipo de conteúdo denunciado">
          <option value="foto_perfil">Foto de perfil</option>
          <option value="nome_usuario">Nome de usuário</option>
          <option value="outro">Outro conteúdo</option>
        </select>
      </div>
      <div>
        <label htmlFor="report-reason" className={labelCls}>Motivo</label>
        <select id="report-reason" value={reason} onChange={(e) => setReason(e.target.value as typeof reason)} className={inputCls} aria-label="Motivo da denúncia">
          <option value="nudez">Nudez ou conteúdo sexual</option>
          <option value="conteudo_ofensivo">Conteúdo ofensivo</option>
          <option value="discurso_de_odio">Palavras / discurso de ódio</option>
          <option value="apologia_nazismo">Apologia ao nazismo</option>
          <option value="racismo">Racismo ou discriminação</option>
          <option value="outro">Outro</option>
        </select>
      </div>
      <div>
        <label htmlFor="report-details" className={labelCls}>Detalhes (opcional)</label>
        <textarea id="report-details" {...FIELDS.reportContent.details} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Descreva o que você viu, se quiser." rows={3} className={inputCls} />
      </div>
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      <button type="submit" disabled={report.isPending} className="rounded-xl bg-red-600 text-white font-display font-bold py-2.5 disabled:opacity-60">
        {report.isPending ? "Enviando…" : "Enviar denúncia"}
      </button>
      <p className={`text-xs ${dark ? "text-[#9db1d1]" : "text-[var(--dim)]"}`}>A denúncia é analisada pelo desenvolvedor (Neo). Denúncias falsas de propósito também quebram as regras.</p>
    </form>
  );
}
