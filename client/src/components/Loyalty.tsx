import { RIBBON_IMAGES } from "../data/ribbons";
import { TYPE_PT, type PublicUser } from "../lib";

// Bônus de fidelidade: o título e as ribbons vêm prontos do servidor
// (calculados pelo tempo de conta: Treinador ao criar, Líder de Ginásio
// aos 6 meses, Campeão da Liga aos 12 e Mestre aos 18). Aqui é só a
// apresentação — a ribbon fica junto ao título, abaixo do nome. As
// imagens são as ribbons reais enviadas pelo usuário, recortadas só na
// parte colorida (sem texto e sem fundo branco).

const ALL_RANKS: { id: string; monthsRequired: number; when: string }[] = [
  { id: "treinador", monthsRequired: 0, when: "Ao criar a conta" },
  { id: "lider", monthsRequired: 6, when: "6 meses de conta" },
  { id: "campeao", monthsRequired: 12, when: "12 meses de conta" },
  { id: "mestre", monthsRequired: 18, when: "18 meses de conta" },
];

/** A imagem real da ribbon de um elo, exibida pela altura (as ribbons são
 * verticais: estrela em cima, fitas embaixo). */
export function RibbonImage({
  rankId,
  name,
  height = 30,
  locked = false,
}: {
  rankId: string;
  name: string;
  height?: number;
  locked?: boolean;
}) {
  const src = RIBBON_IMAGES[rankId] ?? RIBBON_IMAGES.treinador!;
  return (
    <img
      src={src}
      alt={locked ? "" : name}
      title={name}
      height={height}
      className="shrink-0 w-auto drop-shadow-[0_2px_3px_rgba(11,30,58,0.25)]"
      style={locked ? { height, filter: "grayscale(1)", opacity: 0.45 } : { height }}
      draggable={false}
    />
  );
}

/** Ribbon especial de Desenvolvedor: imagem real enviada pelo usuário
 * (verde e dourada, </> no centro), exibida junto às ribbons de
 * fidelidade de quem tem o cargo de dev (Neo e Faryt). */
export function DevRibbonImage({ height = 30 }: { height?: number }) {
  return <RibbonImage rankId="desenvolvedor" name="Ribbon de Desenvolvedor" height={height} />;
}

/** Linha do título de fidelidade: ribbons conquistadas + título atual.
 * Vai logo abaixo do nome, no perfil próprio e na vitrine dos outros.
 * Quem tem o cargo de dev (Neo e Faryt) exibe também a ribbon especial
 * de Desenvolvedor, junto às de fidelidade. */
export function LoyaltyLine({ user, className = "" }: { user: PublicUser; className?: string }) {
  const ribbonNames = [
    ...user.loyaltyRibbons.map((r) => r.name),
    ...(user.devRibbon ? ["Ribbon de Desenvolvedor"] : []),
  ];
  return (
    <p className={`flex items-center gap-1.5 flex-wrap ${className}`} aria-label={`Título de fidelidade: ${user.loyaltyTitle}. Ribbons conquistadas: ${ribbonNames.join(", ")}`}>
      <span className="flex items-end gap-1" aria-hidden>
        {user.loyaltyRibbons.map((r) => (
          <RibbonImage key={r.rankId} rankId={r.rankId} name={r.name} height={30} />
        ))}
        {user.devRibbon && <DevRibbonImage height={30} />}
      </span>
      <span className="font-display font-bold text-[13px] leading-tight text-[var(--accent)]">{user.loyaltyTitle}</span>
    </p>
  );
}

/** Cartão completo do bônus de fidelidade: os 4 elos, as ribbons já
 * ganhas (com a data) e quanto falta pro próximo título. */
