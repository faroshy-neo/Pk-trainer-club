import { useMutation } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import logoUrl from "../assets/logo.jpg";
import { ClubRules, ReportForm } from "../components/Report";
import { api, AVATAR_CHOICES, FIELDS, formatDsCodeInput, formatSwitchCodeInput, formatTcgPocketInput, hasProhibitedTerm, isValidDsCode, isValidSwitchCode, isValidTcgPocketId, PROHIBITED_USERNAME_MSG, processPhoto, setToken, type PublicUser } from "../lib";

export function AuthScreen({ onAuthed }: { onAuthed: (user: PublicUser) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [switchCode, setSwitchCode] = useState("");
  const [dsCode, setDsCode] = useState("");
  const [homeId, setHomeId] = useState("");
  const [championsId, setChampionsId] = useState("");
  const [tcgPocketId, setTcgPocketId] = useState("");
  const [avatar, setAvatar] = useState(AVATAR_CHOICES[0] ?? "🔥");
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [photo, setPhoto] = useState<{ dataBase64: string; mimeType: string } | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const auth = useMutation({
    mutationFn: async () => {
      if (mode === "login") return await api.login({ username: username.trim(), password });
      return await api.register({
        username: username.trim(),
        password,
        avatar,
        ...(switchCode.trim() ? { switchCode: switchCode.trim() } : {}),
        ...(dsCode.trim() ? { dsCode: dsCode.trim() } : {}),
        ...(homeId.trim() ? { homeId: homeId.trim() } : {}),
        ...(championsId.trim() ? { championsId: championsId.trim() } : {}),
        ...(tcgPocketId.trim() ? { tcgPocketId: tcgPocketId.trim() } : {}),
        ...(photo ? { photoBase64: photo.dataBase64, photoMime: photo.mimeType } : {}),
      });
    },
    onSuccess: (data) => {
      setToken(data.token);
      onAuthed(data.user);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Algo deu errado. Tente de novo."),
  });

  async function onPickPhoto(file: File | undefined) {
    if (!file) return;
    try {
      const p = await processPhoto(file, 320);
      setPhoto(p);
      setPhotoPreview(`data:${p.mimeType};base64,${p.dataBase64}`);
    } catch {
      setError("Não foi possível usar essa foto. Tente outra.");
    }
  }

  function submit(ev: FormEvent) {
    ev.preventDefault();
    setError("");
    if (username.trim().length < 3) {
      setError("O nome de usuário precisa de pelo menos 3 caracteres.");
      return;
    }
    if (password.length < 4) {
      setError("A senha precisa de pelo menos 4 caracteres.");
      return;
    }
    if (mode === "register") {
      if (hasProhibitedTerm(username)) {
        setError(PROHIBITED_USERNAME_MSG);
        return;
      }
      if (!acceptedRules) {
        setError("Para criar a conta, você precisa concordar com as regras do clube (foto sem nudez/ofensas e nada de ódio, nazismo ou racismo). Marque a caixinha das regras.");
        return;
      }
      if (switchCode.trim() && !isValidSwitchCode(switchCode)) {
        setError("Código do Nintendo Switch incompleto. Use o formato SW-XXXX-XXXX-XXXX (12 números) ou deixe em branco.");
        return;
      }
      if (dsCode.trim() && !isValidDsCode(dsCode)) {
        setError("Código do 3DS incompleto. Use o formato XXXX-XXXX-XXXX (12 números) ou deixe em branco.");
        return;
      }
      if (tcgPocketId.trim() && !isValidTcgPocketId(tcgPocketId)) {
        setError("ID do Pokémon TCG Pocket incompleto. Use o formato XXXX-XXXX-XXXX-XXXX (16 números) ou deixe em branco.");
        return;
      }
    }
    auth.mutate();
  }

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center px-5 py-8 auth-glass-bg text-white">
      <img
        src={logoUrl}
        alt="Logo do PK Trainer Club: letras PK laranja com a cabeça do Arcanine"
        className="w-40 h-40 rounded-[28px] glass-logo"
      />
      <h1 className="font-display text-3xl font-bold mt-5 text-center">PK Trainer Club</h1>
      <p className="text-center text-[#b9c9e4] mt-1 max-w-xs">
        Pokédex, detonados, Nuzlocke, jogos e notícias — tudo sobre Pokémon em um só lugar.
      </p>

      <div className="w-full max-w-sm mt-6 glass-panel-dark rounded-[28px] p-5">
        <div className="grid grid-cols-2 gap-2 mb-4" role="tablist" aria-label="Entrar ou criar conta">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            onClick={() => { setMode("login"); setError(""); }}
            className={`rounded-full font-display font-bold py-2 ${mode === "login" ? "glass-primary" : "glass-chip-on-dark text-[#dbe4f3]"}`}
          >
            Entrar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            onClick={() => { setMode("register"); setError(""); }}
            className={`rounded-full font-display font-bold py-2 ${mode === "register" ? "glass-primary" : "glass-chip-on-dark text-[#dbe4f3]"}`}
          >
            Criar conta
          </button>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-3">
          <div>
            <label htmlFor="auth-username" className="text-sm font-semibold text-[#dbe4f3]">
              Nome de usuário
            </label>
            <input
              id="auth-username"
              {...FIELDS.login.username}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              placeholder="Ex.: TreinadorAsh"
              className="mt-1 w-full rounded-2xl glass-input-dark px-4 py-2.5 placeholder:text-[#8fa5c4]"
            />
          </div>
          <div>
            <label htmlFor="auth-password" className="text-sm font-semibold text-[#dbe4f3]">
              Senha
            </label>
            <input
              id="auth-password"
              {...FIELDS.login.password}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              placeholder="Sua senha"
              className="mt-1 w-full rounded-2xl glass-input-dark px-4 py-2.5 placeholder:text-[#8fa5c4]"
            />
          </div>

          {mode === "register" && (
            <fieldset>
              <legend className="text-sm font-semibold text-[#dbe4f3]">Foto de perfil</legend>
              <div className="flex items-center gap-3 mt-2">
                {photoPreview ? (
                  <img src={photoPreview} alt="Prévia da sua foto de perfil" className="w-14 h-14 rounded-full object-cover" />
                ) : (
                  <span className="w-14 h-14 rounded-full bg-[#0b1e3a] border border-[#24406e] flex items-center justify-center text-3xl" aria-hidden>
                    {avatar}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="rounded-full glass-chip-on-dark px-4 py-2 text-sm font-semibold text-[#eef3fd]"
                >
                  Enviar foto
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  aria-label="Enviar foto de perfil"
                  className="hidden"
                  onChange={(e) => void onPickPhoto(e.target.files?.[0])}
                />
              </div>
              <div className="flex flex-wrap gap-1.5 mt-3" aria-label="Ou escolha um avatar">
                {AVATAR_CHOICES.map((a) => (
                  <button
                    key={a}
                    type="button"
                    aria-label={`Avatar ${a}`}
                    aria-pressed={!photoPreview && avatar === a}
                    onClick={() => { setAvatar(a); setPhoto(null); setPhotoPreview(""); }}
                    className={`w-10 h-10 rounded-full text-xl flex items-center justify-center ${!photoPreview && avatar === a ? "bg-[var(--accent)]" : "bg-[#0b1e3a] border border-[#24406e]"}`}
                  >
                    {a}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[#9db1d1] mt-2">Sem e-mail: sua conta é só nome de usuário e senha. Guarde bem a senha.</p>
              <p className="text-xs text-[#ffd7de] mt-1">🚫 Foto com nudez ou qualquer conteúdo ofensivo é totalmente proibida e será recusada na análise. Escolha uma foto adequada para toda a família.</p>
            </fieldset>
          )}

          {mode === "register" && (
            <>
              <ClubRules dark />
              <label htmlFor="auth-accept-rules" className="flex items-start gap-2.5 rounded-2xl glass-chip-on-dark px-3 py-2.5 cursor-pointer">
                <input
                  id="auth-accept-rules"
                  type="checkbox"
                  checked={acceptedRules}
                  onChange={(e) => setAcceptedRules(e.target.checked)}
                  className="mt-0.5 w-5 h-5 shrink-0 accent-[#e8590c]"
                />
                <span className="text-sm text-[#dbe4f3] leading-snug">
                  Eu li e concordo com as regras: nada de foto com nudez ou conteúdo ofensivo, nada de palavras de ódio, apologia ao nazismo, racismo ou discriminação.
                </span>
              </label>
            </>
          )}

          {mode === "register" && (
            <fieldset>
              <legend className="text-sm font-semibold text-[#dbe4f3]">Códigos de amigo <span className="font-normal text-[#9db1d1]">(opcional)</span></legend>
              <p className="text-xs text-[#9db1d1] mt-1">
                Pra adicionar amigos, trocar Pokémon e jogar junto. Você pode preencher depois, na sua conta.
              </p>
              <div className="mt-3">
                <label htmlFor="auth-switch-code" className="text-sm font-semibold text-[#dbe4f3]">
                  Nintendo Switch
                </label>
                <input
                  id="auth-switch-code"
                  {...FIELDS.register.switchCode}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={switchCode}
                  onChange={(e) => setSwitchCode(formatSwitchCodeInput(e.target.value))}
                  placeholder="SW-XXXX-XXXX-XXXX"
                  className="mt-1 w-full rounded-2xl glass-input-dark px-4 py-2.5 placeholder:text-[#8fa5c4]"
                />
              </div>
              <div className="mt-3">
                <label htmlFor="auth-ds-code" className="text-sm font-semibold text-[#dbe4f3]">
                  Nintendo 3DS
                </label>
                <input
                  id="auth-ds-code"
                  {...FIELDS.register.dsCode}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={dsCode}
                  onChange={(e) => setDsCode(formatDsCodeInput(e.target.value))}
                  placeholder="XXXX-XXXX-XXXX"
                  className="mt-1 w-full rounded-2xl glass-input-dark px-4 py-2.5 placeholder:text-[#8fa5c4]"
                />
              </div>
              <div className="mt-3">
                <label htmlFor="auth-home-id" className="text-sm font-semibold text-[#dbe4f3]">
                  Pokémon HOME
                </label>
                <input
                  id="auth-home-id"
                  {...FIELDS.register.homeId}
                  type="text"
                  autoComplete="off"
                  value={homeId}
                  onChange={(e) => setHomeId(e.target.value)}
                  placeholder="Seu ID de amigo do HOME"
                  className="mt-1 w-full rounded-2xl glass-input-dark px-4 py-2.5 placeholder:text-[#8fa5c4]"
                />
              </div>
              <div className="mt-3">
                <label htmlFor="auth-champions-id" className="text-sm font-semibold text-[#dbe4f3]">
                  Pokémon Champions
                </label>
                <input
                  id="auth-champions-id"
                  {...FIELDS.register.championsId}
                  type="text"
                  autoComplete="off"
                  value={championsId}
                  onChange={(e) => setChampionsId(e.target.value)}
                  placeholder="Seu ID de amigo do Champions"
                  className="mt-1 w-full rounded-2xl glass-input-dark px-4 py-2.5 placeholder:text-[#8fa5c4]"
                />
              </div>
              <div className="mt-3">
                <label htmlFor="auth-tcg-pocket-id" className="text-sm font-semibold text-[#dbe4f3]">
                  Pokémon TCG Pocket
                </label>
                <input
                  id="auth-tcg-pocket-id"
                  {...FIELDS.register.tcgPocketId}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={tcgPocketId}
                  onChange={(e) => setTcgPocketId(formatTcgPocketInput(e.target.value))}
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  className="mt-1 w-full rounded-2xl glass-input-dark px-4 py-2.5 placeholder:text-[#8fa5c4]"
                />
              </div>
              <p role="note" className="text-xs bg-[#3a2a10] border border-[#8c6a2b] text-[#ffe1a8] rounded-xl px-3 py-2 mt-3">
                ⚠️ Código público: quem ver seu perfil pode te adicionar como amigo nesses jogos. Só coloque se você quiser receber pedidos de amizade.
              </p>
            </fieldset>
          )}

          {error && (
            <p role="alert" className="text-sm bg-[#4a1420] border border-[#8c2b3f] text-[#ffd7de] rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={auth.isPending}
            className="mt-1 rounded-2xl glass-primary font-display font-bold text-lg py-3 disabled:opacity-60"
          >
            {auth.isPending ? "Um instante…" : mode === "login" ? "Entrar no clube" : "Criar minha conta"}
          </button>
        </form>

        <div className="mt-4 flex flex-col gap-3">
          <p className="text-xs text-[#9db1d1] text-center">
            Viu uma foto ou um nome que quebra as regras do clube? Você pode denunciar mesmo sem ter conta.
          </p>
          <ReportForm dark />
        </div>
      </div>
    </div>
  );
}
