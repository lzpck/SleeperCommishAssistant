export default function Avatar({ avatar, name, size = 40 }: { avatar: string | null; name: string; size?: number }) {
  const style = { width: size, height: size };
  return avatar ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://sleepercdn.com/avatars/thumbs/${avatar}`}
      alt=""
      style={style}
      className="shrink-0 rounded-full border border-border object-cover"
    />
  ) : (
    <span
      aria-hidden
      style={style}
      className="grid shrink-0 place-items-center rounded-full border border-border bg-surface-elevated text-xs font-medium text-muted"
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
