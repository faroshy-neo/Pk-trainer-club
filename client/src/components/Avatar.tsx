import type { PublicUser } from "../lib";

export function Avatar({ user, size = 40 }: { user: PublicUser; size?: number }) {
  if (user.avatarUrl) {
    return (
      <img
        src={user.avatarUrl}
        alt={`Foto de perfil de ${user.username}`}
        className="rounded-full object-cover shrink-0 ring-1 ring-white/70 shadow-md"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="rounded-full shrink-0 flex items-center justify-center glass-chip"
      style={{ width: size, height: size, fontSize: size * 0.52 }}
    >
      {user.avatar}
    </span>
  );
}

export function RoleBadge({ role }: { role: string }) {
  if (role !== "dev") return null;
  return (
    <span className="ml-1.5 align-middle text-[10px] font-bold uppercase tracking-wide bg-[var(--accent)] text-white rounded-full px-1.5 py-0.5">
      Dev
    </span>
  );
}
