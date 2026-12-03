export const DISCLAIMER_HEADING =
  "Electronic Communications & Formal Correspondence Disclaimer";

export const DISCLAIMER_PARAGRAPHS = [
  "General email addresses, website contact forms, and electronic inquiry submissions are provided as a convenience for general informational purposes. Submission of an inquiry, question, complaint, or other correspondence through these channels does not guarantee acknowledgment, a response, or resolution, nor does it independently establish an obligation for the organization to respond.",
  "Individuals wishing to submit a formal complaint, grievance, request, or other official correspondence are encouraged to submit written documentation via U.S. mail, preferably certified mail, to the physical address of the respective facility or its designated corporate office, addressed to Administration with attention to Michael Zornberg.",
  "Electronic communication channels are not intended for emergencies, urgent clinical concerns, or the transmission of confidential or sensitive patient information.",
  "Nothing in this disclaimer is intended to limit or waive any patient rights, employment rights, established grievance procedures, or obligations of the organization under applicable state or federal laws and regulations.",
];

type Props = {
  /** "compact" = footer small print on navy; "full" = readable notice on a light page. */
  variant?: "compact" | "full";
  /** Heading level that fits the surrounding outline. */
  headingLevel?: 2 | 3 | 4;
  className?: string;
};

export default function CorrespondenceDisclaimer({ variant = "full", headingLevel = 3, className = "" }: Props) {
  const Heading = `h${headingLevel}` as "h2" | "h3" | "h4";
  const headingId = `correspondence-disclaimer-${variant}`;
  const compact = variant === "compact";

  return (
    <aside
      aria-labelledby={headingId}
      className={`${
        compact
          ? "text-xs leading-relaxed text-white/60"
          : "rounded-3xl border border-navy-100 bg-white p-6 text-sm leading-relaxed text-navy-900/75 shadow-soft sm:p-7"
      } ${className}`}
    >
      <Heading
        id={headingId}
        className={
          compact
            ? "text-xs font-semibold uppercase tracking-[0.15em] text-white"
            : "font-display text-lg font-semibold text-navy-900"
        }
      >
        {DISCLAIMER_HEADING}
      </Heading>
      <div className={compact ? "mt-3 space-y-2" : "mt-4 space-y-3"}>
        {DISCLAIMER_PARAGRAPHS.map((p) => (
          <p key={p.slice(0, 24)}>{p}</p>
        ))}
      </div>
    </aside>
  );
}