export function LoyaltyCard({ user }: { user: PublicUser }) {
  const earned = new Map(user.loyaltyRibbons.map((r) => [r.rankId, r]));
  const next = user.loyaltyNext;
  const progress = next
    ? Math.max(0, Math.min(100, Math.round((user.loyaltyMonths / next.monthsRequired) * 100)))
    : 100;
  return (
    <div className="rounded-2xl glass-card p-3.5">
      <div className="flex items-center gap-2">
        <RibbonImage rankId="mestre" name="Ribbon de Mestre" height={30} />
        <h4 className="font-display font-bold leading-tight">Bônus de fidelidade</h4>
      </div>
      <p className="text-xs text-[var(--dim)] mt-1 leading-relaxed">
        Quanto mais tempo de clube, maior o seu elo. Você está no clube há{" "}
        <strong className="text-[var(--text)]">
          {user.loyaltyMonths === 0
            ? "menos de 1 mês"
            : user.loyaltyMonths === 1
              ? "1 mês"
              : `${user.loyaltyMonths} meses`}
        </strong>{" "}
        e hoje é <strong className="text-[var(--text)]">{user.loyaltyTitle}</strong>.
      </p>

      <ol className="flex flex-col gap-2 mt-3">
        {ALL_RANKS.map((rank) => {
          const ribbon = earned.get(rank.id);
          const isCurrent = user.loyaltyRankId === rank.id;
          // Título de cada elo: o de Mestre leva o tipo preferido da pessoa.
          const mestreTitle = user.favoriteType
            ? `Mestre do tipo ${TYPE_PT[user.favoriteType] ?? user.favoriteType}`
            : "Mestre Pokémon";
          const displayTitle =
            ribbon?.title ??
            (rank.id === "treinador"
              ? "Treinador"
              : rank.id === "lider"
                ? "Líder de Ginásio"
                : rank.id === "campeao"
                  ? "Campeão da Liga"
                  : mestreTitle);
          const ribbonName =
            ribbon?.name ??
            (rank.id === "treinador"
              ? "Ribbon de Treinador"
              : rank.id === "lider"
                ? "Ribbon de Líder de Ginásio"
                : rank.id === "campeao"
                  ? "Ribbon de Campeão da Liga"
                  : "Ribbon de Mestre");
          return (
            <li
              key={rank.id}
              className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 ${isCurrent ? "glass-chip" : ""} ${ribbon ? "" : "opacity-70"}`}
              aria-current={isCurrent ? "step" : undefined}
            >
              <span className="relative shrink-0 inline-flex">
                <RibbonImage rankId={rank.id} name={ribbonName} height={46} locked={!ribbon} />
                {!ribbon && (
                  <span
                    aria-hidden
                    className="absolute -bottom-1 -right-1.5 inline-flex items-center justify-center rounded-full glass-chip"
                    style={{ width: 18, height: 18, fontSize: 10, lineHeight: 1 }}
                  >
                    🔒
                  </span>
                )}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold leading-tight">
                  {displayTitle}
                  {isCurrent && <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wide text-[var(--accent)]">Você está aqui</span>}
                </span>
                <span className="block text-[11px] text-[var(--dim)] leading-tight">
                  {ribbon
                    ? `${ribbon.name} · conquistada em ${new Date(ribbon.earnedAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })}`
                    : `${rank.when} · ainda não conquistada`}
                </span>
              </span>
            </li>
          );
        })}
      </ol>

      {user.devRibbon && (
        <div className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 mt-2 glass-chip">
          <DevRibbonImage height={46} />
          <span className="min-w-0">
            <span className="block text-sm font-bold leading-tight">Desenvolvedor</span>
            <span className="block text-[11px] text-[var(--dim)] leading-tight">
              Ribbon de Desenvolvedor · ribbon especial do cargo de dev, junto às suas ribbons de fidelidade
            </span>
          </span>
        </div>
      )}

      {next ? (
        <div className="mt-3">
          <div
            className="h-2.5 rounded-full glass-seg-track overflow-hidden"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={next.monthsRequired}
            aria-valuenow={user.loyaltyMonths}
            aria-label={`Progresso até ${next.title}: ${user.loyaltyMonths} de ${next.monthsRequired} meses`}
          >
            <div className="h-full rounded-full" style={{ width: `${progress}%`, background: "linear-gradient(90deg,#fbbf24,#ea580c)" }} />
          </div>
          <p className="text-xs text-[var(--dim)] mt-1.5">
            Faltam <strong className="text-[var(--text)]">{next.monthsRemaining} {next.monthsRemaining === 1 ? "mês" : "meses"}</strong> pra você virar{" "}
            <strong className="text-[var(--text)]">{next.title}</strong> e ganhar a próxima ribbon.
          </p>
        </div>
      ) : (
        <p className="text-xs mt-3 rounded-xl bg-[var(--accent-soft)] px-3 py-2 flex items-center gap-2">
          <RibbonImage rankId="mestre" name="Ribbon de Mestre" height={22} />
          <span>Elo máximo alcançado: você conquistou todas as ribbons de fidelidade do clube!</span>
        </p>
      )}
    </div>
  );
}
