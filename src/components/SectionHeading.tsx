interface SectionHeadingProps {
  eyebrow: string;
  title: string;
  subtitle?: string;
  accent?: "orange" | "blue";
}

export default function SectionHeading({
  eyebrow,
  title,
  subtitle,
  accent = "orange",
}: SectionHeadingProps) {
  const accentColor = accent === "orange" ? "text-[#FF7A45]" : "text-[#5B6CFF]";

  return (
    <div className="mb-12 max-w-2xl">
      <p
        className={`font-mono text-xs font-medium tracking-[0.24em] uppercase ${accentColor}`}
      >
        {eyebrow}
      </p>
      <h2 className="mt-3 font-heading text-3xl font-bold tracking-tight text-white sm:text-5xl">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-4 text-base leading-relaxed text-zinc-400 sm:text-lg">
          {subtitle}
        </p>
      )}
    </div>
  );
}
